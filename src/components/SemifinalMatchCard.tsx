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
  computeSpeechDurationMs,
  doesGuessMatchAnswer,
  GUESS_MAX_LENGTH,
  splitSpeechWords,
} from '../services/matchService';
import type {
  MatchId,
  MatchQuestionDocument,
  SemifinalMatchDocument,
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
    durationSec: number
  ) => Promise<void>;
  onSubmitAnswer: (
    matchId: MatchId,
    playerNumber: 1 | 2,
    questionIndex: number,
    choice: number
  ) => Promise<void>;
  onEnterGuessMode: (
    matchId: MatchId,
    playerNumber: 1 | 2,
    questionIndex: number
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
  onSubmitAnswer,
  onEnterGuessMode,
  onSubmitGuess,
  onAdjustScore,
  onFinishMatch,
}: SemifinalMatchCardProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [guessDraft, setGuessDraft] = useState<string>('');
  const [confirmingWinner, setConfirmingWinner] = useState(false);
  const autoRevealFiredKeyRef = useRef<string | null>(null);
  const guessInputRef = useRef<HTMLInputElement | null>(null);

  const isFinal = matchId === 'final';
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

  // Foca automaticamente no campo de texto quando o jogador trava o modo Chutar
  useEffect(() => {
    if (phase === 'answering' && myMode === 'guess' && !myAnswered) {
      window.setTimeout(() => guessInputRef.current?.focus(), 60);
    }
  }, [phase, myMode, myAnswered]);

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
    Boolean(activeQuestion) &&
    startedAtMs !== null &&
    speechDurationMs > 0 &&
    elapsedSpeechMs < speechDurationMs;

  const visibleWordCount = !isSpeaking
    ? speechWords.length
    : Math.max(
        1,
        Math.min(
          speechWords.length,
          Math.floor((elapsedSpeechMs / speechDurationMs) * speechWords.length) + 1
        )
      );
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

  // Automatically reveal correct answer & award 1 point when everyone answered OR timer expired
  useEffect(() => {
    if (!isHost || !match || !activeQuestion) return;
    if (match.status !== 'active' || phase !== 'answering') return;

    const triggerKey = `${matchId}-${currentIndex}-${endsAtMs ?? 'noend'}`;
    if (
      (bothAnswered || timerExpired) &&
      autoRevealFiredKeyRef.current !== triggerKey
    ) {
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
    !isSpeaking &&
    !timerExpired &&
    myPlayerNumber !== null &&
    myMode !== 'guess' &&
    !myAnswered &&
    !busy;

  const canClickChutar =
    Boolean(match) &&
    match?.status === 'active' &&
    phase === 'answering' &&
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
    myMode === 'guess' &&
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
  const p1Scored =
    Boolean(activeQuestion) &&
    p1Answered &&
    (p1IsGuess
      ? doesGuessMatchAnswer(p1GuessText, correctOptionText ?? '')
      : match?.p1Choice === activeQuestion?.correctIndex);
  const p2Scored =
    Boolean(activeQuestion) &&
    p2Answered &&
    (p2IsGuess
      ? doesGuessMatchAnswer(p2GuessText, correctOptionText ?? '')
      : match?.p2Choice === activeQuestion?.correctIndex);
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

  return (
    <article
      className={`flex h-full flex-col overflow-hidden rounded-2xl border bg-[#111814] transition-colors ${
        isFinal
          ? 'border-[#FACC15]/50'
          : isFinished
            ? 'border-[#FACC15]/45'
            : myPlayerNumber !== null
              ? 'border-[#22C55E]/50'
              : 'border-white/15'
      }`}
    >
      {/* Cabeçalho + Placar Independente */}
      <div
        className={`border-b border-white/10 px-5 py-4 ${
          isFinal ? 'bg-[#191910]' : 'bg-[#151F19]'
        }`}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`font-semibold ${
                isFinal ? 'text-[#FACC15]' : 'text-[#22C55E]'
              }`}
            >
              {label}
            </span>
            <span aria-hidden="true" className="text-[#5C6961]">·</span>
            <span className="text-[#9AA8A0]">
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
              <span className="rounded bg-[#FACC15]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FACC15]">
                EXTRA
              </span>
            )}
            <span className="font-mono text-[#C3CDC7] tabular-nums">
              {questions.length > 0
                ? `Pergunta ${Math.min(currentIndex + 1, questions.length)}/${questions.length}`
                : '0 perguntas'}
            </span>
          </div>
        </div>

        {/* Placar */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-2xl font-bold text-[#F4F6F4] sm:text-3xl">
              {player1Name}
            </p>
            <div className="mt-1 flex items-center gap-2 text-xs">
              {p1Answered && !isFinished ? (
                <span className="flex items-center gap-1 text-[#22C55E]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {p1Mode === 'guess' ? 'Chutou!' : 'Respondeu'}
                </span>
              ) : !isFinished && phase === 'answering' && p1Mode === 'guess' ? (
                <span className="flex items-center gap-1 font-semibold text-[#FACC15]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  Chutando...
                </span>
              ) : !isFinished && phase === 'answering' ? (
                <span className="text-[#FACC15]">
                  {isSpeaking ? 'Ouvindo...' : 'Pensando...'}
                </span>
              ) : (
                <span className="text-[#9AA8A0]">
                  {myPlayerNumber === 1 ? 'Você' : 'Jogador'}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#090D0B] px-4 py-1.5 font-mono text-2xl font-bold tabular-nums text-[#F4F6F4] sm:text-3xl">
              <span>{match?.score1 ?? 0}</span>
              <span className="text-sm text-[#9AA8A0]">×</span>
              <span>{match?.score2 ?? 0}</span>
            </div>

            {isHost && !isFinished && match && (
              <div className="flex items-center gap-3 text-[11px] text-[#9AA8A0]">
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
                    className="flex h-6 w-6 items-center justify-center rounded border border-white/15 hover:border-[#22C55E] hover:text-[#22C55E] disabled:opacity-30 cursor-pointer"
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
                    className="flex h-6 w-6 items-center justify-center rounded border border-white/15 hover:border-[#22C55E] hover:text-[#22C55E] disabled:opacity-30 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0 text-right">
            <p className="truncate font-display text-2xl font-bold text-[#F4F6F4] sm:text-3xl">
              {player2Name}
            </p>
            <div className="mt-1 flex items-center justify-end gap-2 text-xs">
              {p2Answered && !isFinished ? (
                <span className="flex items-center gap-1 text-[#22C55E]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {p2Mode === 'guess' ? 'Chutou!' : 'Respondeu'}
                </span>
              ) : !isFinished && phase === 'answering' && p2Mode === 'guess' ? (
                <span className="flex items-center gap-1 font-semibold text-[#FACC15]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  Chutando...
                </span>
              ) : !isFinished && phase === 'answering' ? (
                <span className="text-[#FACC15]">
                  {isSpeaking ? 'Ouvindo...' : 'Pensando...'}
                </span>
              ) : (
                <span className="text-[#9AA8A0]">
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
              <span className="flex items-center gap-1.5 text-[#C3CDC7]">
                {isSpeaking ? (
                  <Volume2
                    className="h-3.5 w-3.5 animate-pulse text-[#22C55E]"
                    aria-hidden="true"
                  />
                ) : (
                  <Clock
                    className={`h-3.5 w-3.5 ${
                      timerExpired || (phase === 'answering' && remainingSec <= 5)
                        ? 'text-[#FACC15]'
                        : 'text-[#22C55E]'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {phase === 'answering'
                    ? timerExpired
                      ? 'Tempo esgotado — revelando...'
                      : isSpeaking
                        ? 'Lendo pergunta em voz alta...'
                        : 'Cronômetro sincronizado'
                    : 'Cronômetro pronto'}
                </span>
              </span>
              <span className="font-mono font-bold tabular-nums text-[#FACC15]">
                {phase === 'answering' ? `${remainingSec}s` : `${answerDurationBase}s`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#090D0B]">
              <div
                className={`h-full transition-all duration-100 ${
                  isSpeaking
                    ? 'bg-[#22C55E]'
                    : remainingSec <= 5
                      ? 'bg-[#FACC15]'
                      : 'bg-[#22C55E]'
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

      {/* Pergunta e 5 Alternativas (A, B, C, D, E) */}
      <div className="flex flex-1 flex-col p-5">
        {isFinished ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-[#FACC15]/35 bg-[#090D0B]/70 px-5 py-10 text-center">
            <Trophy className="h-11 w-11 text-[#FACC15]" aria-hidden="true" />
            <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-[#FACC15]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              {isFinal ? 'Campeão consagrado' : 'Semifinal encerrada'}
            </p>
            <h3 className="mt-1 font-display text-3xl font-extrabold text-[#F4F6F4]">
              {winnerName ?? 'Vencedor definido'}
            </h3>
            <p className="mt-1 text-sm text-[#9AA8A0]">
              {isFinal
                ? 'Campeão do EQUIPE EVITA MISTÉRIO!'
                : 'Classificado para a Grande Final do EQUIPE EVITA MISTÉRIO.'}
            </p>
          </div>
        ) : !activeQuestion ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#090D0B]/70 px-5 py-10 text-center">
            <FilePlus2
              className={`h-9 w-9 ${
                isFinal ? 'text-[#FACC15]' : 'text-[#22C55E]'
              }`}
              aria-hidden="true"
            />
            <h3 className="mt-3 font-display text-2xl font-bold text-[#F4F6F4]">
              {questions.length > 0 && currentIndex >= questions.length
                ? `Sem pergunta na posição ${currentIndex + 1}`
                : `Nenhuma pergunta para ${label}`}
            </h3>
            <p className="mt-1.5 max-w-sm text-sm text-[#9AA8A0]">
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
                className={`mt-4 min-h-[40px] rounded-md px-4 py-2 text-xs font-bold text-[#090D0B] transition-colors cursor-pointer ${
                  isFinal
                    ? 'bg-[#FACC15] hover:bg-[#EAB308]'
                    : 'bg-[#22C55E] hover:bg-[#16A34A]'
                }`}
              >
                Cadastrar perguntas
              </button>
            )}
          </div>
        ) : phase === 'waiting' && !isHost ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#090D0B]/70 px-5 py-10 text-center">
            <Clock className="h-8 w-8 text-[#FACC15]" aria-hidden="true" />
            <h3 className="mt-3 font-display text-2xl font-bold text-[#F4F6F4]">
              Aguardando lançamento da pergunta {currentIndex + 1}
            </h3>
            <p className="mt-1.5 text-sm text-[#9AA8A0]">
              Assim que o anfitrião lançar, as 5 alternativas (A a E) e o
              cronômetro aparecerão ao vivo.
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col">
            <div className="rounded-xl border border-white/10 bg-[#090D0B] p-4">
              {activeQuestion.isExtra && (
                <p className="mb-1.5 text-xs font-bold tracking-wider text-[#FACC15] uppercase">
                  Pergunta extra de desempate
                </p>
              )}
              {phase === 'waiting' && isHost && (
                <p className="mb-1.5 text-xs font-medium text-[#FACC15]">
                  Prévia do anfitrião (ainda oculta para os jogadores)
                </p>
              )}
              {phase === 'answering' && isSpeaking && (
                <div className="mb-2 flex items-center gap-2 text-xs font-medium text-[#22C55E]">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#22C55E]" />
                  <span>Pergunta em leitura...</span>
                </div>
              )}
              <p className="min-h-[3.25rem] text-base font-semibold leading-snug text-[#F4F6F4] sm:text-lg">
                {phase === 'answering' && isSpeaking
                  ? revealedSpeechText
                  : activeQuestion.text}
                {phase === 'answering' && isSpeaking && (
                  <span
                    aria-hidden="true"
                    className="ml-1 inline-block h-[1.05em] w-[3px] translate-y-[2px] animate-pulse rounded-full bg-[#22C55E]"
                  />
                )}
              </p>
            </div>

            {/* Área de Resposta: Chute livre (sem alternativas) / Fala em andamento + Chutar / 5 Alternativas */}
            {phase === 'answering' && myPlayerNumber !== null && myMode === 'guess' ? (
              <div className="mt-4 rounded-xl border border-[#FACC15]/50 bg-[#191910] p-4 sm:p-5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#FACC15]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Modo chute travado — sem alternativas</span>
                </div>

                {myAnswered ? (
                  <div className="mt-3 rounded-lg border border-[#22C55E]/40 bg-[#090D0B]/80 px-4 py-3">
                    <p className="text-xs text-[#9AA8A0]">Seu chute enviado:</p>
                    <p className="mt-1 text-base font-bold text-[#22C55E]">
                      &ldquo;{myGuessText}&rdquo;
                    </p>
                    <p className="mt-1.5 text-xs text-[#9AA8A0]">
                      Aguardando a revelação da resposta correta.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleGuessFormSubmit} className="mt-3 space-y-3">
                    <div>
                      <label
                        htmlFor={`guess-input-${matchId}`}
                        className="sr-only"
                      >
                        Digite seu chute sem alternativas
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
                        className="min-h-[48px] w-full rounded-lg border border-[#FACC15]/40 bg-[#090D0B] px-4 py-2.5 text-base font-medium text-[#F4F6F4] placeholder-[#6E7D74] outline-none focus:border-[#FACC15] disabled:opacity-50"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#C3CDC7]">
                        Escreva o nome/resposta · {guessDraft.length}/{GUESS_MAX_LENGTH}
                      </span>
                      <button
                        type="submit"
                        disabled={!canSubmitGuess || !guessDraft.trim()}
                        className="flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#FACC15] px-5 py-2 text-sm font-bold text-[#090D0B] transition-colors hover:bg-[#EAB308] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                        <span>Enviar chute</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : phase === 'answering' && isSpeaking ? (
              <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-white/15 bg-[#090D0B]/70 px-5 py-8 text-center">
                {canClickChutar ? (
                  <>
                    <p className="max-w-sm text-sm text-[#C3CDC7]">
                      Sabe a resposta antes de acabar a leitura? Clique em{' '}
                      <strong className="text-[#FACC15]">Chutar</strong> para
                      responder escrevendo, <strong>sem alternativas</strong>.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (myPlayerNumber !== null) {
                          void onEnterGuessMode(
                            matchId,
                            myPlayerNumber,
                            currentIndex
                          );
                        }
                      }}
                      className="flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-[#FACC15] px-8 py-3 font-display text-2xl font-extrabold tracking-wide text-[#090D0B] uppercase transition-transform hover:scale-[1.02] hover:bg-[#EAB308] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                    >
                      <Zap className="h-5 w-5" aria-hidden="true" />
                      <span>Chutar</span>
                    </button>
                  </>
                ) : (
                  <p className="max-w-sm text-sm text-[#9AA8A0]">
                    A leitura está em andamento. As 5 alternativas (A a E) vão
                    aparecer automaticamente ao final da pergunta.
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
                          ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#F4F6F4]'
                          : isWrongSelected
                            ? 'border-[#FACC15] bg-[#FACC15]/15 text-[#FEF08A]'
                            : isSelectedByMe
                              ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#F4F6F4]'
                              : canSelectOption
                                ? 'border-white/15 bg-[#0D1310] text-[#E5ECE8] hover:border-[#22C55E] hover:bg-[#16231B] cursor-pointer'
                                : 'border-white/10 bg-[#0D1310] text-[#9AA8A0]'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono text-xs font-bold ${
                          isCorrect || isSelectedByMe
                            ? 'bg-[#22C55E] text-[#090D0B]'
                            : 'bg-white/10 text-[#FACC15]'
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

            {myAnswered && myMode !== 'guess' && phase === 'answering' && (
              <p className="mt-3 text-center text-xs font-medium text-[#22C55E]">
                Resposta registrada (sem possibilidade de alteração). Aguardando
                revelação.
              </p>
            )}

            {phase === 'revealed' && (
              <div className="mt-3 space-y-2 rounded-lg border border-white/10 bg-[#090D0B]/70 px-3.5 py-2.5 text-xs text-[#C3CDC7]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {player1Name}:{' '}
                    <strong
                      className={p1Scored ? 'text-[#22C55E]' : 'text-[#F4F6F4]'}
                    >
                      {p1Answered
                        ? p1IsGuess
                          ? `Chute: "${p1GuessText}" · ${
                              p1Scored ? '+1 ponto' : '0 ponto'
                            }`
                          : `${OPTION_LETTERS[match?.p1Choice ?? 0] ?? '—'} · ${
                              p1Scored ? '+1 ponto' : '0 ponto'
                            }`
                        : 'Sem resposta · 0 ponto'}
                    </strong>
                  </span>
                  <span>
                    {player2Name}:{' '}
                    <strong
                      className={p2Scored ? 'text-[#22C55E]' : 'text-[#F4F6F4]'}
                    >
                      {p2Answered
                        ? p2IsGuess
                          ? `Chute: "${p2GuessText}" · ${
                              p2Scored ? '+1 ponto' : '0 ponto'
                            }`
                          : `${OPTION_LETTERS[match?.p2Choice ?? 0] ?? '—'} · ${
                              p2Scored ? '+1 ponto' : '0 ponto'
                            }`
                        : 'Sem resposta · 0 ponto'}
                    </strong>
                  </span>
                </div>
                {isHost && anyoneUsedGuess && (
                  <p className="text-[11px] text-[#FACC15]">
                    Se um chute escrito estiver certo com pequena diferença de
                    grafia, ajuste o placar acima (+1 / -1).
                  </p>
                )}
              </div>
            )}
            {needsTiebreaker && (
              <div
                role="alert"
                className="mt-4 flex flex-col gap-3 rounded-xl border border-[#FACC15]/60 bg-[#191910] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm text-[#FEF08A]">
                  <p className="font-display text-xl font-bold text-[#FACC15]">
                    Empate na Grande Final ({score1} × {score2})!
                  </p>
                  <p className="mt-0.5 text-xs text-[#E5ECE8]">
                    É obrigatório realizar uma pergunta extra de desempate para
                    definir o campeão.
                  </p>
                </div>
                {isHost && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onOpenQuestions('final', true)}
                    className="flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#090D0B] transition-colors hover:bg-[#EAB308] whitespace-nowrap cursor-pointer"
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
        <div className="border-t border-white/10 bg-[#0D1310] px-5 py-3.5">
          {confirmingWinner ? (
            <div className="space-y-2.5">
              {isFinal && isTied ? (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs font-semibold text-[#FACC15]">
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
                      className="min-h-[38px] rounded-md bg-[#FACC15] px-3 py-1.5 text-xs font-bold text-[#090D0B] hover:bg-[#EAB308] whitespace-nowrap cursor-pointer"
                    >
                      Pergunta extra
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingWinner(false)}
                      className="min-h-[38px] rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#9AA8A0] hover:text-[#F4F6F4] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[#FACC15]">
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
                      className="min-h-[38px] flex-1 rounded-md bg-[#22C55E] px-3 py-1.5 text-xs font-bold text-[#090D0B] hover:bg-[#16A34A] whitespace-nowrap cursor-pointer"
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
                      className="min-h-[38px] flex-1 rounded-md bg-[#22C55E] px-3 py-1.5 text-xs font-bold text-[#090D0B] hover:bg-[#16A34A] whitespace-nowrap cursor-pointer"
                    >
                      {player2Name} ({match.score2})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingWinner(false)}
                      className="min-h-[38px] rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#9AA8A0] hover:text-[#F4F6F4] cursor-pointer"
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
                    className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#22C55E] px-3.5 py-1.5 text-xs font-bold text-[#090D0B] hover:bg-[#16A34A] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lançar pergunta</span>
                  </button>
                )}

                {activeQuestion && phase === 'answering' && isSpeaking && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onSkipSpeechReveal(matchId, answerDurationBase)
                    }
                    className="flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/20 px-3 py-1.5 text-xs font-semibold text-[#F4F6F4] hover:border-[#22C55E] hover:text-[#22C55E] disabled:opacity-50 whitespace-nowrap cursor-pointer"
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
                    className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#FACC15] px-3.5 py-1.5 text-xs font-bold text-[#090D0B] hover:bg-[#EAB308] disabled:opacity-50 whitespace-nowrap cursor-pointer"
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
                        questions[currentIndex + 1]?.durationSec ?? 20
                      )
                    }
                    className={`flex min-h-[38px] items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-bold text-[#090D0B] disabled:opacity-50 whitespace-nowrap cursor-pointer ${
                      nextQuestionIsExtra
                        ? 'bg-[#FACC15] hover:bg-[#EAB308]'
                        : 'bg-[#22C55E] hover:bg-[#16A34A]'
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
                  className="min-h-[38px] rounded-md border border-white/15 px-3 py-1.5 text-xs font-medium text-[#C3CDC7] transition-colors hover:border-[#22C55E] hover:text-[#22C55E] whitespace-nowrap cursor-pointer"
                >
                  Perguntas ({questions.length})
                </button>
              </div>

              {isFinal && allQuestionsDone && !isTied && finalLeaderUid ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onFinishMatch('final', finalLeaderUid)}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#FACC15] px-4 py-1.5 text-xs font-bold text-[#090D0B] transition-colors hover:bg-[#EAB308] disabled:opacity-50 whitespace-nowrap cursor-pointer"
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
                  className="flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#FACC15]/40 px-3 py-1.5 text-xs font-semibold text-[#FACC15] transition-colors hover:bg-[#FACC15]/10 disabled:opacity-50 whitespace-nowrap cursor-pointer"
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
