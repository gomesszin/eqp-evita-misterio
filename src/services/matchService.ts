import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { RoomServiceError } from './roomService';
import {
  AUTO_ADVANCE_DELAY_MS,
  AUTO_QUESTIONS_PER_MATCH,
  computeSpeechDurationMs,
  computeSpeechDurationSec,
  computeTotalQuestionDurationSec,
  drawQuestionsByPhase,
  MAX_DURATION_SEC,
  MIN_DURATION_SEC,
  normalizeQuestionKey,
  splitSpeechWords,
} from './questionDraw';
import type {
  MatchId,
  MatchQuestionDocument,
  SemifinalMatchDocument,
} from '../types/tournament';

export {
  AUTO_ADVANCE_DELAY_MS,
  AUTO_QUESTIONS_PER_MATCH,
  computeSpeechDurationMs,
  computeSpeechDurationSec,
  MAX_DURATION_SEC,
  MIN_DURATION_SEC,
  splitSpeechWords,
};

export const QUESTION_MAX_LENGTH = 280;
export const OPTION_MAX_LENGTH = 100;
export const GUESS_MAX_LENGTH = 100;
export const BUZZER_ANSWER_SECONDS = 10;
export const MAX_QUESTIONS_PER_MATCH = 30;

const SPEECH_MAX_MS = 10000;

export function normalizeGuessText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STRIP_PREFIX_RE = /^(?:o|a|os|as|de|do|da|dos|das|fc|ec|sc|ac|cr|se|ca|clube|selecao)\s+/;

function stripLeadingPrefixes(normalized: string): string {
  let out = normalized;
  let prev = '';
  while (out !== prev) {
    prev = out;
    out = out.replace(STRIP_PREFIX_RE, '').trim();
  }
  return out;
}

export function doesGuessMatchAnswer(
  guess: string,
  correctOption: string
): boolean {
  const g = normalizeGuessText(guess);
  const c = normalizeGuessText(correctOption);
  if (!g || !c) return false;
  if (g === c) return true;

  // Atalhos comuns para perguntas de Verdadeiro ou Falso
  if (c === 'verdadeiro' && (g === 'v' || g === 'verdade' || g === 'true')) {
    return true;
  }
  if (c === 'falso' && (g === 'f' || g === 'false')) {
    return true;
  }

  // Comparação sem conteúdo entre parênteses (ex.: "Palmeiras (2021)" -> "palmeiras")
  const baseOption = normalizeGuessText(correctOption.replace(/\([^)]*\)/g, ' '));
  if (baseOption && g === baseOption) return true;

  const gClean = stripLeadingPrefixes(g);
  const cClean = stripLeadingPrefixes(baseOption || c);
  if (gClean && cClean && gClean === cClean) return true;

  // Permite sobrenome único quando claro (ex.: "Modric" para "Luka Modrić")
  const cTokens = cClean.split(' ').filter(Boolean);
  if (
    gClean.length >= 5 &&
    !gClean.includes(' ') &&
    cTokens.length >= 2 &&
    cTokens.length <= 3 &&
    cTokens[cTokens.length - 1] === gClean
  ) {
    return true;
  }

  return false;
}

export interface NewQuestionInput {
  text: string;
  options: [string, string, string, string, string];
  correctIndex: number;
  durationSec: number;
  isExtra?: boolean;
}

const MATCH_LABELS: Record<MatchId, string> = {
  semi1: 'Semifinal 1',
  semi2: 'Semifinal 2',
  final: 'Grande Final',
};

function sanitizeQuestionInput(input: NewQuestionInput): NewQuestionInput {
  const text = input.text.trim().slice(0, QUESTION_MAX_LENGTH);
  if (text.length < 3) {
    throw new RoomServiceError('Digite o enunciado da pergunta (mín. 3 letras).');
  }

  const options = input.options.map((opt) =>
    opt.trim().slice(0, OPTION_MAX_LENGTH)
  ) as [string, string, string, string, string];

  if (options.length !== 5 || options.some((opt) => opt.length < 1)) {
    throw new RoomServiceError(
      'Preencha todas as 5 alternativas (A, B, C, D e E).'
    );
  }

  const correctIndex = Math.max(0, Math.min(4, Math.round(input.correctIndex)));
  const durationSec = Math.min(
    MAX_DURATION_SEC,
    Math.max(MIN_DURATION_SEC, Math.round(input.durationSec) || 20)
  );

  const isExtra = Boolean(input.isExtra);
  return { text, options, correctIndex, durationSec, isExtra };
}

export function subscribeToAllMatches(
  code: string,
  onData: (matches: {
    semi1: SemifinalMatchDocument | null;
    semi2: SemifinalMatchDocument | null;
    finalMatch: SemifinalMatchDocument | null;
  }) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `rooms/${code}/matches`;
  const q = query(collection(db, 'rooms', code, 'matches'), limit(3));
  return onSnapshot(
    q,
    (snapshot) => {
      let semi1: SemifinalMatchDocument | null = null;
      let semi2: SemifinalMatchDocument | null = null;
      let finalMatch: SemifinalMatchDocument | null = null;
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as SemifinalMatchDocument;
        if (docSnap.id === 'semi1') semi1 = data;
        if (docSnap.id === 'semi2') semi2 = data;
        if (docSnap.id === 'final') finalMatch = data;
      });
      onData({ semi1, semi2, finalMatch });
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

export function subscribeToMatchQuestions(
  code: string,
  matchId: MatchId,
  onData: (questions: MatchQuestionDocument[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `rooms/${code}/matches/${matchId}/questions`;
  const q = query(
    collection(db, 'rooms', code, 'matches', matchId, 'questions'),
    limit(MAX_QUESTIONS_PER_MATCH)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: MatchQuestionDocument[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const opts = (data.options as string[]) ?? [];
        const normalized: [string, string, string, string, string] = [
          opts[0] ?? '',
          opts[1] ?? '',
          opts[2] ?? '',
          opts[3] ?? '',
          opts[4] ?? '',
        ];
        list.push({
          id: docSnap.id,
          index: data.index as number,
          text: data.text as string,
          options: normalized,
          correctIndex: data.correctIndex as number,
          durationSec: data.durationSec as number,
          isExtra: Boolean(data.isExtra),
          createdAt: (data.createdAt as Timestamp) ?? null,
        });
      });
      list.sort((a, b) => {
        if (a.index !== b.index) return a.index - b.index;
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return ta - tb;
      });
      onData(list);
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

export async function addMatchQuestion(
  code: string,
  matchId: MatchId,
  player1Uid: string | null,
  player2Uid: string | null,
  existingQuestions: MatchQuestionDocument[],
  input: NewQuestionInput
): Promise<void> {
  const clean = sanitizeQuestionInput(input);

  if (existingQuestions.length >= MAX_QUESTIONS_PER_MATCH) {
    throw new RoomServiceError(
      `Limite de ${MAX_QUESTIONS_PER_MATCH} perguntas por confronto atingido.`
    );
  }

  const nextIndex =
    existingQuestions.length === 0
      ? 0
      : Math.min(29, Math.max(...existingQuestions.map((q) => q.index)) + 1);

  const matchRef = doc(db, 'rooms', code, 'matches', matchId);
  const questionId = `q${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const questionRef = doc(
    db,
    'rooms',
    code,
    'matches',
    matchId,
    'questions',
    questionId
  );

  try {
    const matchSnap = await getDoc(matchRef);
    const batch = writeBatch(db);

    if (!matchSnap.exists()) {
      batch.set(matchRef, {
        matchId,
        roomCode: code,
        label: MATCH_LABELS[matchId],
        player1Uid,
        player2Uid,
        status: 'setup',
        currentQuestionIndex: 0,
        questionCount: 1,
        questionPhase: 'waiting',
        questionDurationSec: clean.durationSec,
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
        buzzedByUid: null,
        buzzedWordCount: 0,
        winnerUid: null,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(matchRef, {
        questionCount: existingQuestions.length + 1,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(questionRef, {
      index: nextIndex,
      text: clean.text,
      options: clean.options,
      correctIndex: clean.correctIndex,
      durationSec: clean.durationSec,
      isExtra: Boolean(clean.isExtra),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `rooms/${code}/matches/${matchId}/questions/${questionId}`
    );
  }
}

export async function batchAddMatchQuestions(
  code: string,
  matchId: MatchId,
  player1Uid: string | null,
  player2Uid: string | null,
  existingQuestions: MatchQuestionDocument[],
  inputs: NewQuestionInput[]
): Promise<number> {
  if (inputs.length === 0) return 0;

  const availableSlots = MAX_QUESTIONS_PER_MATCH - existingQuestions.length;
  if (availableSlots <= 0) {
    throw new RoomServiceError(
      `Limite de ${MAX_QUESTIONS_PER_MATCH} perguntas por confronto atingido.`
    );
  }

  const sanitized = inputs
    .slice(0, availableSlots)
    .map((item) => sanitizeQuestionInput(item));

  let nextIndex =
    existingQuestions.length === 0
      ? 0
      : Math.max(...existingQuestions.map((q) => q.index)) + 1;

  const matchRef = doc(db, 'rooms', code, 'matches', matchId);

  try {
    const matchSnap = await getDoc(matchRef);
    const batch = writeBatch(db);
    const baseTime = Date.now();

    if (!matchSnap.exists()) {
      batch.set(matchRef, {
        matchId,
        roomCode: code,
        label: MATCH_LABELS[matchId],
        player1Uid,
        player2Uid,
        status: 'setup',
        currentQuestionIndex: 0,
        questionCount: sanitized.length,
        questionPhase: 'waiting',
        questionDurationSec: sanitized[0].durationSec,
        questionEndsAt: null,
        questionStartedAt: null,
        countdownEndsAt: null,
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
        buzzedByUid: null,
        buzzedWordCount: 0,
        winnerUid: null,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(matchRef, {
        questionCount: existingQuestions.length + sanitized.length,
        updatedAt: serverTimestamp(),
      });
    }

    sanitized.forEach((clean, idx) => {
      const qIndex = Math.min(29, nextIndex + idx);
      const qId = `q${baseTime}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
      const qRef = doc(
        db,
        'rooms',
        code,
        'matches',
        matchId,
        'questions',
        qId
      );
      batch.set(qRef, {
        index: qIndex,
        text: clean.text,
        options: clean.options,
        correctIndex: clean.correctIndex,
        durationSec: clean.durationSec,
        isExtra: Boolean(clean.isExtra),
        createdAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return sanitized.length;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `rooms/${code}/matches/${matchId}/questions`
    );
  }
}

export async function updateMatchQuestion(
  code: string,
  matchId: MatchId,
  questionId: string,
  input: NewQuestionInput
): Promise<void> {
  const clean = sanitizeQuestionInput(input);
  const path = `rooms/${code}/matches/${matchId}/questions/${questionId}`;
  try {
    await updateDoc(doc(db, 'rooms', code, 'matches', matchId, 'questions', questionId), {
      text: clean.text,
      options: clean.options,
      correctIndex: clean.correctIndex,
      durationSec: clean.durationSec,
      isExtra: Boolean(clean.isExtra),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMatchQuestion(
  code: string,
  matchId: MatchId,
  questionId: string,
  remainingCount: number
): Promise<void> {
  const matchRef = doc(db, 'rooms', code, 'matches', matchId);
  const questionRef = doc(
    db,
    'rooms',
    code,
    'matches',
    matchId,
    'questions',
    questionId
  );

  try {
    const batch = writeBatch(db);
    batch.delete(questionRef);
    batch.update(matchRef, {
      questionCount: Math.max(0, remainingCount),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `rooms/${code}/matches/${matchId}/questions/${questionId}`
    );
  }
}

export async function skipMatchCountdown(
  code: string,
  matchId: MatchId
): Promise<void> {
  const path = `rooms/${code}/matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'rooms', code, 'matches', matchId), {
      countdownEndsAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function launchMatchQuestion(
  code: string,
  matchId: MatchId,
  durationSec: number,
  questionText = ''
): Promise<void> {
  const clampedAnswerDuration = Math.min(
    MAX_DURATION_SEC,
    Math.max(MIN_DURATION_SEC, Math.round(durationSec) || 20)
  );
  const speechSec = questionText ? computeSpeechDurationSec(questionText) : 0;
  const totalDuration = Math.min(MAX_DURATION_SEC, clampedAnswerDuration + speechSec);
  const now = Date.now();
  const startedAt = Timestamp.fromMillis(now);
  const endsAt = Timestamp.fromMillis(now + totalDuration * 1000);
  const path = `rooms/${code}/matches/${matchId}`;

  try {
    await updateDoc(doc(db, 'rooms', code, 'matches', matchId), {
      countdownEndsAt: null,
      questionPhase: 'answering',
      questionDurationSec: totalDuration,
      questionStartedAt: startedAt,
      questionEndsAt: endsAt,
      p1AnsweredIndex: -1,
      p2AnsweredIndex: -1,
      p1Choice: -1,
      p2Choice: -1,
      p1Mode: 'options',
      p2Mode: 'options',
      p1GuessText: '',
      p2GuessText: '',
      buzzedByUid: null,
      buzzedWordCount: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function skipSpeechReveal(
  code: string,
  matchId: MatchId,
  answerDurationSec: number
): Promise<void> {
  const clampedAnswerDuration = Math.min(
    MAX_DURATION_SEC,
    Math.max(MIN_DURATION_SEC, Math.round(answerDurationSec) || 20)
  );
  const now = Date.now();
  // Coloca questionStartedAt no passado suficiente para liberar imediatamente texto completo e alternativas
  const pastStartedAt = Timestamp.fromMillis(now - (SPEECH_MAX_MS + 1000));
  const endsAt = Timestamp.fromMillis(now + clampedAnswerDuration * 1000);
  const path = `rooms/${code}/matches/${matchId}`;

  try {
    await updateDoc(doc(db, 'rooms', code, 'matches', matchId), {
      questionStartedAt: pastStartedAt,
      questionEndsAt: endsAt,
      questionDurationSec: clampedAnswerDuration,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function enterPlayerGuessMode(
  code: string,
  matchId: MatchId,
  playerNumber: 1 | 2,
  questionIndex: number,
  stoppedWordCount: number
): Promise<void> {
  const path = `rooms/${code}/matches/${matchId}`;
  const clampedWordCount = Math.max(1, Math.min(200, Math.round(stoppedWordCount) || 1));
  try {
    await runTransaction(db, async (tx) => {
      const matchRef = doc(db, 'rooms', code, 'matches', matchId);
      const snap = await tx.get(matchRef);
      if (!snap.exists()) return;
      const data = snap.data() as SemifinalMatchDocument;
      if (data.status !== 'active' || data.questionPhase !== 'answering') {
        throw new RoomServiceError('Esta pergunta não está mais aceitando respostas.');
      }

      const myUid = playerNumber === 1 ? data.player1Uid : data.player2Uid;
      if (!myUid) {
        throw new RoomServiceError('Jogador não encontrado nesta partida.');
      }

      if (data.buzzedByUid) {
        if (data.buzzedByUid === myUid) return;
        throw new RoomServiceError(
          'O adversário apertou Adivinhar primeiro! A vez de responder é dele.'
        );
      }

      const endsAt = Timestamp.fromMillis(Date.now() + BUZZER_ANSWER_SECONDS * 1000);

      if (playerNumber === 1) {
        if (data.p1AnsweredIndex === questionIndex) {
          throw new RoomServiceError('Você já respondeu a esta pergunta.');
        }
        tx.update(matchRef, {
          buzzedByUid: myUid,
          buzzedWordCount: clampedWordCount,
          p1Mode: 'guess',
          questionDurationSec: BUZZER_ANSWER_SECONDS,
          questionEndsAt: endsAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        if (data.p2AnsweredIndex === questionIndex) {
          throw new RoomServiceError('Você já respondeu a esta pergunta.');
        }
        tx.update(matchRef, {
          buzzedByUid: myUid,
          buzzedWordCount: clampedWordCount,
          p2Mode: 'guess',
          questionDurationSec: BUZZER_ANSWER_SECONDS,
          questionEndsAt: endsAt,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof RoomServiceError) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitPlayerGuess(
  code: string,
  matchId: MatchId,
  playerNumber: 1 | 2,
  questionIndex: number,
  rawGuess: string
): Promise<void> {
  const guessText = rawGuess.trim().replace(/\s+/g, ' ').slice(0, GUESS_MAX_LENGTH);
  if (!guessText) {
    throw new RoomServiceError('Digite sua resposta antes de enviar.');
  }

  const path = `rooms/${code}/matches/${matchId}`;
  try {
    await runTransaction(db, async (tx) => {
      const matchRef = doc(db, 'rooms', code, 'matches', matchId);
      const snap = await tx.get(matchRef);
      if (!snap.exists()) return;
      const data = snap.data() as SemifinalMatchDocument;
      if (data.status !== 'active' || data.questionPhase !== 'answering') {
        throw new RoomServiceError('Esta pergunta não está mais aceitando respostas.');
      }

      const myUid = playerNumber === 1 ? data.player1Uid : data.player2Uid;
      if (data.buzzedByUid && data.buzzedByUid !== myUid) {
        throw new RoomServiceError(
          'Somente quem apertou Adivinhar primeiro pode responder a esta pergunta.'
        );
      }

      if (playerNumber === 1) {
        if (data.p1AnsweredIndex === questionIndex) {
          throw new RoomServiceError('Você já respondeu a esta pergunta.');
        }
        tx.update(matchRef, {
          p1AnsweredIndex: questionIndex,
          p1Choice: -1,
          p1Mode: 'guess',
          p1GuessText: guessText,
          updatedAt: serverTimestamp(),
        });
      } else {
        if (data.p2AnsweredIndex === questionIndex) {
          throw new RoomServiceError('Você já respondeu a esta pergunta.');
        }
        tx.update(matchRef, {
          p2AnsweredIndex: questionIndex,
          p2Choice: -1,
          p2Mode: 'guess',
          p2GuessText: guessText,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof RoomServiceError) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitPlayerAnswer(
  code: string,
  matchId: MatchId,
  playerNumber: 1 | 2,
  questionIndex: number,
  choice: number
): Promise<void> {
  const path = `rooms/${code}/matches/${matchId}`;
  try {
    await runTransaction(db, async (tx) => {
      const matchRef = doc(db, 'rooms', code, 'matches', matchId);
      const snap = await tx.get(matchRef);
      if (!snap.exists()) return;
      const data = snap.data() as SemifinalMatchDocument;
      if (data.status !== 'active' || data.questionPhase !== 'answering') {
        throw new RoomServiceError('Esta pergunta não está mais aceitando respostas.');
      }
      if (data.buzzedByUid) {
        throw new RoomServiceError(
          'O adversário já respondeu primeiro! Somente a primeira resposta vale.'
        );
      }
      const myUid = playerNumber === 1 ? data.player1Uid : data.player2Uid;
      if (!myUid) {
        throw new RoomServiceError('Jogador não encontrado nesta partida.');
      }
      if (playerNumber === 1) {
        if (data.p1Mode === 'guess') {
          throw new RoomServiceError(
            'Você clicou em Adivinhar e deve responder escrevendo, sem alternativas.'
          );
        }
        if (data.p1AnsweredIndex === questionIndex) {
          throw new RoomServiceError('Você já respondeu a esta pergunta.');
        }
        tx.update(matchRef, {
          buzzedByUid: myUid,
          p1AnsweredIndex: questionIndex,
          p1Choice: choice,
          updatedAt: serverTimestamp(),
        });
      } else {
        if (data.p2Mode === 'guess') {
          throw new RoomServiceError(
            'Você clicou em Adivinhar e deve responder escrevendo, sem alternativas.'
          );
        }
        if (data.p2AnsweredIndex === questionIndex) {
          throw new RoomServiceError('Você já respondeu a esta pergunta.');
        }
        tx.update(matchRef, {
          buzzedByUid: myUid,
          p2AnsweredIndex: questionIndex,
          p2Choice: choice,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof RoomServiceError) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Idempotent atomic transaction: guarantees duplicate reveals can never double-score
export async function revealAndScoreQuestion(
  code: string,
  matchId: MatchId,
  correctIndex: number | null,
  correctOptionText?: string
): Promise<void> {
  const matchRef = doc(db, 'rooms', code, 'matches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(matchRef);
      if (!snap.exists()) return;
      const match = snap.data() as SemifinalMatchDocument;
      if (match.status !== 'active' || match.questionPhase !== 'answering') {
        return; // Already revealed or finished — no double scoring
      }

      let nextScore1 = match.score1;
      let nextScore2 = match.score2;

      if (correctIndex !== null) {
        const firstIsP1 =
          Boolean(match.buzzedByUid) && match.buzzedByUid === match.player1Uid;
        const firstIsP2 =
          Boolean(match.buzzedByUid) && match.buzzedByUid === match.player2Uid;

        if (firstIsP1 || firstIsP2) {
          // Regra Domingo Legal / Passa ou Repassa (vale tanto para Adivinhar quanto para A–E):
          // Apenas quem responde primeiro pode pontuar; se errar ou estourar o tempo, o adversário ganha +1 ponto!
          if (firstIsP1) {
            const p1DidAnswer = match.p1AnsweredIndex === match.currentQuestionIndex;
            const p1IsGuess = match.p1Mode === 'guess';
            const p1Correct =
              p1DidAnswer &&
              (p1IsGuess
                ? Boolean(match.p1GuessText?.trim()) &&
                  Boolean(correctOptionText) &&
                  doesGuessMatchAnswer(match.p1GuessText ?? '', correctOptionText ?? '')
                : match.p1Choice === correctIndex);
            if (p1Correct) {
              nextScore1 = Math.min(999, nextScore1 + 1);
            } else {
              nextScore2 = Math.min(999, nextScore2 + 1);
            }
          } else {
            const p2DidAnswer = match.p2AnsweredIndex === match.currentQuestionIndex;
            const p2IsGuess = match.p2Mode === 'guess';
            const p2Correct =
              p2DidAnswer &&
              (p2IsGuess
                ? Boolean(match.p2GuessText?.trim()) &&
                  Boolean(correctOptionText) &&
                  doesGuessMatchAnswer(match.p2GuessText ?? '', correctOptionText ?? '')
                : match.p2Choice === correctIndex);
            if (p2Correct) {
              nextScore2 = Math.min(999, nextScore2 + 1);
            } else {
              nextScore1 = Math.min(999, nextScore1 + 1);
            }
          }
        }
      }

      tx.update(matchRef, {
        questionPhase: 'revealed',
        questionEndsAt: null,
        questionStartedAt: null,
        score1: nextScore1,
        score2: nextScore2,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${code}/matches/${matchId}`);
  }
}

export async function advanceMatchQuestion(
  code: string,
  matchId: MatchId,
  nextIndex: number,
  durationSec: number,
  questionText = ''
): Promise<void> {
  const path = `rooms/${code}/matches/${matchId}`;
  const totalDuration = questionText
    ? computeTotalQuestionDurationSec(durationSec, questionText)
    : Math.min(MAX_DURATION_SEC, Math.max(MIN_DURATION_SEC, Math.round(durationSec) || 20));
  const now = Date.now();
  const startedAt = questionText ? Timestamp.fromMillis(now) : null;
  const endsAt = questionText ? Timestamp.fromMillis(now + totalDuration * 1000) : null;

  try {
    await updateDoc(doc(db, 'rooms', code, 'matches', matchId), {
      currentQuestionIndex: nextIndex,
      questionPhase: questionText ? 'answering' : 'waiting',
      questionDurationSec: totalDuration,
      questionEndsAt: endsAt,
      questionStartedAt: startedAt,
      p1AnsweredIndex: -1,
      p2AnsweredIndex: -1,
      p1Choice: -1,
      p2Choice: -1,
      p1Mode: 'options',
      p2Mode: 'options',
      p1GuessText: '',
      p2GuessText: '',
      buzzedByUid: null,
      buzzedWordCount: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function drawAndLaunchExtraQuestion(
  code: string,
  matchId: MatchId,
  existingQuestions: MatchQuestionDocument[],
  otherExcludeTexts: string[] = []
): Promise<void> {
  if (existingQuestions.length >= MAX_QUESTIONS_PER_MATCH) {
    throw new RoomServiceError(
      `Limite de ${MAX_QUESTIONS_PER_MATCH} perguntas atingido neste confronto.`
    );
  }

  const excludeTexts = new Set<string>();
  existingQuestions.forEach((q) => excludeTexts.add(normalizeQuestionKey(q.text)));
  otherExcludeTexts.forEach((t) => excludeTexts.add(normalizeQuestionKey(t)));

  const phase = matchId === 'final' ? 'dificil' : 'semifinal';
  const [drawn] = drawQuestionsByPhase(phase, 1, excludeTexts, true);
  if (!drawn) {
    throw new RoomServiceError('Não há mais perguntas disponíveis para o desempate.');
  }

  const nextIndex = existingQuestions.length;
  const qId = `extra_${matchId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const matchRef = doc(db, 'rooms', code, 'matches', matchId);
  const questionRef = doc(
    db,
    'rooms',
    code,
    'matches',
    matchId,
    'questions',
    qId
  );

  const now = Date.now();
  const totalDuration = computeTotalQuestionDurationSec(
    drawn.durationSec,
    drawn.text
  );
  const startedAt = Timestamp.fromMillis(now);
  const endsAt = Timestamp.fromMillis(now + totalDuration * 1000);

  try {
    const batch = writeBatch(db);
    batch.set(questionRef, {
      index: Math.min(29, nextIndex),
      text: drawn.text,
      options: drawn.options,
      correctIndex: drawn.correctIndex,
      durationSec: drawn.durationSec,
      isExtra: true,
      createdAt: serverTimestamp(),
    });
    batch.update(matchRef, {
      currentQuestionIndex: Math.min(29, nextIndex),
      questionCount: existingQuestions.length + 1,
      questionPhase: 'answering',
      questionDurationSec: totalDuration,
      questionStartedAt: startedAt,
      questionEndsAt: endsAt,
      p1AnsweredIndex: -1,
      p2AnsweredIndex: -1,
      p1Choice: -1,
      p2Choice: -1,
      p1Mode: 'options',
      p2Mode: 'options',
      p1GuessText: '',
      p2GuessText: '',
      buzzedByUid: null,
      buzzedWordCount: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `rooms/${code}/matches/${matchId}`
    );
  }
}

export async function adjustMatchScore(
  code: string,
  matchId: MatchId,
  playerNumber: 1 | 2,
  currentScore: number,
  delta: number
): Promise<void> {
  const nextScore = Math.max(0, Math.min(999, currentScore + delta));
  const path = `rooms/${code}/matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'rooms', code, 'matches', matchId), {
      [playerNumber === 1 ? 'score1' : 'score2']: nextScore,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function finishMatchWithWinner(
  code: string,
  matchId: MatchId,
  winnerUid: string
): Promise<void> {
  const roomRef = doc(db, 'rooms', code);
  const matchRef = doc(db, 'rooms', code, 'matches', matchId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(matchRef);
      if (!snap.exists()) return;
      const match = snap.data() as SemifinalMatchDocument;

      if (matchId === 'final' && match.score1 === match.score2) {
        throw new RoomServiceError(
          'A Grande Final está empatada! Cadastre e lance uma pergunta extra para desempatar antes de coroar o campeão.'
        );
      }

      tx.update(matchRef, {
        status: 'finished',
        winnerUid,
        countdownEndsAt: null,
        questionEndsAt: null,
        questionStartedAt: null,
        questionPhase: 'revealed',
        updatedAt: serverTimestamp(),
      });

      if (matchId === 'final') {
        tx.update(roomRef, {
          championUid: winnerUid,
          status: 'finished',
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(roomRef, {
          [matchId === 'semi1' ? 'semiAWinnerUid' : 'semiBWinnerUid']: winnerUid,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof RoomServiceError) throw error;
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `rooms/${code}/matches/${matchId}`
    );
  }
}
