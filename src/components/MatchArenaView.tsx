import { useEffect, useState } from 'react';
import {
  Trophy,
  ArrowLeft,
  ArrowRight,
  Lock,
  CheckCircle2,
  Clock,
  FilePlus2,
  AlertCircle,
} from 'lucide-react';
import { SemifinalMatchCard } from './SemifinalMatchCard';
import { FinalCountdownStage } from './FinalCountdownStage';
import { VictoryScreen } from './VictoryScreen';
import { FINAL_COUNTDOWN_SEC } from '../services/roomService';
import {
  ASSETS,
  type LiveRoomState,
  type MatchId,
  type MatchQuestionDocument,
  type ScreenId,
  type SemifinalMatchDocument,
} from '../types/tournament';

interface MatchArenaViewProps {
  mode: 'semifinals' | 'final';
  liveRoom: LiveRoomState | null;
  semi1: SemifinalMatchDocument | null;
  semi2: SemifinalMatchDocument | null;
  finalMatch: SemifinalMatchDocument | null;
  semi1Questions: MatchQuestionDocument[];
  semi2Questions: MatchQuestionDocument[];
  finalQuestions: MatchQuestionDocument[];
  currentUid: string | null;
  actionBusy: boolean;
  busyMatchId: MatchId | null;
  actionError: string | null;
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
  onAdvanceToFinal: () => Promise<void>;
  onSkipFinalCountdown: () => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function MatchArenaView({
  mode,
  liveRoom,
  semi1,
  semi2,
  finalMatch,
  semi1Questions,
  semi2Questions,
  finalQuestions,
  currentUid,
  actionBusy,
  busyMatchId,
  actionError,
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
  onAdvanceToFinal,
  onSkipFinalCountdown,
  onNavigate,
}: MatchArenaViewProps) {
  const isHost = liveRoom?.isHost ?? false;

  const p1Uid = semi1?.player1Uid ?? liveRoom?.orderedSlots[0]?.uid ?? null;
  const p2Uid = semi1?.player2Uid ?? liveRoom?.orderedSlots[1]?.uid ?? null;
  const p3Uid = semi2?.player1Uid ?? liveRoom?.orderedSlots[2]?.uid ?? null;
  const p4Uid = semi2?.player2Uid ?? liveRoom?.orderedSlots[3]?.uid ?? null;

  const finalP1Uid =
    finalMatch?.player1Uid ??
    liveRoom?.room.semiAWinnerUid ??
    semi1?.winnerUid ??
    null;
  const finalP2Uid =
    finalMatch?.player2Uid ??
    liveRoom?.room.semiBWinnerUid ??
    semi2?.winnerUid ??
    null;

  const myMatchDefault: 'semi1' | 'semi2' =
    currentUid && (currentUid === p3Uid || currentUid === p4Uid)
      ? 'semi2'
      : 'semi1';

  const [mobileFocus, setMobileFocus] = useState<'semi1' | 'semi2'>(myMatchDefault);
  const [strikerFailed, setStrikerFailed] = useState(false);
  const [countdownRemaining, setCountdownRemaining] = useState<number>(0);

  useEffect(() => {
    setMobileFocus(myMatchDefault);
  }, [myMatchDefault]);

  const finalCountdownEndsAtMs =
    finalMatch?.countdownEndsAt &&
    typeof finalMatch.countdownEndsAt.toMillis === 'function'
      ? finalMatch.countdownEndsAt.toMillis()
      : null;

  useEffect(() => {
    if (!finalCountdownEndsAtMs || finalMatch?.status === 'finished') {
      setCountdownRemaining(0);
      return;
    }

    const tick = () => {
      const raw = Math.ceil((finalCountdownEndsAtMs - Date.now()) / 1000);
      const diff = Math.min(FINAL_COUNTDOWN_SEC, Math.max(0, raw));
      setCountdownRemaining(diff);
    };

    tick();
    const timer = window.setInterval(tick, 200);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [finalCountdownEndsAtMs, finalMatch?.status]);

  const getNameByUid = (uid: string | null | undefined, fallback: string) => {
    if (!uid || !liveRoom) return fallback;
    return liveRoom.playersByUid[uid]?.nickname || fallback;
  };

  const semi1Finished = semi1?.status === 'finished';
  const semi2Finished = semi2?.status === 'finished';
  const bothFinished = semi1Finished && semi2Finished;
  const championUid =
    finalMatch?.winnerUid ?? liveRoom?.room.championUid ?? null;
  const finalFinished =
    Boolean(championUid) &&
    (finalMatch?.status === 'finished' || liveRoom?.room.status === 'finished');
  const countdownActive =
    !finalFinished &&
    finalCountdownEndsAtMs !== null &&
    finalCountdownEndsAtMs > Date.now();

  // Ao zerar a contagem de 10s da Grande Final, a máquina lança automaticamente a pergunta 1
  useEffect(() => {
    if (!isHost || mode !== 'final' || finalFinished || !finalMatch) return;
    if (finalMatch.status !== 'active' || finalMatch.questionPhase !== 'waiting') return;
    if (countdownActive || finalQuestions.length === 0) return;
    if (finalMatch.currentQuestionIndex !== 0) return;

    const q0 = finalQuestions[0];
    if (!q0) return;
    const timer = window.setTimeout(() => {
      void onLaunchQuestion('final', q0.durationSec, q0.text);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    isHost,
    mode,
    finalFinished,
    finalMatch,
    countdownActive,
    finalQuestions,
    onLaunchQuestion,
  ]);

  const runnerUpUid =
    championUid && championUid === finalP1Uid
      ? finalP2Uid
      : championUid && championUid === finalP2Uid
        ? finalP1Uid
        : null;
  const championScore =
    championUid === finalP1Uid
      ? finalMatch?.score1 ?? 0
      : finalMatch?.score2 ?? 0;
  const runnerUpScore =
    championUid === finalP1Uid
      ? finalMatch?.score2 ?? 0
      : finalMatch?.score1 ?? 0;
  const questionsPlayed = finalMatch
    ? Math.min(finalQuestions.length, finalMatch.currentQuestionIndex + 1)
    : finalQuestions.length;
  const hadTiebreaker = finalQuestions.some((q) => Boolean(q.isExtra));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p
            className={`text-sm font-semibold ${
              mode === 'final' ? 'text-[#F59E0B]' : 'text-[#38BDF8]'
            }`}
          >
            {mode === 'final'
              ? finalFinished
                ? 'Campeonato encerrado'
                : 'Etapa decisiva · 5 alternativas (A a E)'
              : 'Confrontos simultâneos · 5 alternativas (A a E)'}
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl">
            {mode === 'final'
              ? finalFinished
                ? 'Fim de Campeonato!'
                : 'Arena da Grande Final'
              : 'Semifinais Simultâneas'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#94A3B8] sm:text-base">
            {mode === 'final'
              ? finalFinished
                ? 'Confira o campeão, o vice-campeão e a pontuação oficial da Grande Final.'
                : bothFinished ||
                    liveRoom?.room.status === 'final' ||
                    liveRoom?.room.status === 'finished'
                  ? 'Cada resposta correta vale 1 ponto. Em caso de empate ao final, uma pergunta extra decide o campeão.'
                  : 'A Grande Final só é liberada após o término das duas semifinais.'
              : 'Cada confronto possui suas próprias perguntas, placar independente e cronômetro sincronizado.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isHost && (
            <button
              type="button"
              onClick={() =>
                onOpenQuestions(mode === 'final' ? 'final' : mobileFocus)
              }
              className={`flex min-h-[40px] items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'final'
                  ? 'border-[#F59E0B]/50 text-[#F59E0B] hover:bg-[#F59E0B]/10'
                  : 'border-[#38BDF8]/50 text-[#38BDF8] hover:bg-[#38BDF8]/10'
              }`}
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>Gerenciar perguntas</span>
            </button>
          )}

          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0F172A] p-1">
            <button
              type="button"
              onClick={() => onNavigate('semifinals')}
              className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'semifinals'
                  ? 'bg-[#38BDF8] text-[#070B14]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Semifinais
            </button>
            <button
              type="button"
              onClick={() => onNavigate('final')}
              className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'final'
                  ? 'bg-[#F59E0B] text-[#070B14]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Grande Final
            </button>
          </div>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-lg border border-[#F43F5E]/45 bg-[#F43F5E]/10 px-4 py-3 text-sm text-[#FECDD3]"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#F43F5E]"
            aria-hidden="true"
          />
          <span>{actionError}</span>
        </div>
      )}

      {mode === 'semifinals' ? (
        <section className="mt-8">
          <div className="mb-5 flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileFocus('semi1')}
              className={`min-h-[42px] flex-1 rounded-md border px-3 text-sm font-semibold transition-colors cursor-pointer ${
                mobileFocus === 'semi1'
                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#7DD3FC]'
                  : 'border-white/15 bg-[#0F172A] text-[#94A3B8]'
              }`}
            >
              Semifinal 1 ({semi1?.score1 ?? 0} × {semi1?.score2 ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setMobileFocus('semi2')}
              className={`min-h-[42px] flex-1 rounded-md border px-3 text-sm font-semibold transition-colors cursor-pointer ${
                mobileFocus === 'semi2'
                  ? 'border-[#F43F5E] bg-[#F43F5E]/15 text-[#FDA4AF]'
                  : 'border-white/15 bg-[#0F172A] text-[#94A3B8]'
              }`}
            >
              Semifinal 2 ({semi2?.score1 ?? 0} × {semi2?.score2 ?? 0})
            </button>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
            <div className={mobileFocus === 'semi1' ? 'block' : 'hidden lg:block'}>
              <SemifinalMatchCard
                matchId="semi1"
                match={semi1}
                player1Uid={p1Uid}
                player2Uid={p2Uid}
                player1Name={getNameByUid(p1Uid, 'Jogador 1')}
                player2Name={getNameByUid(p2Uid, 'Jogador 2')}
                questions={semi1Questions}
                currentUid={currentUid}
                isHost={isHost}
                busy={busyMatchId === 'semi1'}
                onOpenQuestions={onOpenQuestions}
                onLaunchQuestion={onLaunchQuestion}
                onSkipSpeechReveal={onSkipSpeechReveal}
                onRevealQuestion={onRevealQuestion}
                onNextQuestion={onNextQuestion}
                onAutoExtraQuestion={onAutoExtraQuestion}
                onSubmitAnswer={onSubmitAnswer}
                onEnterGuessMode={onEnterGuessMode}
                onSubmitGuess={onSubmitGuess}
                onAdjustScore={onAdjustScore}
                onFinishMatch={onFinishMatch}
              />
            </div>

            <div className={mobileFocus === 'semi2' ? 'block' : 'hidden lg:block'}>
              <SemifinalMatchCard
                matchId="semi2"
                match={semi2}
                player1Uid={p3Uid}
                player2Uid={p4Uid}
                player1Name={getNameByUid(p3Uid, 'Jogador 3')}
                player2Name={getNameByUid(p4Uid, 'Jogador 4')}
                questions={semi2Questions}
                currentUid={currentUid}
                isHost={isHost}
                busy={busyMatchId === 'semi2'}
                onOpenQuestions={onOpenQuestions}
                onLaunchQuestion={onLaunchQuestion}
                onSkipSpeechReveal={onSkipSpeechReveal}
                onRevealQuestion={onRevealQuestion}
                onNextQuestion={onNextQuestion}
                onAutoExtraQuestion={onAutoExtraQuestion}
                onSubmitAnswer={onSubmitAnswer}
                onEnterGuessMode={onEnterGuessMode}
                onSubmitGuess={onSubmitGuess}
                onAdjustScore={onAdjustScore}
                onFinishMatch={onFinishMatch}
              />
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-4 rounded-xl border border-white/15 bg-[#0F172A] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <div className="flex items-center gap-2">
                {semi1Finished ? (
                  <CheckCircle2
                    className="h-4 w-4 text-[#10B981]"
                    aria-hidden="true"
                  />
                ) : (
                  <Clock
                    className="h-4 w-4 text-[#38BDF8]"
                    aria-hidden="true"
                  />
                )}
                <span className="text-[#CBD5E1]">
                  Semifinal 1:{' '}
                  <strong className="text-[#F8FAFC]">
                    {semi1Finished
                      ? getNameByUid(semi1?.winnerUid, 'Encerrada')
                      : 'Em andamento'}
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-2">
                {semi2Finished ? (
                  <CheckCircle2
                    className="h-4 w-4 text-[#10B981]"
                    aria-hidden="true"
                  />
                ) : (
                  <Clock
                    className="h-4 w-4 text-[#F43F5E]"
                    aria-hidden="true"
                  />
                )}
                <span className="text-[#CBD5E1]">
                  Semifinal 2:{' '}
                  <strong className="text-[#F8FAFC]">
                    {semi2Finished
                      ? getNameByUid(semi2?.winnerUid, 'Encerrada')
                      : 'Em andamento'}
                  </strong>
                </span>
              </div>
            </div>

            {liveRoom?.room.status === 'final' ||
            liveRoom?.room.status === 'finished' ? (
              <button
                type="button"
                onClick={() => onNavigate('final')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D97706] whitespace-nowrap cursor-pointer"
              >
                <span>Abrir Grande Final</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : isHost ? (
              <button
                type="button"
                disabled={!bothFinished || actionBusy}
                onClick={onAdvanceToFinal}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D97706] disabled:bg-[#1E293B] disabled:text-[#64748B] disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
              >
                {!bothFinished ? (
                  <>
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span>Aguardando as 2 semifinais</span>
                  </>
                ) : (
                  <>
                    <span>Iniciar Grande Final</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Lock className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                <span>
                  {bothFinished
                    ? 'Aguardando anfitrião iniciar a final'
                    : 'Final bloqueada até o fim das duas semifinais'}
                </span>
              </div>
            )}
          </div>
        </section>
      ) : !bothFinished &&
        liveRoom?.room.status !== 'final' &&
        liveRoom?.room.status !== 'finished' ? (
        <section className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-[#F59E0B]/35 bg-[#0F172A] px-6 py-16 text-center">
          <Lock className="h-12 w-12 text-[#F59E0B]" aria-hidden="true" />
          <h2 className="mt-4 font-display text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
            Grande Final bloqueada
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#94A3B8] sm:text-base">
            A Grande Final só pode começar quando a <strong>Semifinal 1</strong>{' '}
            e a <strong>Semifinal 2</strong> tiverem sido oficialmente
            encerradas com seus respectivos vencedores.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('semifinals')}
            className="mt-6 flex min-h-[44px] items-center gap-2 rounded-md bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#0EA5E9] cursor-pointer"
          >
            <span>Voltar às semifinais</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      ) : finalFinished ? (
        <VictoryScreen
          championName={getNameByUid(championUid, 'Campeão')}
          runnerUpName={getNameByUid(runnerUpUid, 'Vice-campeão')}
          championScore={championScore}
          runnerUpScore={runnerUpScore}
          isCurrentUserChampion={Boolean(currentUid && currentUid === championUid)}
          isCurrentUserRunnerUp={Boolean(currentUid && currentUid === runnerUpUid)}
          questionsPlayed={questionsPlayed}
          hadTiebreaker={hadTiebreaker}
          semi1={semi1}
          semi2={semi2}
          getPlayerName={getNameByUid}
          onNavigate={onNavigate}
        />
      ) : countdownActive ? (
        <FinalCountdownStage
          player1Name={getNameByUid(finalP1Uid, 'Vencedor Semifinal 1')}
          player2Name={getNameByUid(finalP2Uid, 'Vencedor Semifinal 2')}
          remainingSec={countdownRemaining}
          totalSec={FINAL_COUNTDOWN_SEC}
          questionCount={finalQuestions.length}
          isHost={isHost}
          busy={actionBusy}
          onSkipCountdown={() => void onSkipFinalCountdown()}
        />
      ) : (
        <section className="mt-8 space-y-5">
          {/* Faixa com os nomes dos dois finalistas */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#1B1914] px-5 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F59E0B]">
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Decisão do campeonato · Sem disputa de 3º lugar</span>
            </div>
            <div className="flex items-center gap-2 font-display text-xl font-bold text-[#F8FAFC] sm:text-2xl">
              <span className="truncate">
                {getNameByUid(finalP1Uid, 'Vencedor Semifinal 1')}
              </span>
              <span className="text-sm text-[#F59E0B]">×</span>
              <span className="truncate">
                {getNameByUid(finalP2Uid, 'Vencedor Semifinal 2')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <SemifinalMatchCard
                matchId="final"
                match={finalMatch}
                player1Uid={finalP1Uid}
                player2Uid={finalP2Uid}
                player1Name={getNameByUid(finalP1Uid, 'Vencedor Semifinal 1')}
                player2Name={getNameByUid(finalP2Uid, 'Vencedor Semifinal 2')}
                questions={finalQuestions}
                currentUid={currentUid}
                isHost={isHost}
                busy={busyMatchId === 'final'}
                onOpenQuestions={onOpenQuestions}
                onLaunchQuestion={onLaunchQuestion}
                onSkipSpeechReveal={onSkipSpeechReveal}
                onRevealQuestion={onRevealQuestion}
                onNextQuestion={onNextQuestion}
                onAutoExtraQuestion={onAutoExtraQuestion}
                onSubmitAnswer={onSubmitAnswer}
                onEnterGuessMode={onEnterGuessMode}
                onSubmitGuess={onSubmitGuess}
                onAdjustScore={onAdjustScore}
                onFinishMatch={onFinishMatch}
              />
            </div>

            <div className="lg:col-span-4">
              <div className="relative h-full min-h-[320px] overflow-hidden rounded-2xl border border-[#F59E0B]/40 bg-[#0F172A]">
                {!strikerFailed ? (
                  <img
                    src={ASSETS.strikerVolley}
                    alt="Atacante de futebol finalizando de voleio sob os refletores da Grande Final"
                    referrerPolicy="no-referrer"
                    onError={() => setStrikerFailed(true)}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                    <Trophy className="h-14 w-14 text-[#F59E0B]" aria-hidden="true" />
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#070B14] via-[#070B14]/70 to-transparent"
                />
                <div className="absolute right-0 bottom-0 left-0 p-6">
                  <p className="text-xs font-semibold text-[#F59E0B]">
                    Troféu do campeonato
                  </p>
                  <h2 className="mt-1 font-display text-3xl font-bold text-[#F8FAFC]">
                    Campeão EQUIPE EVITA MISTÉRIO
                  </h2>
                  <p className="mt-1 text-sm text-[#CBD5E1]">
                    {liveRoom?.room.championUid
                      ? getNameByUid(liveRoom.room.championUid, 'A definir')
                      : 'Em caso de empate, desempate automático'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {!(mode === 'final' && finalFinished) && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
          <button
            type="button"
            onClick={() => onNavigate('bracket')}
            className="flex min-h-[42px] items-center gap-2 rounded-md border border-white/20 px-4 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:border-white/50 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar ao chaveamento</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('lobby')}
            className="min-h-[42px] rounded-md border border-white/20 px-4 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:border-white/50 whitespace-nowrap cursor-pointer"
          >
            Ver sala de espera
          </button>
        </div>
      )}
    </div>
  );
}
