import { Trophy, Play, Clock } from 'lucide-react';
import { ASSETS } from '../types/tournament';

interface FinalCountdownStageProps {
  player1Name: string;
  player2Name: string;
  remainingSec: number;
  totalSec: number;
  questionCount: number;
  isHost: boolean;
  busy: boolean;
  onSkipCountdown: () => void;
}

export function FinalCountdownStage({
  player1Name,
  player2Name,
  remainingSec,
  totalSec,
  questionCount,
  isHost,
  busy,
  onSkipCountdown,
}: FinalCountdownStageProps) {
  const pct =
    totalSec > 0 ? Math.min(100, Math.max(0, (remainingSec / totalSec) * 100)) : 0;

  return (
    <section
      aria-live="polite"
      className="relative mt-8 overflow-hidden rounded-2xl border border-[#FACC15]/45 bg-[#0E1411]"
    >
      {/* Imagem de fundo do estádio com escurecimento dramático */}
      <img
        src={ASSETS.trophyFinal}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#090D0B]/90 via-[#090D0B]/75 to-[#090D0B]/95"
      />

      <div className="relative flex flex-col items-center px-5 py-12 text-center sm:px-10 sm:py-16">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#FACC15] uppercase">
          <Trophy className="h-4 w-4" aria-hidden="true" />
          <span>Grande Final · EQUIPE EVITA MISTÉRIO</span>
        </div>

        <h2 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-[#F4F6F4] sm:text-5xl">
          A decisão vai começar!
        </h2>

        {/* Confronto dos dois finalistas */}
        <div className="mt-8 grid w-full max-w-3xl grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-white/15 bg-[#090D0B]/80 px-4 py-5 backdrop-blur-sm sm:gap-6 sm:px-8">
          <div className="min-w-0 text-center sm:text-right">
            <p className="text-[11px] font-medium tracking-wider text-[#22C55E] uppercase">
              Vencedor Semifinal 1
            </p>
            <p className="mt-1 truncate font-display text-2xl font-bold text-[#F4F6F4] sm:text-4xl">
              {player1Name}
            </p>
          </div>

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#FACC15]/50 bg-[#191910] sm:h-14 sm:w-14">
            <span className="font-display text-lg font-extrabold text-[#FACC15] sm:text-xl">
              VS
            </span>
          </div>

          <div className="min-w-0 text-center sm:text-left">
            <p className="text-[11px] font-medium tracking-wider text-[#22C55E] uppercase">
              Vencedor Semifinal 2
            </p>
            <p className="mt-1 truncate font-display text-2xl font-bold text-[#F4F6F4] sm:text-4xl">
              {player2Name}
            </p>
          </div>
        </div>

        {/* Contagem regressiva sincronizada */}
        <div className="mt-10 flex flex-col items-center">
          <div className="relative flex h-32 w-32 items-center justify-center rounded-full border-2 border-[#FACC15]/30 bg-[#090D0B]/90 sm:h-40 sm:w-40">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-4 border-[#FACC15] opacity-80"
              style={{
                clipPath: `inset(0 0 ${Math.max(0, 100 - pct)}% 0)`,
              }}
            />
            <span
              key={remainingSec}
              className="animate-countdown-pop font-mono text-6xl font-extrabold tabular-nums text-[#FACC15] sm:text-7xl"
            >
              {remainingSec}
            </span>
          </div>

          <p className="mt-4 flex items-center gap-1.5 text-sm font-medium text-[#C3CDC7]">
            <Clock className="h-4 w-4 text-[#22C55E]" aria-hidden="true" />
            <span>Preparem-se! Contagem regressiva sincronizada em todos os dispositivos.</span>
          </p>
        </div>

        {/* Resumo rápido */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[#9AA8A0]">
          <span className="font-mono text-[#F4F6F4] tabular-nums">
            {questionCount} {questionCount === 1 ? 'pergunta cadastrada' : 'perguntas cadastradas'}
          </span>
          <span aria-hidden="true" className="text-[#5C6961]">·</span>
          <span>5 alternativas (A a E)</span>
          <span aria-hidden="true" className="text-[#5C6961]">·</span>
          <span>1 ponto por acerto</span>
          <span aria-hidden="true" className="text-[#5C6961]">·</span>
          <span>Desempate com pergunta extra</span>
        </div>

        {isHost && (
          <button
            type="button"
            disabled={busy}
            onClick={onSkipCountdown}
            className="mt-8 flex min-h-[42px] items-center gap-2 rounded-md border border-[#FACC15]/50 bg-[#191910]/90 px-5 py-2 text-xs font-bold text-[#FACC15] transition-colors hover:bg-[#FACC15] hover:text-[#090D0B] disabled:opacity-50 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Iniciar agora</span>
          </button>
        )}
      </div>
    </section>
  );
}
