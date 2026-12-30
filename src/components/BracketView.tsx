import { useState } from 'react';
import { Trophy, ArrowRight, Lock, AlertCircle } from 'lucide-react';
import {
  ASSETS,
  type LiveRoomState,
  type ScreenId,
  type SemifinalMatchDocument,
} from '../types/tournament';

interface BracketViewProps {
  liveRoom: LiveRoomState | null;
  semi1: SemifinalMatchDocument | null;
  semi2: SemifinalMatchDocument | null;
  finalMatch: SemifinalMatchDocument | null;
  actionBusy: boolean;
  actionError: string | null;
  onAdvanceToFinal: () => Promise<void>;
  onDeclareChampion: (uid: string) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function BracketView({
  liveRoom,
  semi1,
  semi2,
  finalMatch,
  actionBusy,
  actionError,
  onAdvanceToFinal,
  onDeclareChampion,
  onNavigate,
}: BracketViewProps) {
  const [celebrationFailed, setCelebrationFailed] = useState(false);

  const isHost = liveRoom?.isHost ?? false;
  const room = liveRoom?.room ?? null;

  const getPlayerName = (uid: string | null | undefined, fallback: string) => {
    if (!uid || !liveRoom) return fallback;
    return liveRoom.playersByUid[uid]?.nickname || fallback;
  };

  const p1Uid = semi1?.player1Uid ?? liveRoom?.orderedSlots[0]?.uid ?? null;
  const p2Uid = semi1?.player2Uid ?? liveRoom?.orderedSlots[1]?.uid ?? null;
  const p3Uid = semi2?.player1Uid ?? liveRoom?.orderedSlots[2]?.uid ?? null;
  const p4Uid = semi2?.player2Uid ?? liveRoom?.orderedSlots[3]?.uid ?? null;

  const semi1Finished = semi1?.status === 'finished';
  const semi2Finished = semi2?.status === 'finished';
  const bothFinished = semi1Finished && semi2Finished;

  const semi1Winner = semi1?.winnerUid ?? room?.semiAWinnerUid ?? null;
  const semi2Winner = semi2?.winnerUid ?? room?.semiBWinnerUid ?? null;
  const champion = room?.championUid ?? null;

  const finalIsTied =
    finalMatch !== null && finalMatch.score1 === finalMatch.score2;
  const canAdvanceFinal =
    isHost && room?.status === 'semifinals' && bothFinished && !actionBusy;
  const canDeclareChampion =
    isHost && room?.status === 'final' && !finalIsTied && !actionBusy;

  const renderMatchRow = (
    slotNumber: number,
    uid: string | null,
    fallback: string,
    score: number,
    winnerUid: string | null,
    side: 'semi1' | 'semi2'
  ) => {
    const isWinner = uid !== null && winnerUid === uid;
    const isSemi2 = side === 'semi2';
    return (
      <div
        className={`flex min-h-[54px] items-center justify-between gap-3 px-4 py-3 ${
          isWinner
            ? isSemi2
              ? 'bg-[#F43F5E]/15 text-[#F8FAFC]'
              : 'bg-[#38BDF8]/15 text-[#F8FAFC]'
            : 'text-[#CBD5E1]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="font-mono text-xs font-bold text-[#94A3B8] tabular-nums shrink-0">
            {slotNumber}
          </span>
          <span className="truncate text-sm font-semibold sm:text-base">
            {getPlayerName(uid, fallback)}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-base font-bold tabular-nums text-[#F8FAFC]">
            {score}
          </span>
          {isWinner && (
            <span
              className={`text-xs font-bold ${
                isSemi2 ? 'text-[#FDA4AF]' : 'text-[#7DD3FC]'
              }`}
            >
              Finalista
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[#F59E0B]">
            Chaveamento ao vivo
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl">
            Caminho até a taça
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
            {room?.status === 'waiting'
              ? 'Aguardando o anfitrião iniciar simultaneamente as duas semifinais.'
              : room?.status === 'finished'
                ? 'Campeonato encerrado! Confira o campeão do EQUIPE EVITA MISTÉRIO.'
                : bothFinished
                  ? 'As duas semifinais terminaram! Os vencedores avançaram para a Grande Final.'
                  : 'A Grande Final permanece bloqueada até o encerramento das duas semifinais.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {room?.status === 'final' || room?.status === 'finished' ? (
            <button
              type="button"
              onClick={() => onNavigate('final')}
              className="flex min-h-[42px] items-center gap-2 rounded-md bg-[#F59E0B] px-4 py-2 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D97706] whitespace-nowrap cursor-pointer"
            >
              <span>
                {room.status === 'finished'
                  ? 'Ver tela de vitória'
                  : 'Abrir Grande Final'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('semifinals')}
              className="flex min-h-[42px] items-center gap-2 rounded-md bg-[#38BDF8] px-4 py-2 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#0EA5E9] whitespace-nowrap cursor-pointer"
            >
              <span>Abrir semifinais</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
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

      {/* Árvore do Chaveamento */}
      <section className="mt-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-0">
        <div className="space-y-8 lg:col-span-5">
          {/* Semifinal 1 */}
          <div className="overflow-hidden rounded-xl border border-[#38BDF8]/30 bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#121F3B] px-4 py-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#38BDF8]">
                  Semifinal 1
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  {semi1Finished ? 'Finalizada' : 'Jogador 1 × Jogador 2'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('semifinals')}
                className="text-xs font-semibold text-[#38BDF8] hover:underline whitespace-nowrap cursor-pointer"
              >
                Abrir jogo
              </button>
            </div>
            <div className="divide-y divide-white/10">
              {renderMatchRow(1, p1Uid, 'Jogador 1', semi1?.score1 ?? 0, semi1Winner, 'semi1')}
              {renderMatchRow(2, p2Uid, 'Jogador 2', semi1?.score2 ?? 0, semi1Winner, 'semi1')}
            </div>
          </div>

          {/* Semifinal 2 */}
          <div className="overflow-hidden rounded-xl border border-[#F43F5E]/30 bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#231426] px-4 py-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F43F5E]">
                  Semifinal 2
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  {semi2Finished ? 'Finalizada' : 'Jogador 3 × Jogador 4'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('semifinals')}
                className="text-xs font-semibold text-[#F43F5E] hover:underline whitespace-nowrap cursor-pointer"
              >
                Abrir jogo
              </button>
            </div>
            <div className="divide-y divide-white/10">
              {renderMatchRow(3, p3Uid, 'Jogador 3', semi2?.score1 ?? 0, semi2Winner, 'semi2')}
              {renderMatchRow(4, p4Uid, 'Jogador 4', semi2?.score2 ?? 0, semi2Winner, 'semi2')}
            </div>
          </div>
        </div>

        {/* Conectores Geométricos */}
        <div
          aria-hidden="true"
          className="hidden h-full items-center lg:col-span-2 lg:flex"
        >
          <svg
            viewBox="0 0 120 300"
            className="h-[280px] w-full"
            fill="none"
            preserveAspectRatio="none"
          >
            <path
              d="M 0 65 H 58 V 150 H 120"
              stroke={semi1Finished ? '#38BDF8' : 'rgba(255,255,255,0.2)'}
              strokeWidth="2"
            />
            <path
              d="M 0 235 H 58 V 150 H 120"
              stroke={semi2Finished ? '#F43F5E' : 'rgba(255,255,255,0.2)'}
              strokeWidth="2"
            />
            <circle
              cx="58"
              cy="150"
              r="4.5"
              fill={bothFinished ? '#F59E0B' : 'rgba(255,255,255,0.35)'}
            />
          </svg>
        </div>

        {/* Grande Final */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-[#F59E0B]/45 bg-[#0F172A]">
            <div className="relative h-44 w-full overflow-hidden border-b border-white/10 bg-[#070B14]">
              {!celebrationFailed ? (
                <img
                  src={ASSETS.championCelebration}
                  alt="Jogador erguendo os braços em comemoração na Grande Final"
                  referrerPolicy="no-referrer"
                  onError={() => setCelebrationFailed(true)}
                  className="h-full w-full object-cover object-center opacity-85"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Trophy className="h-12 w-12 text-[#F59E0B]" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/45 to-transparent"
              />
              <div className="absolute right-0 bottom-0 left-0 flex items-end justify-between px-5 pb-4">
                <div>
                  <p className="flex items-center gap-1 text-xs font-semibold text-[#F59E0B]">
                    {!bothFinished && room?.status !== 'finished' && (
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {room?.status === 'finished'
                        ? 'Resultado final'
                        : bothFinished
                          ? 'Liberada para disputa'
                          : 'Aguardando as 2 semifinais'}
                    </span>
                  </p>
                  <h2 className="font-display text-3xl font-extrabold text-[#F8FAFC]">
                    Grande Final
                  </h2>
                </div>
              </div>
            </div>

            <div className="divide-y divide-white/10">
              {[
                {
                  uid: semi1Winner,
                  label: 'Vencedor Semifinal 1',
                  score: finalMatch?.score1 ?? 0,
                },
                {
                  uid: semi2Winner,
                  label: 'Vencedor Semifinal 2',
                  score: finalMatch?.score2 ?? 0,
                },
              ].map((item) => {
                const isChamp = champion !== null && champion === item.uid;
                const interactive = canDeclareChampion && Boolean(item.uid);
                return (
                  <button
                    key={item.label}
                    type="button"
                    disabled={!interactive}
                    onClick={() => item.uid && onDeclareChampion(item.uid)}
                    className={`flex min-h-[60px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors disabled:cursor-default ${
                      isChamp
                        ? 'bg-[#F59E0B]/15 text-[#F8FAFC]'
                        : interactive
                          ? 'hover:bg-white/5 cursor-pointer'
                          : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-[#94A3B8]">{item.label}</p>
                      <p className="truncate font-display text-2xl font-bold text-[#F8FAFC]">
                        {getPlayerName(item.uid, 'A definir')}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {finalMatch && (
                        <span className="font-mono text-base font-bold tabular-nums text-[#F8FAFC]">
                          {item.score}
                        </span>
                      )}
                      {isChamp ? (
                        <span className="flex items-center gap-1.5 text-xs font-bold text-[#F59E0B]">
                          <Trophy className="h-4 w-4" aria-hidden="true" />
                          Campeão
                        </span>
                      ) : interactive ? (
                        <span className="font-mono text-xs text-[#F59E0B]">
                          Coroar
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {isHost && room?.status === 'final' && finalIsTied && (
            <p className="mt-3 text-center text-xs font-medium text-[#F59E0B]">
              Final empatada — resolva com pergunta extra na Arena da Grande Final.
            </p>
          )}

          {isHost && room?.status === 'semifinals' && (
            <button
              type="button"
              disabled={!canAdvanceFinal}
              onClick={onAdvanceToFinal}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#F59E0B] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D97706] disabled:bg-[#1E293B] disabled:text-[#64748B] disabled:cursor-not-allowed cursor-pointer"
            >
              {!bothFinished ? (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>Aguardando término das 2 semifinais</span>
                </>
              ) : (
                <>
                  <span>Iniciar Grande Final</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </div>
      </section>

      <section className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
        <button
          type="button"
          onClick={() => onNavigate('lobby')}
          className="min-h-[42px] rounded-md border border-white/20 px-4 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:border-white/50 whitespace-nowrap cursor-pointer"
        >
          Voltar à sala de espera
        </button>

        <button
          type="button"
          onClick={() => onNavigate('semifinals')}
          className="min-h-[42px] rounded-md border border-[#38BDF8]/50 px-4 py-2 text-sm font-semibold text-[#38BDF8] transition-colors hover:bg-[#38BDF8]/10 whitespace-nowrap cursor-pointer"
        >
          Ir para Semifinais simultâneas
        </button>
      </section>
    </div>
  );
}
