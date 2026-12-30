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
  AUTO_QUESTIONS_PER_MATCH,
  computeTotalQuestionDurationSec,
  drawQuestionsByPhase,
  normalizeQuestionKey,
} from './questionDraw';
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
  const semi1QuestionsCol = collection(db, 'rooms', code, 'matches', 'semi1', 'questions');
  const semi2QuestionsCol = collection(db, 'rooms', code, 'matches', 'semi2', 'questions');

  try {
    const [semi1Snap, semi2Snap, semi1QSnap, semi2QSnap] = await Promise.all([
      getDoc(semi1Ref),
      getDoc(semi2Ref),
      getDocs(query(semi1QuestionsCol, limit(30))),
      getDocs(query(semi2QuestionsCol, limit(30))),
    ]);

    const existingSemi1 = semi1QSnap.docs
      .map((d) => ({
        index: Number(d.data().index ?? 0),
        text: String(d.data().text ?? ''),
        durationSec: Number(d.data().durationSec ?? 20),
      }))
      .sort((a, b) => a.index - b.index);
    const existingSemi2 = semi2QSnap.docs
      .map((d) => ({
        index: Number(d.data().index ?? 0),
        text: String(d.data().text ?? ''),
        durationSec: Number(d.data().durationSec ?? 20),
      }))
      .sort((a, b) => a.index - b.index);

    const usedTexts = new Set<string>();
    existingSemi1.forEach((q) => usedTexts.add(normalizeQuestionKey(q.text)));
    existingSemi2.forEach((q) => usedTexts.add(normalizeQuestionKey(q.text)));

    const neededSemi1 = Math.max(0, AUTO_QUESTIONS_PER_MATCH - existingSemi1.length);
    const neededSemi2 = Math.max(0, AUTO_QUESTIONS_PER_MATCH - existingSemi2.length);

    // Sorteia 15 perguntas únicas (Fácil/Média) para cada semifinal, sem repetição entre elas
    const drawnSemi1 = drawQuestionsByPhase('semifinal', neededSemi1, usedTexts);
    const drawnSemi2 = drawQuestionsByPhase('semifinal', neededSemi2, usedTexts);

    const semi1Total = existingSemi1.length + drawnSemi1.length;
    const semi2Total = existingSemi2.length + drawnSemi2.length;

    const firstSemi1 = existingSemi1[0] ?? drawnSemi1[0];
    const firstSemi2 = existingSemi2[0] ?? drawnSemi2[0];

    const now = Date.now();
    const startedAt = Timestamp.fromMillis(now);

    const semi1Duration = computeTotalQuestionDurationSec(
      firstSemi1?.durationSec ?? 20,
      firstSemi1?.text ?? ''
    );
    const semi2Duration = computeTotalQuestionDurationSec(
      firstSemi2?.durationSec ?? 20,
      firstSemi2?.text ?? ''
    );

    const semi1EndsAt = Timestamp.fromMillis(now + semi1Duration * 1000);
    const semi2EndsAt = Timestamp.fromMillis(now + semi2Duration * 1000);

    const batch = writeBatch(db);
    const baseTime = now;

    const semi1StartIndex =
      existingSemi1.length === 0
        ? 0
        : Math.max(...existingSemi1.map((q) => q.index)) + 1;
    drawnSemi1.forEach((q, idx) => {
      const qId = `auto_s1_${baseTime}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
      batch.set(
        doc(db, 'rooms', code, 'matches', 'semi1', 'questions', qId),
        {
          index: Math.min(29, semi1StartIndex + idx),
          text: q.text,
          options: q.options,
          correctIndex: q.correctIndex,
          durationSec: q.durationSec,
          isExtra: false,
          createdAt: serverTimestamp(),
        }
      );
    });

    const semi2StartIndex =
      existingSemi2.length === 0
        ? 0
        : Math.max(...existingSemi2.map((q) => q.index)) + 1;
    drawnSemi2.forEach((q, idx) => {
      const qId = `auto_s2_${baseTime}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
      batch.set(
        doc(db, 'rooms', code, 'matches', 'semi2', 'questions', qId),
        {
          index: Math.min(29, semi2StartIndex + idx),
          text: q.text,
          options: q.options,
          correctIndex: q.correctIndex,
          durationSec: q.durationSec,
          isExtra: false,
          createdAt: serverTimestamp(),
        }
      );
    });

    const semi1Payload = {
      player1Uid: playerUids[0],
      player2Uid: playerUids[1],
      status: 'active' as const,
      currentQuestionIndex: 0,
      questionCount: semi1Total,
      questionPhase: 'answering' as const,
      questionDurationSec: semi1Duration,
      questionStartedAt: startedAt,
      questionEndsAt: semi1EndsAt,
      score1: 0,
      score2: 0,
      p1AnsweredIndex: -1,
      p2AnsweredIndex: -1,
      p1Choice: -1,
      p2Choice: -1,
      p1Mode: 'options' as const,
      p2Mode: 'options' as const,
      p1GuessText: '',
      p2GuessText: '',
      buzzedByUid: null,
      buzzedWordCount: 0,
      winnerUid: null,
      updatedAt: serverTimestamp(),
    };

    if (semi1Snap.exists()) {
      batch.update(semi1Ref, semi1Payload);
    } else {
      batch.set(semi1Ref, {
        matchId: 'semi1',
        roomCode: code,
        label: 'Semifinal 1',
        ...semi1Payload,
      });
    }

    const semi2Payload = {
      player1Uid: playerUids[2],
      player2Uid: playerUids[3],
      status: 'active' as const,
      currentQuestionIndex: 0,
      questionCount: semi2Total,
      questionPhase: 'answering' as const,
      questionDurationSec: semi2Duration,
      questionStartedAt: startedAt,
      questionEndsAt: semi2EndsAt,
      score1: 0,
      score2: 0,
      p1AnsweredIndex: -1,
      p2AnsweredIndex: -1,
      p1Choice: -1,
      p2Choice: -1,
      p1Mode: 'options' as const,
      p2Mode: 'options' as const,
      p1GuessText: '',
      p2GuessText: '',
      buzzedByUid: null,
      buzzedWordCount: 0,
      winnerUid: null,
      updatedAt: serverTimestamp(),
    };

    if (semi2Snap.exists()) {
      batch.update(semi2Ref, semi2Payload);
    } else {
      batch.set(semi2Ref, {
        matchId: 'semi2',
        roomCode: code,
        label: 'Semifinal 2',
        ...semi2Payload,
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
  const finalQuestionsCol = collection(db, 'rooms', code, 'matches', 'final', 'questions');
  const countdownEndsAt = Timestamp.fromMillis(
    Date.now() + FINAL_COUNTDOWN_SEC * 1000
  );

  try {
    const [finalSnap, finalQSnap] = await Promise.all([
      getDoc(finalRef),
      getDocs(query(finalQuestionsCol, limit(30))),
    ]);

    const existingFinal = finalQSnap.docs.map((d) => ({
      index: Number(d.data().index ?? 0),
      text: String(d.data().text ?? ''),
    }));
    const usedTexts = new Set<string>();
    existingFinal.forEach((q) => usedTexts.add(normalizeQuestionKey(q.text)));

    const neededFinal = Math.max(0, AUTO_QUESTIONS_PER_MATCH - existingFinal.length);
    const drawnFinal = drawQuestionsByPhase('dificil', neededFinal, usedTexts);
    const finalTotal = existingFinal.length + drawnFinal.length;

    const batch = writeBatch(db);
    const baseTime = Date.now();
    const startIndex =
      existingFinal.length === 0
        ? 0
        : Math.max(...existingFinal.map((q) => q.index)) + 1;

    drawnFinal.forEach((q, idx) => {
      const qId = `auto_f_${baseTime}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
      batch.set(
        doc(db, 'rooms', code, 'matches', 'final', 'questions', qId),
        {
          index: Math.min(29, startIndex + idx),
          text: q.text,
          options: q.options,
          correctIndex: q.correctIndex,
          durationSec: q.durationSec,
          isExtra: false,
          createdAt: serverTimestamp(),
        }
      );
    });

    const finalPayload = {
      player1Uid: semiAWinnerUid,
      player2Uid: semiBWinnerUid,
      status: 'active' as const,
      currentQuestionIndex: 0,
      questionCount: finalTotal,
      questionPhase: 'waiting' as const,
      questionEndsAt: null,
      questionStartedAt: null,
      countdownEndsAt,
      score1: 0,
      score2: 0,
      p1AnsweredIndex: -1,
      p2AnsweredIndex: -1,
      p1Choice: -1,
      p2Choice: -1,
      p1Mode: 'options' as const,
      p2Mode: 'options' as const,
      p1GuessText: '',
      p2GuessText: '',
      buzzedByUid: null,
      buzzedWordCount: 0,
      winnerUid: null,
      updatedAt: serverTimestamp(),
    };

    if (finalSnap.exists()) {
      batch.update(finalRef, finalPayload);
    } else {
      batch.set(finalRef, {
        matchId: 'final',
        roomCode: code,
        label: 'Grande Final',
        questionDurationSec: 20,
        ...finalPayload,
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
