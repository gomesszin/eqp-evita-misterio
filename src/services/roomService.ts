import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  generateRoomCode,
  MAX_PLAYERS,
  NICKNAME_MAX,
  NICKNAME_MIN,
  ROOM_CODE_REGEX,
  stripRoomCode,
} from '../data/tournamentState';
import type { RoomDocument, RoomPlayerDocument } from '../types/tournament';

const JERSEY_BY_SLOT = [10, 9, 7, 11];

export class RoomServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoomServiceError';
  }
}

export function sanitizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, NICKNAME_MAX);
}

export function validateNickname(raw: string): string {
  const clean = sanitizeNickname(raw);
  if (clean.length < NICKNAME_MIN) {
    throw new RoomServiceError(
      `Digite seu apelido com pelo menos ${NICKNAME_MIN} letras.`
    );
  }
  return clean;
}

export function validateRoomCode(raw: string): string {
  const clean = stripRoomCode(raw);
  if (!ROOM_CODE_REGEX.test(clean)) {
    throw new RoomServiceError(
      'Informe o código completo de 6 caracteres da sala (ex.: GOL-402).'
    );
  }
  return clean;
}

function getAvailableJersey(usedCount: number): number {
  return JERSEY_BY_SLOT[Math.min(usedCount, JERSEY_BY_SLOT.length - 1)] ?? 12;
}

export async function createPrivateRoom(
  uid: string,
  rawNickname: string
): Promise<string> {
  const nickname = validateNickname(rawNickname);

  // Pick a guaranteed unused 6-char room code (bounded attempts)
  let code = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateRoomCode();
    const roomRef = doc(db, 'rooms', candidate);
    try {
      const existing = await getDoc(roomRef);
      if (!existing.exists()) {
        code = candidate;
        break;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `rooms/${candidate}`);
    }
  }

  if (!code) {
    throw new RoomServiceError(
      'Não foi possível gerar um código único agora. Tente novamente.'
    );
  }

  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', uid);

  try {
    const batch = writeBatch(db);
    batch.set(roomRef, {
      code,
      hostId: uid,
      status: 'waiting',
      playerCount: 1,
      playerUids: [uid],
      semiAWinnerUid: null,
      semiBWinnerUid: null,
      championUid: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(playerRef, {
      uid,
      nickname,
      slotIndex: 0,
      jerseyNumber: getAvailableJersey(0),
      role: 'host',
      ready: true,
      connected: true,
      joinedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
    await batch.commit();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${code}`);
  }
}

export async function joinPrivateRoom(
  uid: string,
  rawNickname: string,
  rawCode: string
): Promise<string> {
  const nickname = validateNickname(rawNickname);
  const code = validateRoomCode(rawCode);

  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', uid);

  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);

      if (!roomSnap.exists()) {
        throw new RoomServiceError(
          'Sala não encontrada. Confira o código de 6 caracteres com o anfitrião.'
        );
      }

      const data = roomSnap.data() as RoomDocument;

      // Reconnecting player who is already inside this room
      if (data.playerUids.includes(uid)) {
        const existingPlayerSnap = await tx.get(playerRef);
        if (existingPlayerSnap.exists()) {
          if (data.status === 'waiting') {
            tx.update(playerRef, {
              nickname,
              connected: true,
              lastSeenAt: serverTimestamp(),
            });
          } else {
            tx.update(playerRef, {
              connected: true,
              lastSeenAt: serverTimestamp(),
            });
          }
          return;
        }
      }

      if (data.status !== 'waiting') {
        throw new RoomServiceError(
          'Este campeonato já foi iniciado e não aceita novos participantes.'
        );
      }

      if (data.playerCount >= MAX_PLAYERS || data.playerUids.length >= MAX_PLAYERS) {
        throw new RoomServiceError(
          'Sala cheia! O campeonato permite exatamente 4 jogadores.'
        );
      }

      const nextUids = [...data.playerUids, uid];
      const nextCount = data.playerCount + 1;
      const nextSlot = nextUids.length - 1;

      tx.update(roomRef, {
        playerCount: nextCount,
        playerUids: nextUids,
        updatedAt: serverTimestamp(),
      });

      tx.set(playerRef, {
        uid,
        nickname,
        slotIndex: nextSlot,
        jerseyNumber: getAvailableJersey(nextSlot),
        role: 'guest',
        ready: false,
        connected: true,
        joinedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    });

    return code;
  } catch (error) {
    if (error instanceof RoomServiceError) {
      throw error;
    }
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      // Check if room became full right as this 5th player raced to join
      try {
        const snap = await getDoc(roomRef);
        if (snap.exists()) {
          const latest = snap.data() as RoomDocument;
          if (latest.playerCount >= MAX_PLAYERS && !latest.playerUids.includes(uid)) {
            throw new RoomServiceError(
              'Sala cheia! Um quarto jogador acabou de entrar antes de você.'
            );
          }
          if (latest.status !== 'waiting' && !latest.playerUids.includes(uid)) {
            throw new RoomServiceError(
              'Este campeonato já começou e não aceita mais entradas.'
            );
          }
        }
      } catch (checkError) {
        if (checkError instanceof RoomServiceError) throw checkError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, `rooms/${code}`);
  }
}

export async function findMyActiveRoom(uid: string): Promise<string | null> {
  const roomsPath = 'rooms';
  try {
    const q = query(
      collection(db, roomsPath),
      where('playerUids', 'array-contains', uid),
      limit(5)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;

    const active = snap.docs
      .filter((d) => (d.data() as RoomDocument).status !== 'finished')
      .sort((a, b) => {
        const ta = (a.data() as RoomDocument).updatedAt?.toMillis?.() ?? 0;
        const tb = (b.data() as RoomDocument).updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });

    return active[0]?.id ?? null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, roomsPath);
  }
}

export function subscribeToRoom(
  code: string,
  onData: (room: RoomDocument) => void,
  onMissing: () => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `rooms/${code}`;
  return onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      if (!snap.exists()) {
        onMissing();
        return;
      }
      onData(snap.data() as RoomDocument);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToPlayers(
  code: string,
  onData: (playersByUid: Record<string, RoomPlayerDocument>) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `rooms/${code}/players`;
  const q = query(collection(db, 'rooms', code, 'players'), limit(MAX_PLAYERS));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, RoomPlayerDocument> = {};
      snapshot.forEach((docSnap) => {
        map[docSnap.id] = docSnap.data() as RoomPlayerDocument;
      });
      onData(map);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function toggleMyReady(
  code: string,
  uid: string,
  nextReady: boolean
): Promise<void> {
  const path = `rooms/${code}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', code, 'players', uid), {
      ready: nextReady,
      connected: true,
      lastSeenAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pingPlayerPresence(
  code: string,
  uid: string,
  connected: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', code, 'players', uid), {
      connected,
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background presence ping
  }
}

export async function leaveRoomAsGuest(code: string, uid: string): Promise<void> {
  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', uid);

  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;

      const data = roomSnap.data() as RoomDocument;
      if (data.status !== 'waiting') {
        throw new RoomServiceError(
          'Não é possível sair depois que o campeonato começou.'
        );
      }
      if (data.hostId === uid) {
        throw new RoomServiceError(
          'O anfitrião deve usar "Encerrar sala" para finalizar o lobby.'
        );
      }
      if (!data.playerUids.includes(uid)) return;

      const nextUids = data.playerUids.filter((id) => id !== uid);
      tx.update(roomRef, {
        playerCount: nextUids.length,
        playerUids: nextUids,
        updatedAt: serverTimestamp(),
      });
      tx.delete(playerRef);
    });
  } catch (error) {
    if (error instanceof RoomServiceError) throw error;
    handleFirestoreError(error, OperationType.DELETE, `rooms/${code}/players/${uid}`);
  }
}

export async function closeRoomAsHost(
  code: string,
  playerUids: string[]
): Promise<void> {
  const path = `rooms/${code}`;
  try {
    const batch = writeBatch(db);
    for (const uid of playerUids) {
      batch.delete(doc(db, 'rooms', code, 'players', uid));
    }
    batch.delete(doc(db, 'rooms', code));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function shuffleRoomMatchups(
  code: string,
  currentUids: string[]
): Promise<void> {
  if (currentUids.length < 2) return;
  const shuffled = [...currentUids];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      playerUids: shuffled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startChampionship(
  code: string,
  playerUids: string[]
): Promise<void> {
  if (playerUids.length !== MAX_PLAYERS) {
    throw new RoomServiceError(
      'São necessários exatamente 4 jogadores conectados para iniciar o campeonato.'
    );
  }

  const roomRef = doc(db, 'rooms', code);
  const semi1Ref = doc(db, 'rooms', code, 'matches', 'semi1');
  const semi2Ref = doc(db, 'rooms', code, 'matches', 'semi2');

  try {
    const [semi1Snap, semi2Snap] = await Promise.all([
      getDoc(semi1Ref),
      getDoc(semi2Ref),
    ]);

    const batch = writeBatch(db);

    if (semi1Snap.exists()) {
      batch.update(semi1Ref, {
        player1Uid: playerUids[0],
        player2Uid: playerUids[1],
        status: 'active',
        currentQuestionIndex: 0,
        questionPhase: 'waiting',
        questionEndsAt: null,
        questionStartedAt: null,
        score1: 0,
        score2: 0,
        p1AnsweredIndex: -1,
        p2AnsweredIndex: -1,
        p1Choice: -1,
        p2Choice: -1,
        p1Mode: 'options',
        p2Mode: 'options',
        p1GuessText: '',
        p2GuessText: '',
        winnerUid: null,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(semi1Ref, {
        matchId: 'semi1',
        roomCode: code,
        label: 'Semifinal 1',
        player1Uid: playerUids[0],
        player2Uid: playerUids[1],
        status: 'active',
        currentQuestionIndex: 0,
        questionCount: 0,
        questionPhase: 'waiting',
        questionDurationSec: 20,
        questionEndsAt: null,
        questionStartedAt: null,
        score1: 0,
        score2: 0,
        p1AnsweredIndex: -1,
        p2AnsweredIndex: -1,
        p1Choice: -1,
        p2Choice: -1,
        p1Mode: 'options',
        p2Mode: 'options',
        p1GuessText: '',
        p2GuessText: '',
        winnerUid: null,
        updatedAt: serverTimestamp(),
      });
    }

    if (semi2Snap.exists()) {
      batch.update(semi2Ref, {
        player1Uid: playerUids[2],
        player2Uid: playerUids[3],
        status: 'active',
        currentQuestionIndex: 0,
        questionPhase: 'waiting',
        questionEndsAt: null,
        questionStartedAt: null,
        score1: 0,
        score2: 0,
        p1AnsweredIndex: -1,
        p2AnsweredIndex: -1,
        p1Choice: -1,
        p2Choice: -1,
        p1Mode: 'options',
        p2Mode: 'options',
        p1GuessText: '',
        p2GuessText: '',
        winnerUid: null,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(semi2Ref, {
        matchId: 'semi2',
        roomCode: code,
        label: 'Semifinal 2',
        player1Uid: playerUids[2],
        player2Uid: playerUids[3],
        status: 'active',
        currentQuestionIndex: 0,
        questionCount: 0,
        questionPhase: 'waiting',
        questionDurationSec: 20,
        questionEndsAt: null,
        questionStartedAt: null,
        score1: 0,
        score2: 0,
        p1AnsweredIndex: -1,
        p2AnsweredIndex: -1,
        p1Choice: -1,
        p2Choice: -1,
        p1Mode: 'options',
        p2Mode: 'options',
        p1GuessText: '',
        p2GuessText: '',
        winnerUid: null,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(roomRef, {
      status: 'semifinals',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${code}`);
  }
}

export async function updateSemifinalWinner(
  code: string,
  semi: 'A' | 'B',
  winnerUid: string | null,
  currentA: string | null,
  currentB: string | null
): Promise<void> {
  const nextA = semi === 'A' ? winnerUid : currentA;
  const nextB = semi === 'B' ? winnerUid : currentB;
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      semiAWinnerUid: nextA,
      semiBWinnerUid: nextB,
      status: 'semifinals',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export const FINAL_COUNTDOWN_SEC = 10;

export async function advanceToFinal(
  code: string,
  semiAWinnerUid: string,
  semiBWinnerUid: string
): Promise<void> {
  if (!semiAWinnerUid || !semiBWinnerUid || semiAWinnerUid === semiBWinnerUid) {
    throw new RoomServiceError(
      'Defina os dois finalistas antes de avançar para a Grande Final.'
    );
  }
  const roomRef = doc(db, 'rooms', code);
  const finalRef = doc(db, 'rooms', code, 'matches', 'final');
  const countdownEndsAt = Timestamp.fromMillis(
    Date.now() + FINAL_COUNTDOWN_SEC * 1000
  );

  try {
    const finalSnap = await getDoc(finalRef);
    const batch = writeBatch(db);

    if (finalSnap.exists()) {
      batch.update(finalRef, {
        player1Uid: semiAWinnerUid,
        player2Uid: semiBWinnerUid,
        status: 'active',
        currentQuestionIndex: 0,
        questionPhase: 'waiting',
        questionEndsAt: null,
        questionStartedAt: null,
        countdownEndsAt,
        score1: 0,
        score2: 0,
        p1AnsweredIndex: -1,
        p2AnsweredIndex: -1,
        p1Choice: -1,
        p2Choice: -1,
        p1Mode: 'options',
        p2Mode: 'options',
        p1GuessText: '',
        p2GuessText: '',
        winnerUid: null,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(finalRef, {
        matchId: 'final',
        roomCode: code,
        label: 'Grande Final',
        player1Uid: semiAWinnerUid,
        player2Uid: semiBWinnerUid,
        status: 'active',
        currentQuestionIndex: 0,
        questionCount: 0,
        questionPhase: 'waiting',
        questionDurationSec: 20,
        questionEndsAt: null,
        questionStartedAt: null,
        countdownEndsAt,
        score1: 0,
        score2: 0,
        p1AnsweredIndex: -1,
        p2AnsweredIndex: -1,
        p1Choice: -1,
        p2Choice: -1,
        p1Mode: 'options',
        p2Mode: 'options',
        p1GuessText: '',
        p2GuessText: '',
        winnerUid: null,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(roomRef, {
      semiAWinnerUid,
      semiBWinnerUid,
      status: 'final',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${code}`);
  }
}

export async function returnToSemifinals(code: string): Promise<void> {
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      championUid: null,
      status: 'semifinals',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function declareChampion(
  code: string,
  championUid: string
): Promise<void> {
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      championUid,
      status: 'finished',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
