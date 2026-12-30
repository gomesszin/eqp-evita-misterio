import { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Shuffle,
  ArrowRight,
  LogOut,
  Shield,
  Clock,
  CheckCircle2,
  Share2,
  Wifi,
  WifiOff,
  Loader2,
  AlertCircle,
  Lock,
} from 'lucide-react';
import {
  ASSETS,
  type LiveRoomState,
  type PlayerSlot,
  type ScreenId,
} from '../types/tournament';
import {
  formatRoomCodeDisplay,
  getInitials,
  MAX_PLAYERS,
} from '../data/tournamentState';

interface LobbyViewProps {
  liveRoom: LiveRoomState | null;
  semi1QuestionCount: number;
  semi2QuestionCount: number;
  finalQuestionCount: number;
  actionBusy: boolean;
  actionError: string | null;
  onToggleReady: (nextReady: boolean) => Promise<void>;
  onShufflePlayers: () => Promise<void>;
  onStartChampionship: () => Promise<void>;
  onOpenQuestions: (matchId: 'semi1' | 'semi2' | 'final') => void;
  onLeaveOrCloseRoom: () => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function LobbyView({
  liveRoom,
  semi1QuestionCount,
  semi2QuestionCount,
  finalQuestionCount,
  actionBusy,
  actionError,
  onToggleReady,
  onShufflePlayers,
  onStartChampionship,
  onOpenQuestions,
  onLeaveOrCloseRoom,
  onNavigate,
}: LobbyViewProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [pitchImgFailed, setPitchImgFailed] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  if (!liveRoom) {
    return (
      <section className="mx-auto flex min-h-[calc(100svh-12rem)] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <p className="text-sm font-semibold text-[#F59E0B]">Sala de espera</p>
        <h1 className="mt-2 font-display text-4xl font-bold text-[#F8FAFC] sm:text-5xl">
          Você não está em nenhuma sala
        </h1>
        <p className="mt-3 max-w-md text-base text-[#94A3B8]">
          Volte à tela inicial para criar uma nova sala privada ou entrar em uma
          sala existente usando o código de 6 caracteres.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="min-h-[44px] rounded-md bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#0EA5E9] whitespace-nowrap cursor-pointer"
          >
            Ir para tela inicial
          </button>
        </div>
      </section>
    );
  }

  const { room, orderedSlots, isHost } = liveRoom;
  const displayCode = formatRoomCodeDisplay(room.code);
  const filledCount = orderedSlots.filter((p) => p.uid !== null).length;
  const readyCount = orderedSlots.filter(
    (p) => p.uid !== null && p.ready
  ).length;
  const canStart = isHost && filledCount === MAX_PLAYERS && room.status === 'waiting';
  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?sala=${room.code}`
      : `/?sala=${room.code}`;

  const copyText = async (text: string, type: 'code' | 'invite') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    if (type === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } else {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    }
  };

  const isPlayerOnline = (player: PlayerSlot) => {
    if (!player.connected) return false;
    if (!player.lastSeenMs) return true;
    return nowMs - player.lastSeenMs < 70_000;
  };

  const renderSlot = (player: PlayerSlot, side: 'semi1' | 'semi2') => {
    const isSemi2 = side === 'semi2';
    const accentHover = isSemi2
      ? 'hover:border-[#F43F5E] hover:text-[#F43F5E]'
      : 'hover:border-[#38BDF8] hover:text-[#38BDF8]';

    if (!player.uid || !player.nickname) {
      return (
        <div
          key={player.slotIndex}
          className="flex min-h-[126px] flex-col justify-between rounded-xl border border-dashed border-white/20 bg-[#0B1222] p-5"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Vaga {player.slotIndex + 1} de 4</span>
            <span className="font-mono tabular-nums">
              Camisa {player.jerseyNumber}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-[#94A3B8]">
              Aguardando jogador entrar com o código{' '}
              <strong className="font-mono text-[#F59E0B]">{displayCode}</strong>
            </span>
            <button
              type="button"
              onClick={() => copyText(inviteUrl, 'invite')}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] transition-colors whitespace-nowrap cursor-pointer ${accentHover}`}
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Convidar</span>
            </button>
          </div>
        </div>
      );
    }

    const online = isPlayerOnline(player);

    return (
      <div
        key={player.uid}
        className={`flex min-h-[126px] flex-col justify-between rounded-xl border p-5 transition-colors ${
          player.ready
            ? isSemi2
              ? 'border-[#F43F5E]/45 bg-[#1B1324]'
              : 'border-[#38BDF8]/45 bg-[#101C33]'
            : 'border-white/15 bg-[#0F172A]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold tracking-wide ${
                player.role === 'host'
                  ? 'bg-[#F59E0B] text-[#070B14]'
                  : isSemi2
                    ? 'bg-[#F43F5E]/20 text-[#FDA4AF]'
                    : 'bg-[#38BDF8]/20 text-[#7DD3FC]'
              }`}
            >
              {getInitials(player.nickname)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate font-display text-2xl font-bold leading-tight text-[#F8FAFC]">
                  {player.nickname}
                </p>
                {player.role === 'host' && (
                  <Shield
                    className="h-4 w-4 shrink-0 text-[#F59E0B]"
                    aria-label="Anfitrião"
                  />
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                <span>
                  {player.role === 'host' ? 'Anfitrião' : 'Jogador'}
                  {player.isCurrentUser ? ' (Você)' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Camisa {player.jerseyNumber}
                </span>
              </div>
            </div>
          </div>

          <div
            className={`flex shrink-0 items-center gap-1.5 text-xs font-medium ${
              online ? 'text-[#10B981]' : 'text-[#94A3B8]'
            }`}
          >
            {online ? (
              <>
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Conectado</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ausente</span>
              </>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            {player.ready ? (
              <>
                <CheckCircle2
                  className="h-4 w-4 text-[#10B981]"
                  aria-hidden="true"
                />
                <span className="text-[#34D399]">Pronto para jogar</span>
              </>
            ) : (
              <>
                <Clock
                  className="h-4 w-4 text-[#F59E0B]"
                  aria-hidden="true"
                />
                <span className="text-[#F59E0B]">Aguardando confirmação</span>
              </>
            )}
          </div>

          {player.isCurrentUser && room.status === 'waiting' && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onToggleReady(!player.ready)}
              className="min-h-[36px] rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-white/40 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {player.ready ? 'Voltar a aguardar' : 'Confirmar pronto'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Cabeçalho da Sala com Jogadores Frente a Frente */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0F172A] p-6 sm:p-8">
        {!pitchImgFailed && (
          <img
            src={ASSETS.pitchDuel}
            alt="Dois jogadores frente a frente no círculo central do gramado à noite"
            referrerPolicy="no-referrer"
            onError={() => setPitchImgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-40"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070B14]/92 via-[#070B14]/75 to-[#070B14]/65"
        />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#38BDF8]">
              Sala privada · Limite estrito de 4 jogadores
            </p>
            <h1 className="mt-1 font-display text-4xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl">
              Sala de Espera
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#CBD5E1] tabular-nums">
              <span>
                {filledCount} de {MAX_PLAYERS} conectados
              </span>
              <span aria-hidden="true" className="text-[#F59E0B]">·</span>
              <span>{readyCount} prontos</span>
              <span aria-hidden="true" className="text-[#F59E0B]">·</span>
              <span className="flex items-center gap-1">
                <Lock className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                {filledCount >= MAX_PLAYERS ? 'Sala lotada (4/4)' : 'Aguardando vagas'}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-start gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#070B14]/90 p-4 backdrop-blur-sm sm:flex-row sm:items-center sm:gap-5">
            <div>
              <p className="text-xs font-medium text-[#94A3B8]">
                Código de acesso à sala
              </p>
              <p className="mt-0.5 font-mono text-2xl font-bold tracking-[0.2em] text-[#F59E0B] tabular-nums sm:text-3xl">
                {displayCode}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => copyText(displayCode, 'code')}
                className="flex min-h-[42px] items-center gap-2 rounded-md bg-[#F59E0B] px-4 py-2 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D97706] whitespace-nowrap cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copiar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  copyText(
                    `Venha jogar EQUIPE EVITA MISTÉRIO! Código da sala: ${displayCode}\n${inviteUrl}`,
                    'invite'
                  )
                }
                aria-label="Copiar link de convite"
                className="flex min-h-[42px] items-center gap-2 rounded-md border border-white/20 px-3.5 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:border-white/50 whitespace-nowrap cursor-pointer"
              >
                {copiedInvite ? (
                  <Check className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                ) : (
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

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

      {/* Os 4 Participantes Reais */}
      <section className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-[#38BDF8]/30 pb-3">
            <h2 className="font-display text-2xl font-bold text-[#38BDF8]">
              Semifinal 1
            </h2>
            <span className="text-xs font-medium text-[#94A3B8]">
              Jogador 1 × Jogador 2
            </span>
          </div>
          <div className="space-y-4">
            {renderSlot(orderedSlots[0], 'semi1')}
            <div className="flex items-center justify-center">
              <span className="font-display text-lg font-bold tracking-widest text-[#38BDF8]">
                VS
              </span>
            </div>
            {renderSlot(orderedSlots[1], 'semi1')}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-[#F43F5E]/30 pb-3">
            <h2 className="font-display text-2xl font-bold text-[#F43F5E]">
              Semifinal 2
            </h2>
            <span className="text-xs font-medium text-[#94A3B8]">
              Jogador 3 × Jogador 4
            </span>
          </div>
          <div className="space-y-4">
            {renderSlot(orderedSlots[2], 'semi2')}
            <div className="flex items-center justify-center">
              <span className="font-display text-lg font-bold tracking-widest text-[#F43F5E]">
                VS
              </span>
            </div>
            {renderSlot(orderedSlots[3], 'semi2')}
          </div>
        </div>
      </section>

      {isHost && (
        <div className="mt-8 flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0F172A] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-[#CBD5E1]">
            <p className="font-semibold text-[#F8FAFC]">
              Sorteio automático ativado (15 perguntas por fase)
            </p>
            <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
              Ao iniciar, a máquina sorteia 15 perguntas únicas para cada semifinal e lança as duas juntas. Você pode ver ou personalizar abaixo se quiser (S1: {semi1QuestionCount} · S2: {semi2QuestionCount} · Final: {finalQuestionCount}).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenQuestions('semi1')}
              className="min-h-[40px] rounded-md border border-[#38BDF8]/45 px-3.5 py-2 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#38BDF8]/10 whitespace-nowrap cursor-pointer"
            >
              Semifinal 1
            </button>
            <button
              type="button"
              onClick={() => onOpenQuestions('semi2')}
              className="min-h-[40px] rounded-md border border-[#F43F5E]/45 px-3.5 py-2 text-xs font-semibold text-[#F43F5E] transition-colors hover:bg-[#F43F5E]/10 whitespace-nowrap cursor-pointer"
            >
              Semifinal 2
            </button>
            <button
              type="button"
              onClick={() => onOpenQuestions('final')}
              className="min-h-[40px] rounded-md border border-[#F59E0B]/45 px-3.5 py-2 text-xs font-semibold text-[#F59E0B] transition-colors hover:bg-[#F59E0B]/10 whitespace-nowrap cursor-pointer"
            >
              Grande Final
            </button>
          </div>
        </div>
      )}

      {/* Barra de Ações */}
      <section className="mt-8 flex flex-col gap-4 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {isHost && room.status === 'waiting' && (
            <button
              type="button"
              onClick={onShufflePlayers}
              disabled={actionBusy || filledCount < 2}
              className="flex min-h-[44px] items-center gap-2 rounded-md border border-white/20 px-4 py-2.5 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#38BDF8] hover:text-[#38BDF8] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              <span>Sortear confrontos</span>
            </button>
          )}

          {(isHost || room.status === 'waiting') && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={onLeaveOrCloseRoom}
              className="flex min-h-[44px] items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium text-[#94A3B8] transition-colors hover:text-[#F8FAFC] disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{isHost ? 'Encerrar sala' : 'Sair da sala'}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('bracket')}
            className="min-h-[44px] rounded-md border border-white/20 px-4 py-2.5 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B] hover:text-[#F59E0B] whitespace-nowrap cursor-pointer"
          >
            Ver chaveamento
          </button>

          {room.status !== 'waiting' ? (
            <button
              type="button"
              onClick={() =>
                onNavigate(room.status === 'final' || room.status === 'finished' ? 'final' : 'semifinals')
              }
              className="flex min-h-[44px] items-center gap-2 rounded-md bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#0EA5E9] whitespace-nowrap cursor-pointer"
            >
              <span>
                {room.status === 'semifinals'
                  ? 'Ir para semifinais'
                  : 'Ir para Grande Final'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : isHost ? (
            <button
              type="button"
              disabled={!canStart || actionBusy}
              onClick={onStartChampionship}
              className="flex min-h-[44px] items-center gap-2 rounded-md bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#0EA5E9] disabled:bg-[#1E293B] disabled:text-[#64748B] disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
            >
              {actionBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Iniciando...</span>
                </>
              ) : (
                <>
                  <span>
                    {filledCount === MAX_PLAYERS
                      ? 'Iniciar campeonato'
                      : `Aguardando ${MAX_PLAYERS - filledCount} jogador${MAX_PLAYERS - filledCount === 1 ? '' : 'es'}`}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          ) : (
            <div className="flex min-h-[44px] items-center gap-2 rounded-md border border-white/15 bg-[#0F172A] px-4 py-2 text-sm text-[#94A3B8]">
              <Clock className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              <span>Somente o anfitrião pode iniciar</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
