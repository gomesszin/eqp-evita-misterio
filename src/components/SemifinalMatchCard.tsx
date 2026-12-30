import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Clock,
  CheckCircle2,
  Play,
  Eye,
  ChevronRight,
  Trophy,
  FilePlus2,
  Lock,
  Plus,
  Minus,
  Zap,
  Volume2,
  Send,
  SkipForward,
} from 'lucide-react';
import {
  AUTO_ADVANCE_DELAY_MS,
  computeSpeechDurationMs,
  doesGuessMatchAnswer,
  GUESS_MAX_LENGTH,
  splitSpeechWords,
} from '../services/matchService';
import {
  ASSETS,
  type MatchId,
  type MatchQuestionDocument,
  type SemifinalMatchDocument,
} from '../types/tournament';

interface SemifinalMatchCardProps {
  matchId: MatchId;
  match: SemifinalMatchDocument | null;
  player1Name: string;
  player2Name: string;
  player1Uid: string | null;
  player2Uid: string | null;
  questions: MatchQuestionDocument[];
  currentUid: string | null;
  isHost: boolean;
  busy: boolean;
  onOpenQuestions: (matchId: MatchId, extraMode?: boolean) => void;
  onLaunchQuestion: (
    matchId: MatchId,
    durationSec: number,
    questionText: string
  ) => Promise<void>;
  onSkipSpeechReveal: (
    matchId: MatchId,
    answerDurationSec: number
  ) => Promise<void>;
  onRevealQuestion: (
    matchId: MatchId,
    correctIndex: number | null,
    correctOptionText?: string
  ) => Promise<boolean>;
  onNextQuestion: (
    matchId: MatchId,
    nextIndex: number,
    durationSec: number,
    questionText?: string
  ) => Promise<void>;
  onAutoExtraQuestion: (matchId: MatchId) => Promise<void>;
  onSubmitAnswer: (
    matchId: MatchId,
    playerNumber: 1 | 2,
    questionIndex: number,
    choice: number
  ) => Promise<void>;
  onEnterGuessMode: (
    matchId: MatchId,
    playerNumber: 1 | 2,
    questionIndex: number,
    stoppedWordCount: number
  ) => Promise<void>;
  onSubmitGuess: (
    matchId: MatchId,
    playerNumber: 1 | 2,
    questionIndex: number,
    guessText: string
  ) => Promise<void>;
  onAdjustScore: (
    matchId: MatchId,
    playerNumber: 1 | 2,
    currentScore: number,
    delta: number
  ) => Promise<void>;
  onFinishMatch: (matchId: MatchId, winnerUid: string) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

const MATCH_LABELS: Record<MatchId, string> = {
  semi1: 'Semifinal 1',
  semi2: 'Semifinal 2',
  final: 'Grande Final',
};

export function SemifinalMatchCard({
  matchId,
  match,
  player1Name,
  player2Name,
  player1Uid,
  player2Uid,
  questions,
  currentUid,
  isHost,
  busy,
  onOpenQuestions,
  onLaunchQuestion,
  onSkipSpeechReveal,
  onRevealQuestion,
  onNextQuestion,
  onAutoExtraQuestion,
  onSubmitAnswer,
  onEnterGuessMode,
  onSubmitGuess,
  onAdjustScore,
  onFinishMatch,
}: SemifinalMatchCardProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [guessDraft, setGuessDraft] = useState<string>('');
  const [confirmingWinner, setConfirmingWinner] = useState(false);
  const [autoAdvanceSec, setAutoAdvanceSec] = useState<number>(0);
  const [headerImgFailed, setHeaderImgFailed] = useState(false);
  const autoRevealFiredKeyRef = useRef<string | null>(null);
  const autoAdvanceFiredKeyRef = useRef<string | null>(null);
  const guessInputRef = useRef<HTMLInputElement | null>(null);

  const isFinal = matchId === 'final';
  const isSemi2 = matchId === 'semi2';
  const headerPhotoSrc = isFinal
    ? ASSETS.championCelebration
    : isSemi2
      ? ASSETS.heroPlayers
      : ASSETS.goalkeeperSave;
  const endsAtMs =
    match?.questionEndsAt && typeof match.questionEndsAt.toMillis === 'function'
      ? match.questionEndsAt.toMillis()
      : null;
  const startedAtMs =
    match?.questionStartedAt &&
    typeof match.questionStartedAt.toMillis === 'function'
      ? match.questionStartedAt.toMillis()
      : null;

  const label = MATCH_LABELS[matchId];
  const myPlayerNumber: 1 | 2 | null =
    currentUid && currentUid === player1Uid
      ? 1
      : currentUid && currentUid === player2Uid
        ? 2
        : null;

  const isFinished = match?.status === 'finished';
  const currentIndex = match?.currentQuestionIndex ?? 0;
  const activeQuestion = questions[currentIndex] ?? null;
  const phase = match?.questionPhase ?? 'waiting';
  const answerDurationBase = activeQuestion?.durationSec ?? 20;
  const durationTotal = match?.questionDurationSec ?? answerDurationBase;

  const speechWords = useMemo(
    () => (activeQuestion ? splitSpeechWords(activeQuestion.text) : []),
    [activeQuestion]
  );
  const speechDurationMs = useMemo(
    () => (activeQuestion ? computeSpeechDurationMs(activeQuestion.text) : 0),
    [activeQuestion]
  );

  const p1Answered = match ? match.p1AnsweredIndex === currentIndex : false;
  const p2Answered = match ? match.p2AnsweredIndex === currentIndex : false;
  const p1Mode = match?.p1Mode === 'guess' ? 'guess' : 'options';
  const p2Mode = match?.p2Mode === 'guess' ? 'guess' : 'options';
  const p1GuessText = match?.p1GuessText ?? '';
  const p2GuessText = match?.p2GuessText ?? '';
  const bothAnswered = p1Answered && p2Answered;

  const buzzedByUid = match?.buzzedByUid ?? null;
  const buzzedPlayerNumber: 1 | 2 | null =
    buzzedByUid && buzzedByUid === player1Uid
      ? 1
      : buzzedByUid && buzzedByUid === player2Uid
        ? 2
        : null;
  const buzzedPlayerName =
    buzzedPlayerNumber === 1
      ? player1Name
      : buzzedPlayerNumber === 2
        ? player2Name
        : '';
  const buzzedPlayerMode =
    buzzedPlayerNumber === 1
      ? p1Mode
      : buzzedPlayerNumber === 2
        ? p2Mode
        : null;
  const hasBuzzerInRound = Boolean(buzzedByUid);
  const isGuessBuzzerLocked =
    phase === 'answering' && hasBuzzerInRound && buzzedPlayerMode === 'guess';
  const isOptionLocked =
    phase === 'answering' && hasBuzzerInRound && buzzedPlayerMode !== 'guess';
  const isBuzzerLocked = isGuessBuzzerLocked;
  const iBuzzed = isGuessBuzzerLocked && buzzedPlayerNumber === myPlayerNumber;
  const buzzerPlayerAnswered =
    buzzedPlayerNumber === 1
      ? p1Answered
      : buzzedPlayerNumber === 2
        ? p2Answered
        : false;

  const myAnswered =
    myPlayerNumber === 1
      ? p1Answered
      : myPlayerNumber === 2
        ? p2Answered
        : false;
  const myChoice =
    myPlayerNumber === 1
      ? match?.p1Choice ?? -1
      : myPlayerNumber === 2
        ? match?.p2Choice ?? -1
        : -1;
  const myMode =
    myPlayerNumber === 1
      ? p1Mode
      : myPlayerNumber === 2
        ? p2Mode
        : 'options';
  const myGuessText =
    myPlayerNumber === 1
      ? p1GuessText
      : myPlayerNumber === 2
        ? p2GuessText
        : '';

  useEffect(() => {
    setConfirmingWinner(false);
  }, [matchId, match?.status]);

  // Limpa o rascunho de chute ao trocar de pergunta ou fase
  useEffect(() => {
    setGuessDraft('');
  }, [matchId, currentIndex, phase]);

  // Foca automaticamente no campo de texto quando o jogador trava o botão Adivinhar
  useEffect(() => {
    if (phase === 'answering' && (iBuzzed || myMode === 'guess') && !myAnswered) {
      window.setTimeout(() => guessInputRef.current?.focus(), 60);
    }
  }, [phase, iBuzzed, myMode, myAnswered]);

  // Relógio sincronizado (fala progressiva + cronômetro regressivo)
  useEffect(() => {
    if (phase !== 'answering' || (!endsAtMs && !startedAtMs)) {
      return;
    }

    const tick = () => setNowMs(Date.now());
    tick();
    const interval = window.setInterval(tick, 90);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [endsAtMs, startedAtMs, phase]);

  const elapsedSpeechMs =
    phase === 'answering' && startedAtMs !== null
      ? Math.max(0, nowMs - startedAtMs)
      : speechDurationMs;
  const isSpeaking =
    phase === 'answering' &&
    !isBuzzerLocked &&
    Boolean(activeQuestion) &&
    startedAtMs !== null &&
    speechDurationMs > 0 &&
    elapsedSpeechMs < speechDurationMs;

  const liveWordCount = !isSpeaking
    ? speechWords.length
    : Math.max(
        1,
        Math.min(
          speechWords.length,
          Math.floor((elapsedSpeechMs / speechDurationMs) * speechWords.length) + 1
        )
      );
  const frozenWordCount =
    isBuzzerLocked && speechWords.length > 0
      ? Math.max(
          1,
          Math.min(
            speechWords.length,
            match?.buzzedWordCount && match.buzzedWordCount > 0
              ? match.buzzedWordCount
              : liveWordCount
          )
        )
      : liveWordCount;
  const isCutShort = isBuzzerLocked && frozenWordCount < speechWords.length;
  const visibleWordCount = isBuzzerLocked ? frozenWordCount : liveWordCount;
  const revealedSpeechText = speechWords.slice(0, visibleWordCount).join(' ');
  const speechPct =
    speechDurationMs > 0
      ? Math.min(100, Math.max(0, (elapsedSpeechMs / speechDurationMs) * 100))
      : 100;

  const remainingSec =
    phase === 'answering' && endsAtMs !== null
      ? Math.min(durationTotal, Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000)))
      : 0;

  const timerExpired =
    phase === 'answering' &&
    endsAtMs !== null &&
    nowMs >= endsAtMs &&
    remainingSec === 0;

  const correctOptionText =
    activeQuestion && activeQuestion.options[activeQuestion.correctIndex]
      ? activeQuestion.options[activeQuestion.correctIndex]
      : undefined;

  // Automatically reveal correct answer & award 1 point when buzzer player answers, everyone answered, OR timer expired
  useEffect(() => {
    if (!isHost || !match || !activeQuestion) return;
    if (match.status !== 'active' || phase !== 'answering') return;

    const triggerKey = `${matchId}-${currentIndex}-${endsAtMs ?? 'noend'}-${buzzedByUid ?? 'nobuzz'}`;
    const shouldReveal = hasBuzzerInRound
      ? buzzerPlayerAnswered || timerExpired
      : bothAnswered || timerExpired;
    if (shouldReveal && autoRevealFiredKeyRef.current !== triggerKey) {
      autoRevealFiredKeyRef.current = triggerKey;
      void onRevealQuestion(
        matchId,
        activeQuestion.correctIndex,
        correctOptionText
      ).then((ok) => {
        if (!ok && autoRevealFiredKeyRef.current === triggerKey) {
          autoRevealFiredKeyRef.current = null;
        }
      });
    }
  }, [
    isHost,
    match,
    matchId,
    activeQuestion,
    correctOptionText,
    phase,
    currentIndex,
    endsAtMs,
    buzzedByUid,
    hasBuzzerInRound,
    buzzerPlayerAnswered,
    bothAnswered,
    timerExpired,
    onRevealQuestion,
  ]);

  const timerPct =
    phase === 'answering' && durationTotal > 0
      ? Math.min(100, Math.max(0, (remainingSec / durationTotal) * 100))
      : 0;

  const canSelectOption =
    Boolean(match) &&
    match?.status === 'active' &&
    phase === 'answering' &&
    !hasBuzzerInRound &&
    !isSpeaking &&
    !timerExpired &&
    myPlayerNumber !== null &&
    myMode !== 'guess' &&
    !myAnswered &&
    !busy;

  const canClickAdivinhar =
    Boolean(match) &&
    match?.status === 'active' &&
    phase === 'answering' &&
    !hasBuzzerInRound &&
    isSpeaking &&
    !timerExpired &&
    myPlayerNumber !== null &&
    myMode !== 'guess' &&
    !myAnswered &&
    !busy;

  const canSubmitGuess =
    Boolean(match) &&
    match?.status === 'active' &&
    phase === 'answering' &&
    !timerExpired &&
    myPlayerNumber !== null &&
    (iBuzzed || myMode === 'guess') &&
    (!isBuzzerLocked || iBuzzed) &&
    !myAnswered &&
    !busy;

  const handleGuessFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitGuess || myPlayerNumber === null) return;
    if (!guessDraft.trim()) return;
    void onSubmitGuess(matchId, myPlayerNumber, currentIndex, guessDraft);
  };

  const p1IsGuess = p1Answered && p1Mode === 'guess' && Boolean(p1GuessText);
  const p2IsGuess = p2Answered && p2Mode === 'guess' && Boolean(p2GuessText);
  const p1DirectCorrect =
    Boolean(activeQuestion) &&
    p1Answered &&
    (p1IsGuess
      ? doesGuessMatchAnswer(p1GuessText, correctOptionText ?? '')
      : match?.p1Choice === activeQuestion?.correctIndex);
  const p2DirectCorrect =
    Boolean(activeQuestion) &&
    p2Answered &&
    (p2IsGuess
      ? doesGuessMatchAnswer(p2GuessText, correctOptionText ?? '')
      : match?.p2Choice === activeQuestion?.correctIndex);

  // Regra Domingo Legal: quando alguém aperta Adivinhar e erra (ou o tempo acaba), o adversário ganha +1 ponto
  const p1GotOpponentPenaltyPoint =
    hasBuzzerInRound && buzzedPlayerNumber === 2 && !p2DirectCorrect;
  const p2GotOpponentPenaltyPoint =
    hasBuzzerInRound && buzzedPlayerNumber === 1 && !p1DirectCorrect;

  const p1Scored = hasBuzzerInRound
    ? buzzedPlayerNumber === 1
      ? p1DirectCorrect
      : p1GotOpponentPenaltyPoint
    : p1DirectCorrect;
  const p2Scored = hasBuzzerInRound
    ? buzzedPlayerNumber === 2
      ? p2DirectCorrect
      : p2GotOpponentPenaltyPoint
    : p2DirectCorrect;
  const anyoneUsedGuess = p1IsGuess || p2IsGuess;

  const winnerName =
    match?.winnerUid === player1Uid
      ? player1Name
      : match?.winnerUid === player2Uid
        ? player2Name
        : null;

  const score1 = match?.score1 ?? 0;
  const score2 = match?.score2 ?? 0;
  const isTied = score1 === score2;
  const allQuestionsDone =
    questions.length > 0 &&
    phase === 'revealed' &&
    currentIndex + 1 >= questions.length;
  const needsTiebreaker = isFinal && !isFinished && allQuestionsDone && isTied;
  const nextQuestionIsExtra = Boolean(questions[currentIndex + 1]?.isExtra);
  const finalLeaderUid =
    score1 > score2 ? player1Uid : score2 > score1 ? player2Uid : null;
  const finalLeaderName =
    score1 > score2 ? player1Name : score2 > score1 ? player2Name : null;

  const matchStatus = match?.status ?? null;

  // Avanço automático pela máquina após 4s da revelação (próxima pergunta, desempate extra ou encerramento)
  useEffect(() => {
    if (isFinished || matchStatus !== 'active' || phase !== 'revealed') {
      setAutoAdvanceSec(0);
      return;
    }
    if (questions.length === 0) {
      setAutoAdvanceSec(0);
      return;
    }

    const totalSec = Math.ceil(AUTO_ADVANCE_DELAY_MS / 1000);
    const startAt = Date.now();
    setAutoAdvanceSec(totalSec);

    const tickInterval = window.setInterval(() => {
      const left = Math.max(
        0,
        Math.ceil((startAt + AUTO_ADVANCE_DELAY_MS - Date.now()) / 1000)
      );
      setAutoAdvanceSec(left);
    }, 250);

    const advanceKey = `${matchId}-${currentIndex}-${questions.length}-${score1}-${score2}`;
    let fireTimer: number | null = null;

    if (isHost && autoAdvanceFiredKeyRef.current !== advanceKey) {
      fireTimer = window.setTimeout(() => {
        if (autoAdvanceFiredKeyRef.current === advanceKey) return;
        autoAdvanceFiredKeyRef.current = advanceKey;

        if (currentIndex + 1 < questions.length) {
          const nextQ = questions[currentIndex + 1];
          if (nextQ) {
            void onNextQuestion(
              matchId,
              currentIndex + 1,
              nextQ.durationSec,
              nextQ.text
            );
          }
        } else if (score1 !== score2) {
          const wUid = score1 > score2 ? player1Uid : player2Uid;
          if (wUid) {
            void onFinishMatch(matchId, wUid);
          }
        } else {
          void onAutoExtraQuestion(matchId);
        }
      }, AUTO_ADVANCE_DELAY_MS);
    }

    return () => {
      window.clearInterval(tickInterval);
      if (fireTimer !== null) window.clearTimeout(fireTimer);
    };
  }, [
    isHost,
    isFinished,
    matchStatus,
    matchId,
    phase,
    currentIndex,
    questions,
    score1,
    score2,
    player1Uid,
    player2Uid,
    onNextQuestion,
    onFinishMatch,
    onAutoExtraQuestion,
  ]);

  return (
    <article
      className={`flex h-full flex-col overflow-hidden rounded-2xl border bg-[#0F172A] transition-colors ${
        isFinal
          ? 'border-[#F59E0B]/55'
          : isFinished
            ? 'border-[#F59E0B]/45'
            : myPlayerNumber !== null
              ? isSemi2
                ? 'border-[#F43F5E]/60'
                : 'border-[#38BDF8]/60'
              : isSemi2
                ? 'border-[#F43F5E]/30'
                : 'border-[#38BDF8]/25'
      }`}
    >
      {/* Cabeçalho + Placar Independente com Foto Dinâmica */}
      <div
        className={`relative overflow-hidden border-b border-white/10 px-5 py-4 ${
          isFinal ? 'bg-[#1B1914]' : isSemi2 ? 'bg-[#1C1224]' : 'bg-[#131E35]'
        }`}
      >
        {!headerImgFailed && (
          <img
            src={headerPhotoSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setHeaderImgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-28"
          />
        )}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${
            isFinal
              ? 'from-[#1B1914]/82 via-[#070B14]/75 to-[#0F172A]/95'
              : isSemi2
                ? 'from-[#1C1224]/82 via-[#070B14]/75 to-[#0F172A]/95'
                : 'from-[#0F1F3E]/82 via-[#070B14]/75 to-[#0F172A]/95'
          }`}
        />
        <div className="relative z-10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`font-semibold ${
                isFinal
                  ? 'text-[#F59E0B]'
                  : isSemi2
                    ? 'text-[#F43F5E]'
                    : 'text-[#38BDF8]'
              }`}
            >
              {label}
            </span>
            <span aria-hidden="true" className="text-[#64748B]">·</span>
            <span className="text-[#94A3B8]">
              {isFinished
                ? 'Finalizada'
                : phase === 'answering'
                  ? 'Em disputa'
                  : phase === 'revealed'
                    ? 'Resposta revelada'
                    : 'Aguardando rodada'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {activeQuestion?.isExtra && (
              <span className="rounded bg-[#F59E0B]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F59E0B]">
                EXTRA
              </span>
            )}
            <span className="font-mono text-[#CBD5E1] tabular-nums">
              {questions.length > 0
                ? `Pergunta ${Math.min(currentIndex + 1, questions.length)}/${questions.length}`
                : '0 perguntas'}
            </span>
          </div>
        </div>

        {/* Placar */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
              {player1Name}
            </p>
            <div className="mt-1 flex items-center gap-2 text-xs">
              {p1Answered && !isFinished ? (
                <span className="flex items-center gap-1 text-[#38BDF8]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {p1Mode === 'guess' ? 'Adivinhou!' : 'Respondeu'}
                </span>
              ) : !isFinished && isBuzzerLocked && buzzedPlayerNumber === 1 ? (
                <span className="flex items-center gap-1 font-semibold text-[#F59E0B]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  Responde agora!
                </span>
              ) : !isFinished && isBuzzerLocked && buzzedPlayerNumber === 2 ? (
                <span className="flex items-center gap-1 text-[#94A3B8]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Bloqueado
                </span>
              ) : !isFinished && phase === 'answering' ? (
                <span className="text-[#F59E0B]">
                  {isSpeaking ? 'Ouvindo...' : 'Pensando...'}
                </span>
              ) : (
                <span className="text-[#94A3B8]">
                  {myPlayerNumber === 1 ? 'Você' : 'Jogador'}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#070B14] px-4 py-1.5 font-mono text-2xl font-bold tabular-nums text-[#F8FAFC] sm:text-3xl">
              <span>{match?.score1 ?? 0}</span>
              <span className="text-sm text-[#94A3B8]">×</span>
              <span>{match?.score2 ?? 0}</span>
            </div>

            {isHost && !isFinished && match && (
              <div className="flex items-center gap-3 text-[11px] text-[#94A3B8]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busy || match.score1 <= 0}
                    onClick={() => onAdjustScore(matchId, 1, match.score1, -1)}
                    aria-label={`Remover ponto de ${player1Name}`}
                    className="flex h-6 w-6 items-center justify-center rounded border border-white/15 hover:border-white/40 disabled:opacity-30 cursor-pointer"
                  >
                    <Minus className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAdjustScore(matchId, 1, match.score1, 1)}
                    aria-label={`Somar ponto para ${player1Name}`}
                    className="flex h-6 w-6 items-center justify-center rounded border border-white/15 hover:border-[#38BDF8] hover:text-[#38BDF8] disabled:opacity-30 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busy || match.score2 <= 0}
                    onClick={() => onAdjustScore(matchId, 2, match.score2, -1)}
                    aria-label={`Remover ponto de ${player2Name}`}
                    className="flex h-6 w-6 items-center justify-center rounded border border-white/15 hover:border-white/40 disabled:opacity-30 cursor-pointer"
                  >
                    <Minus className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAdjustScore(matchId, 2, match.score2, 1)}
                    aria-label={`Somar ponto para ${player2Name}`}
                    className="flex h-6 w-6 items-center justify-center rounded border border-white/15 hover:border-[#38BDF8] hover:text-[#38BDF8] disabled:opacity-30 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0 text-right">
            <p className="truncate font-display text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
              {player2Name}
            </p>
            <div className="mt-1 flex items-center justify-end gap-2 text-xs">
              {p2Answered && !isFinished ? (
                <span className="flex items-center gap-1 text-[#38BDF8]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {p2Mode === 'guess' ? 'Adivinhou!' : 'Respondeu'}
                </span>
              ) : !isFinished && isBuzzerLocked && buzzedPlayerNumber === 2 ? (
                <span className="flex items-center gap-1 font-semibold text-[#F59E0B]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  Responde agora!
                </span>
              ) : !isFinished && isBuzzerLocked && buzzedPlayerNumber === 1 ? (
                <span className="flex items-center gap-1 text-[#94A3B8]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Bloqueado
                </span>
              ) : !isFinished && phase === 'answering' ? (
                <span className="text-[#F59E0B]">
                  {isSpeaking ? 'Ouvindo...' : 'Pensando...'}
                </span>
              ) : (
                <span className="text-[#94A3B8]">
                  {myPlayerNumber === 2 ? 'Você' : 'Jogador'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Cronômetro Sincronizado */}
        {!isFinished && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#CBD5E1]">
                {isSpeaking ? (
                  <Volume2
                    className="h-3.5 w-3.5 animate-pulse text-[#38BDF8]"
                    aria-hidden="true"
                  />
                ) : (
                  <Clock
                    className={`h-3.5 w-3.5 ${
                      timerExpired || (phase === 'answering' && remainingSec <= 5)
                        ? 'text-[#F59E0B]'
                        : 'text-[#38BDF8]'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {phase === 'answering'
                    ? timerExpired
                      ? 'Tempo esgotado — revelando...'
                      : isBuzzerLocked
                        ? `Vez exclusiva de ${buzzedPlayerName}`
                        : isSpeaking
                          ? 'Lendo pergunta em voz alta...'
                          : 'Cronômetro sincronizado'
                    : 'Cronômetro pronto'}
                </span>
              </span>
              <span className="font-mono font-bold tabular-nums text-[#F59E0B]">
                {phase === 'answering' ? `${remainingSec}s` : `${answerDurationBase}s`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#070B14]">
              <div
                className={`h-full transition-all duration-100 ${
                  isBuzzerLocked
                    ? 'bg-[#F59E0B]'
                    : isSpeaking
                      ? 'bg-[#38BDF8]'
                      : remainingSec <= 5
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#38BDF8]'
                }`}
                style={{
                  width:
                    phase === 'answering'
                      ? isSpeaking
                        ? `${speechPct}%`
                        : `${timerPct}%`
                      : '0%',
                }}
              />
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Pergunta e 5 Alternativas (A, B, C, D, E) */}
      <div className="flex flex-1 flex-col p-5">
        {isFinished ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-[#F59E0B]/35 bg-[#070B14]/70 px-5 py-10 text-center">
            <Trophy className="h-11 w-11 text-[#F59E0B]" aria-hidden="true" />
            <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-[#F59E0B]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              {isFinal ? 'Campeão consagrado' : 'Semifinal encerrada'}
            </p>
            <h3 className="mt-1 font-display text-3xl font-extrabold text-[#F8FAFC]">
              {winnerName ?? 'Vencedor definido'}
            </h3>
            <p className="mt-1 text-sm text-[#94A3B8]">
              {isFinal
                ? 'Campeão do EQUIPE EVITA MISTÉRIO!'
                : 'Classificado para a Grande Final do EQUIPE EVITA MISTÉRIO.'}
            </p>
          </div>
        ) : !activeQuestion ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#070B14]/70 px-5 py-10 text-center">
            <FilePlus2
              className={`h-9 w-9 ${
                isFinal ? 'text-[#F59E0B]' : 'text-[#38BDF8]'
              }`}
              aria-hidden="true"
            />
            <h3 className="mt-3 font-display text-2xl font-bold text-[#F8FAFC]">
              {questions.length > 0 && currentIndex >= questions.length
                ? `Sem pergunta na posição ${currentIndex + 1}`
                : `Nenhuma pergunta para ${label}`}
            </h3>
            <p className="mt-1.5 max-w-sm text-sm text-[#94A3B8]">
              {isHost
                ? questions.length > 0 && currentIndex >= questions.length
                  ? 'Uma pergunta pode ter sido removida. Cadastre outra ou encerre o confronto.'
                  : 'Cadastre suas próprias perguntas com 5 alternativas (A a E) para esta fase.'
                : 'Aguardando o anfitrião atualizar as perguntas desta fase.'}
            </p>
            {isHost && (
              <button
                type="button"
                onClick={() => onOpenQuestions(matchId)}
                className={`mt-4 min-h-[40px] rounded-md px-4 py-2 text-xs font-bold text-[#070B14] transition-colors cursor-pointer ${
                  isFinal
                    ? 'bg-[#F59E0B] hover:bg-[#D97706]'
                    : 'bg-[#38BDF8] hover:bg-[#0EA5E9]'
                }`}
              >
                Cadastrar perguntas
              </button>
            )}
          </div>
        ) : phase === 'waiting' && !isHost ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#070B14]/70 px-5 py-10 text-center">
            <Clock className="h-8 w-8 text-[#F59E0B]" aria-hidden="true" />
            <h3 className="mt-3 font-display text-2xl font-bold text-[#F8FAFC]">
              Aguardando lançamento da pergunta {currentIndex + 1}
            </h3>
            <p className="mt-1.5 text-sm text-[#94A3B8]">
              Assim que o anfitrião lançar, as 5 alternativas (A a E) e o
              cronômetro aparecerão ao vivo.
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col">
            <div className="rounded-xl border border-white/10 bg-[#070B14] p-4">
              {activeQuestion.isExtra && (
                <p className="mb-1.5 text-xs font-bold tracking-wider text-[#F59E0B] uppercase">
                  Pergunta extra de desempate
                </p>
              )}
              {phase === 'waiting' && isHost && (
                <p className="mb-1.5 text-xs font-medium text-[#F59E0B]">
                  Prévia do anfitrião (ainda oculta para os jogadores)
                </p>
              )}
              {phase === 'answering' && isBuzzerLocked && (
                <div className="mb-2 flex items-center gap-2 text-xs font-bold text-[#F59E0B]">
                  <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    PERGUNTA PARADA — {buzzedPlayerName} apertou Adivinhar!
                  </span>
                </div>
              )}
              {phase === 'answering' && !isBuzzerLocked && isSpeaking && (
                <div className="mb-2 flex items-center gap-2 text-xs font-medium text-[#38BDF8]">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#38BDF8]" />
                  <span>Pergunta em leitura...</span>
                </div>
              )}
              <p className="min-h-[3.25rem] text-base font-semibold leading-snug text-[#F8FAFC] sm:text-lg">
                {phase === 'answering' && (isSpeaking || isBuzzerLocked)
                  ? `${revealedSpeechText}${isCutShort ? '...' : ''}`
                  : activeQuestion.text}
                {phase === 'answering' && isSpeaking && !isBuzzerLocked && (
                  <span
                    aria-hidden="true"
                    className="ml-1 inline-block h-[1.05em] w-[3px] translate-y-[2px] animate-pulse rounded-full bg-[#38BDF8]"
                  />
                )}
              </p>
            </div>

            {/* Área de Resposta: Botão Adivinhar exclusivo / Bloqueado / Fala em andamento / 5 Alternativas */}
            {phase === 'answering' && isBuzzerLocked ? (
              iBuzzed ? (
                <div className="mt-4 rounded-xl border border-[#F59E0B]/60 bg-[#1B1914] p-4 sm:p-5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#F59E0B]">
                    <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Sua vez exclusiva — responda sem alternativas</span>
                  </div>

                  {myAnswered ? (
                    <div className="mt-3 rounded-lg border border-[#38BDF8]/40 bg-[#070B14]/80 px-4 py-3">
                      <p className="text-xs text-[#94A3B8]">Sua resposta enviada:</p>
                      <p className="mt-1 text-base font-bold text-[#38BDF8]">
                        &ldquo;{myGuessText}&rdquo;
                      </p>
                      <p className="mt-1.5 text-xs text-[#94A3B8]">
                        Revelando o resultado...
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleGuessFormSubmit} className="mt-3 space-y-3">
                      <div>
                        <label
                          htmlFor={`guess-input-${matchId}`}
                          className="sr-only"
                        >
                          Digite sua resposta sem alternativas
                        </label>
                        <input
                          id={`guess-input-${matchId}`}
                          ref={guessInputRef}
                          type="text"
                          value={guessDraft}
                          onChange={(e) =>
                            setGuessDraft(e.target.value.slice(0, GUESS_MAX_LENGTH))
                          }
                          maxLength={GUESS_MAX_LENGTH}
                          disabled={!canSubmitGuess}
                          placeholder="Digite sua resposta..."
                          autoComplete="off"
                          className="min-h-[48px] w-full rounded-lg border border-[#F59E0B]/50 bg-[#070B14] px-4 py-2.5 text-base font-medium text-[#F8FAFC] placeholder-[#64748B] outline-none focus:border-[#F59E0B] disabled:opacity-50"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#CBD5E1]">
                          Acertou: <strong className="text-[#38BDF8]">+1 pra você</strong> · Errou ou zerou:{' '}
                          <strong className="text-[#F59E0B]">+1 pro adversário</strong> ({remainingSec}s)
                        </span>
                        <button
                          type="submit"
                          disabled={!canSubmitGuess || !guessDraft.trim()}
                          className="flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#F59E0B] px-5 py-2 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D97706] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span>Enviar resposta</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#1B1914]/80 px-5 py-10 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#F59E0B]/40 bg-[#070B14] text-[#F59E0B]">
                    <Lock className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#F59E0B]">
                    {myPlayerNumber !== null
                      ? `Vez de ${buzzedPlayerName}!`
                      : `${buzzedPlayerName} apertou Adivinhar!`}
                  </h3>
                  <p className="max-w-sm text-sm text-[#E2E8F0]">
                    {myPlayerNumber !== null
                      ? `${buzzedPlayerName} parou a pergunta primeiro e tem a vez exclusiva para responder. Aguarde o resultado.`
                      : `A pergunta parou na palavra exibida acima. Somente ${buzzedPlayerName} pode responder nesta rodada.`}
                  </p>
                </div>
              )
            ) : phase === 'answering' && isSpeaking ? (
              <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-white/15 bg-[#070B14]/70 px-5 py-8 text-center">
                {canClickAdivinhar ? (
                  <>
                    <p className="max-w-sm text-sm text-[#CBD5E1]">
                      Aperte{' '}
                      <strong className="text-[#F59E0B]">Adivinhar</strong> para{' '}
                      <strong>parar a pergunta na hora</strong> e responder em{' '}
                      <strong>10s</strong> (sem alternativas). Se acertar: +1
                      para você. Se errar: <strong>+1 para o adversário!</strong>
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (myPlayerNumber !== null) {
                          void onEnterGuessMode(
                            matchId,
                            myPlayerNumber,
                            currentIndex,
                            visibleWordCount
                          );
                        }
                      }}
                      className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl bg-[#F59E0B] px-8 py-3 font-display text-2xl font-extrabold tracking-wide text-[#070B14] uppercase transition-transform hover:scale-[1.02] hover:bg-[#D97706] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                    >
                      <Zap className="h-5 w-5" aria-hidden="true" />
                      <span>Adivinhar</span>
                    </button>
                  </>
                ) : (
                  <p className="max-w-sm text-sm text-[#94A3B8]">
                    A leitura está em andamento. O primeiro jogador que apertar
                    Adivinhar para a pergunta e responde sozinho — senão, as 5
                    alternativas (A a E) aparecem no final.
                  </p>
                )}
              </div>
            ) : (
              /* Cinco Alternativas: A, B, C, D e E */
              <div className="mt-4 flex flex-col gap-2.5">
                {OPTION_LETTERS.map((letter, idx) => {
                  const isSelectedByMe =
                    myAnswered && myMode !== 'guess' && myChoice === idx;
                  const isCorrect =
                    phase === 'revealed' && activeQuestion.correctIndex === idx;
                  const isWrongSelected =
                    phase === 'revealed' &&
                    myPlayerNumber !== null &&
                    myMode !== 'guess' &&
                    myChoice === idx &&
                    idx !== activeQuestion.correctIndex;

                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={!canSelectOption}
                      onClick={() =>
                        myPlayerNumber !== null &&
                        onSubmitAnswer(matchId, myPlayerNumber, currentIndex, idx)
                      }
                      className={`flex min-h-[50px] w-full items-center gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition-colors disabled:cursor-default ${
                        isCorrect
                          ? 'border-[#10B981] bg-[#10B981]/20 text-[#F8FAFC]'
                          : isWrongSelected
                            ? 'border-[#F43F5E] bg-[#F43F5E]/18 text-[#FECDD3]'
                            : isSelectedByMe
                              ? 'border-[#38BDF8] bg-[#38BDF8]/18 text-[#F8FAFC]'
                              : canSelectOption
                                ? 'border-white/15 bg-[#0B1222] text-[#E2E8F0] hover:border-[#38BDF8] hover:bg-[#162845] cursor-pointer'
                                : 'border-white/10 bg-[#0B1222] text-[#94A3B8]'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono text-xs font-bold ${
                          isCorrect
                            ? 'bg-[#10B981] text-[#070B14]'
                            : isWrongSelected
                              ? 'bg-[#F43F5E] text-[#F8FAFC]'
                              : isSelectedByMe
                                ? 'bg-[#38BDF8] text-[#070B14]'
                                : 'bg-white/10 text-[#F59E0B]'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="leading-snug">
                        {activeQuestion.options[idx]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {isOptionLocked && (
              <p className="mt-3 text-center text-xs font-semibold text-[#F59E0B]">
                {buzzedPlayerName} respondeu primeiro! Revelando resultado...
              </p>
            )}

            {phase === 'answering' && !isSpeaking && !hasBuzzerInRound && (
              <p className="mt-3 text-center text-xs text-[#CBD5E1]">
                Quem clicar primeiro vale: acertou <strong className="text-[#38BDF8]">+1</strong> · errou{' '}
                <strong className="text-[#F59E0B]">+1 pro adversário</strong>.
              </p>
            )}

            {myAnswered && myMode !== 'guess' && phase === 'answering' && !isOptionLocked && (
              <p className="mt-3 text-center text-xs font-medium text-[#38BDF8]">
                Resposta registrada (sem possibilidade de alteração). Aguardando
                revelação.
              </p>
            )}

            {phase === 'revealed' && (
              <div className="mt-3 space-y-2 rounded-lg border border-white/10 bg-[#070B14]/70 px-3.5 py-2.5 text-xs text-[#CBD5E1]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {player1Name}:{' '}
                    <strong
                      className={p1Scored ? 'text-[#38BDF8]' : 'text-[#F8FAFC]'}
                    >
                      {hasBuzzerInRound && buzzedPlayerNumber === 2
                        ? p1GotOpponentPenaltyPoint
                          ? p2Answered
                            ? 'Adversário errou · +1 ponto'
                            : 'Adversário sem tempo · +1 ponto'
                          : 'Bloqueado · 0 ponto'
                        : p1Answered
                          ? p1IsGuess
                            ? `Adivinhou: "${p1GuessText}" · ${
                                p1DirectCorrect ? '+1 ponto' : '0 ponto (rival +1)'
                              }`
                            : `${OPTION_LETTERS[match?.p1Choice ?? 0] ?? '—'} · ${
                                p1DirectCorrect ? '+1 ponto' : '0 ponto (rival +1)'
                              }`
                          : hasBuzzerInRound && buzzedPlayerNumber === 1
                            ? 'Tempo esgotado · 0 ponto (rival +1)'
                            : 'Sem resposta · 0 ponto'}
                    </strong>
                  </span>
                  <span>
                    {player2Name}:{' '}
                    <strong
                      className={p2Scored ? 'text-[#38BDF8]' : 'text-[#F8FAFC]'}
                    >
                      {hasBuzzerInRound && buzzedPlayerNumber === 1
                        ? p2GotOpponentPenaltyPoint
                          ? p1Answered
                            ? 'Adversário errou · +1 ponto'
                            : 'Adversário sem tempo · +1 ponto'
                          : 'Bloqueado · 0 ponto'
                        : p2Answered
                          ? p2IsGuess
                            ? `Adivinhou: "${p2GuessText}" · ${
                                p2DirectCorrect ? '+1 ponto' : '0 ponto (rival +1)'
                              }`
                            : `${OPTION_LETTERS[match?.p2Choice ?? 0] ?? '—'} · ${
                                p2DirectCorrect ? '+1 ponto' : '0 ponto (rival +1)'
                              }`
                          : hasBuzzerInRound && buzzedPlayerNumber === 2
                            ? 'Tempo esgotado · 0 ponto (rival +1)'
                            : 'Sem resposta · 0 ponto'}
                    </strong>
                  </span>
                </div>
                {isHost && anyoneUsedGuess && (
                  <p className="text-[11px] text-[#F59E0B]">
                    Se a resposta escrita estiver certa com pequena diferença de
                    grafia, ajuste o placar acima (+1 em quem adivinhou e -1 no
                    adversário).
                  </p>
                )}
                {!isFinished && questions.length > 0 && autoAdvanceSec > 0 && (
                  <p className="border-t border-white/10 pt-2 text-[11px] font-medium text-[#38BDF8]">
                    {currentIndex + 1 < questions.length
                      ? `Próxima pergunta automática em ${autoAdvanceSec}s...`
                      : score1 !== score2
                        ? `Encerrando confronto em ${autoAdvanceSec}s...`
                        : `Empate! Sorteando pergunta extra em ${autoAdvanceSec}s...`}
                  </p>
                )}
              </div>
            )}
            {needsTiebreaker && (
              <div
                role="alert"
                className="mt-4 flex flex-col gap-3 rounded-xl border border-[#F59E0B]/60 bg-[#1B1914] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm text-[#FDE68A]">
                  <p className="font-display text-xl font-bold text-[#F59E0B]">
                    Empate na Grande Final ({score1} × {score2})!
                  </p>
                  <p className="mt-0.5 text-xs text-[#E2E8F0]">
                    É obrigatório realizar uma pergunta extra de desempate para
                    definir o campeão.
                  </p>
                </div>
                {isHost && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onOpenQuestions('final', true)}
                    className="flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#070B14] transition-colors hover:bg-[#D97706] whitespace-nowrap cursor-pointer"
                  >
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    <span>Cadastrar pergunta extra</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Controles do Anfitrião */}
      {isHost && !isFinished && match && (
        <div className="border-t border-white/10 bg-[#0B1222] px-5 py-3.5">
          {confirmingWinner ? (
            <div className="space-y-2.5">
              {isFinal && isTied ? (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs font-semibold text-[#F59E0B]">
                    Placar empatado ({score1} × {score2})! Cadastre e lance uma
                    pergunta extra antes de coroar o campeão.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingWinner(false);
                        onOpenQuestions('final', true);
                      }}
                      className="min-h-[38px] rounded-md bg-[#F59E0B] px-3 py-1.5 text-xs font-bold text-[#070B14] hover:bg-[#D97706] whitespace-nowrap cursor-pointer"
                    >
                      Pergunta extra
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingWinner(false)}
                      className="min-h-[38px] rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[#F59E0B]">
                    Confirmar vencedor da {label}
                    {!isFinal && isTied
                      ? ` (empate em ${score1} × ${score2} — escolha após desempate):`
                      : ':'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy || !player1Uid}
                      onClick={() => {
                        if (player1Uid) void onFinishMatch(matchId, player1Uid);
                        setConfirmingWinner(false);
                      }}
                      className="min-h-[38px] flex-1 rounded-md bg-[#38BDF8] px-3 py-1.5 text-xs font-bold text-[#070B14] hover:bg-[#0EA5E9] whitespace-nowrap cursor-pointer"
                    >
                      {player1Name} ({match.score1})
                    </button>
                    <button
                      type="button"
                      disabled={busy || !player2Uid}
                      onClick={() => {
                        if (player2Uid) void onFinishMatch(matchId, player2Uid);
                        setConfirmingWinner(false);
                      }}
                      className="min-h-[38px] flex-1 rounded-md bg-[#38BDF8] px-3 py-1.5 text-xs font-bold text-[#070B14] hover:bg-[#0EA5E9] whitespace-nowrap cursor-pointer"
                    >
                      {player2Name} ({match.score2})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingWinner(false)}
                      className="min-h-[38px] rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {activeQuestion && phase === 'waiting' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onLaunchQuestion(
                        matchId,
                        activeQuestion.durationSec,
                        activeQuestion.text
                      )
                    }
                    className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#38BDF8] px-3.5 py-1.5 text-xs font-bold text-[#070B14] hover:bg-[#0EA5E9] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lançar pergunta</span>
                  </button>
                )}

                {activeQuestion && phase === 'answering' && isSpeaking && !isBuzzerLocked && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onSkipSpeechReveal(matchId, answerDurationBase)
                    }
                    className="flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/20 px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#38BDF8] hover:text-[#38BDF8] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pular leitura</span>
                  </button>
                )}

                {activeQuestion && phase === 'answering' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onRevealQuestion(
                        matchId,
                        activeQuestion.correctIndex,
                        correctOptionText
                      )
                    }
                    className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#F59E0B] px-3.5 py-1.5 text-xs font-bold text-[#070B14] hover:bg-[#D97706] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Revelar agora</span>
                  </button>
                )}

                {phase === 'revealed' && currentIndex + 1 < questions.length && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onNextQuestion(
                        matchId,
                        currentIndex + 1,
                        questions[currentIndex + 1]?.durationSec ?? 20,
                        questions[currentIndex + 1]?.text ?? ''
                      )
                    }
                    className={`flex min-h-[38px] items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-bold text-[#070B14] disabled:opacity-50 whitespace-nowrap cursor-pointer ${
                      nextQuestionIsExtra
                        ? 'bg-[#F59E0B] hover:bg-[#D97706]'
                        : 'bg-[#38BDF8] hover:bg-[#0EA5E9]'
                    }`}
                  >
                    <span>
                      {nextQuestionIsExtra
                        ? 'Ir para pergunta extra'
                        : 'Próxima pergunta'}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenQuestions(matchId)}
                  className="min-h-[38px] rounded-md border border-white/15 px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#38BDF8] hover:text-[#38BDF8] whitespace-nowrap cursor-pointer"
                >
                  Perguntas ({questions.length})
                </button>
              </div>

              {isFinal && allQuestionsDone && !isTied && finalLeaderUid ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onFinishMatch('final', finalLeaderUid)}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#F59E0B] px-4 py-1.5 text-xs font-bold text-[#070B14] transition-colors hover:bg-[#D97706] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Coroar {finalLeaderName}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || (isFinal && isTied && !allQuestionsDone)}
                  onClick={() =>
                    isFinal && isTied
                      ? onOpenQuestions('final', true)
                      : setConfirmingWinner(true)
                  }
                  className="flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#F59E0B]/40 px-3 py-1.5 text-xs font-semibold text-[#F59E0B] transition-colors hover:bg-[#F59E0B]/10 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isFinal
                      ? isTied && allQuestionsDone
                        ? 'Desempatar'
                        : 'Encerrar e coroar'
                      : 'Encerrar semifinal'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
