import { USER_QUESTION_BANK } from '../data/questionBank';

export const AUTO_QUESTIONS_PER_MATCH = 15;
export const AUTO_ADVANCE_DELAY_MS = 4000;
export const MIN_DURATION_SEC = 5;
export const MAX_DURATION_SEC = 120;

const WORDS_REVEAL_BASE_MS = 340;
const SPEECH_MIN_MS = 3000;
const SPEECH_MAX_MS = 10000;

export interface DrawnQuestionInput {
  text: string;
  options: [string, string, string, string, string];
  correctIndex: number;
  durationSec: number;
  isExtra?: boolean;
}

export function splitSpeechWords(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

export function computeSpeechDurationMs(text: string): number {
  const words = splitSpeechWords(text);
  if (words.length === 0) return SPEECH_MIN_MS;
  return Math.min(
    SPEECH_MAX_MS,
    Math.max(SPEECH_MIN_MS, words.length * WORDS_REVEAL_BASE_MS + 400)
  );
}

export function computeSpeechDurationSec(text: string): number {
  return Math.ceil(computeSpeechDurationMs(text) / 1000);
}

export function computeTotalQuestionDurationSec(
  answerDurationSec: number,
  questionText: string
): number {
  const clampedAnswerDuration = Math.min(
    MAX_DURATION_SEC,
    Math.max(MIN_DURATION_SEC, Math.round(answerDurationSec) || 20)
  );
  const speechSec = questionText ? computeSpeechDurationSec(questionText) : 0;
  return Math.min(MAX_DURATION_SEC, clampedAnswerDuration + speechSec);
}

export function normalizeQuestionKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function drawQuestionsByPhase(
  phase: 'semifinal' | 'dificil',
  count: number,
  excludeTexts: Set<string> = new Set(),
  markExtra = false
): DrawnQuestionInput[] {
  if (count <= 0) return [];

  const primaryPool = USER_QUESTION_BANK.filter((item) => {
    const matchesPhase =
      phase === 'dificil'
        ? item.difficulty === 'dificil'
        : item.difficulty === 'facil' || item.difficulty === 'media';
    return matchesPhase && !excludeTexts.has(normalizeQuestionKey(item.text));
  });

  let candidates = [...primaryPool];
  // Fallback seguro caso todas as perguntas do nível já tenham sido usadas em desempates extremos
  if (candidates.length < count) {
    const extraPool = USER_QUESTION_BANK.filter(
      (item) =>
        !excludeTexts.has(normalizeQuestionKey(item.text)) &&
        !candidates.some((c) => c.id === item.id)
    );
    candidates = [...candidates, ...extraPool];
  }

  shuffleInPlace(candidates);

  const selected = candidates.slice(0, count);
  selected.forEach((item) => excludeTexts.add(normalizeQuestionKey(item.text)));

  return selected.map((item) => ({
    text: item.text,
    options: [...item.options] as [string, string, string, string, string],
    correctIndex: item.correctIndex,
    durationSec: item.durationSec,
    isExtra: markExtra,
  }));
}
