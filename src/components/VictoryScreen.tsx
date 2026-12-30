import { useState, type CSSProperties } from 'react';
import { Trophy, Award, RotateCcw, GitBranch, Users } from 'lucide-react';
import { ASSETS, type ScreenId, type SemifinalMatchDocument } from '../types/tournament';

interface VictoryScreenProps {
  championName: string;
  runnerUpName: string;
  championScore: number;
  runnerUpScore: number;
  isCurrentUserChampion: boolean;
  isCurrentUserRunnerUp: boolean;
  questionsPlayed: number;
  hadTiebreaker: boolean;
  semi1: SemifinalMatchDocument | null;
  semi2: SemifinalMatchDocument | null;
  getPlayerName: (uid: string | null | undefined, fallback: string) => string;
  onNavigate: (screen: ScreenId) => void;
}

const CONFETTI_PIECES = [
  { left: '6%', color: '#F59E0B', delay: '0s', duration: '4.6s', drift: '22px' },
  { left: '14%', color: '#38BDF8', delay: '0.8s', duration: '5.1s', drift: '-24px' },
  { left: '23%', color: '#F8FAFC', delay: '0.3s', duration: '4.4s', drift: '18px' },
  { left: '33%', color: '#F43F5E', delay: '1.2s', duration: '5.4s', drift: '-16px' },
  { left: '42%', color: '#38BDF8', delay: '0.5s', duration: '4.9s', drift: '30px' },
  { left: '52%', color: '#F59E0B', delay: '1.6s', duration: '4.3s', drift: '-28px' },
  { left: '61%', color: '#F8FAFC', delay: '0.2s', duration: '5.2s', drift: '20px' },
  { left: '70%', color: '#F43F5E', delay: '1.0s', duration: '4.7s', drift: '-20px' },
  { left: '80%', color: '#F59E0B', delay: '0.6s', duration: '5.0s', drift: '24px' },
  { left: '90%', color: '#38BDF8', delay: '1.4s', duration: '4.5s', drift: '-26px' },
  { left: '95%', color: '#F8FAFC', delay: '0.9s', duration: '5.3s', drift: '-18px' },
];

export function VictoryScreen({
  championName,
  runnerUpName,
  championScore,
  runnerUpScore,
  isCurrentUserChampion,
  isCurrentUserRunnerUp,
  questionsPlayed,
  hadTiebreaker,
  semi1,
  semi2,
  getPlayerName,
  onNavigate,
}: VictoryScreenProps) {
  const [heroFailed, setHeroFailed] = useState(false);

  return (
    <section
      aria-live="polite"
      className="relative mt-8 overflow-hidden rounded-2xl border border-[#F59E0B]/55 bg-[#0B1222]"
    >
      {/* Confetes leves em CSS */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {CONFETTI_PIECES.map((piece, i) => (
          <span
            key={i}
            className="animate-confetti absolute top-0 h-3 w-1.5 rounded-sm"
            style={
              {
                left: piece.left,
                backgroundColor: piece.color,
                '--confetti-delay': piece.delay,
                '--confetti-duration': piece.duration,
                '--confetti-drift': piece.drift,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* Hero do Campeão */}
      <div className="relative overflow-hidden border-b border-white/10">
        {!heroFailed ? (
          <img
            src={ASSETS.championCelebration}
            alt="Jogador comemorando vitória sob confetes dourados e refletores do estádio"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="h-64 w-full object-cover object-center opacity-55 sm:h-80"
          />
        ) : (
          <div className="h-64 w-full bg-gradient-to-br from-[#1B1914] via-[#0F172A] to-[#070B14] sm:h-80" />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0B1222] via-[#0B1222]/55 to-[#070B14]/30"
        />

        <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#F59E0B] bg-[#070B14]/85 shadow-lg sm:h-20 sm:w-20">
            <Trophy
              className="h-8 w-8 text-[#F59E0B] sm:h-10 sm:w-10"
              aria-hidden="true"
            />
          </div>

          <p className="mt-4 text-xs font-bold tracking-widest text-[#F59E0B] uppercase">
            Campeão · EQUIPE EVITA MISTÉRIO
          </p>
          <h2 className="mt-1 font-display text-5xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-7xl">
            {championName}
          </h2>
          {isCurrentUserChampion && (
            <p className="mt-2 text-sm font-semibold text-[#38BDF8]">
              Parabéns! Você conquistou o título do campeonato.
            </p>
          )}
          {isCurrentUserRunnerUp && (
            <p className="mt-2 text-sm font-medium text-[#CBD5E1]">
              Grande campanha! Você chegou à decisão e ficou com o vice-campeonato.
            </p>
          )}
        </div>
      </div>

      {/* Placar Final + Pódio (Campeão e Vice-campeão) */}
      <div className="relative px-5 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-3xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span className="font-semibold text-[#F8FAFC]">
              Resultado oficial da Grande Final
            </span>
            <span className="font-mono tabular-nums">
              {questionsPlayed}{' '}
              {questionsPlayed === 1 ? 'pergunta disputada' : 'perguntas disputadas'}
              {hadTiebreaker ? ' · Decidida no desempate' : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Campeão */}
            <div className="flex items-center justify-between gap-4 rounded-xl border border-[#F59E0B]/60 bg-[#1B1914] p-5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#F59E0B] uppercase">
                  <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>1º lugar · Campeão</span>
                </div>
                <p className="mt-2 truncate font-display text-3xl font-extrabold text-[#F8FAFC] sm:text-4xl">
                  {championName}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-center rounded-lg border border-[#F59E0B]/40 bg-[#070B14] px-4 py-2">
                <span className="font-mono text-3xl font-extrabold tabular-nums text-[#F59E0B] sm:text-4xl">
                  {championScore}
                </span>
                <span className="text-[10px] font-medium text-[#94A3B8] uppercase">
                  {championScore === 1 ? 'ponto' : 'pontos'}
                </span>
              </div>
            </div>

            {/* Vice-campeão */}
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/15 bg-[#0F172A] p-5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#38BDF8] uppercase">
                  <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>2º lugar · Vice-campeão</span>
                </div>
                <p className="mt-2 truncate font-display text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
                  {runnerUpName}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-center rounded-lg border border-white/10 bg-[#070B14] px-4 py-2">
                <span className="font-mono text-3xl font-bold tabular-nums text-[#F8FAFC] sm:text-4xl">
                  {runnerUpScore}
                </span>
                <span className="text-[10px] font-medium text-[#94A3B8] uppercase">
                  {runnerUpScore === 1 ? 'ponto' : 'pontos'}
                </span>
              </div>
            </div>
          </div>

          {/* Caminho até a Final (sem disputa de terceiro lugar) */}
          {(semi1 || semi2) && (
            <div className="mt-6 rounded-xl border border-white/10 bg-[#070B14]/70 p-4">
              <p className="mb-3 text-xs font-semibold text-[#94A3B8]">
                Resultados das semifinais
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {semi1 && (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0F172A] px-3.5 py-2.5 text-xs">
                    <span className="truncate text-[#CBD5E1]">
                      <strong className="text-[#38BDF8]">S1:</strong>{' '}
                      {getPlayerName(semi1.player1Uid, 'Jogador 1')} ×{' '}
                      {getPlayerName(semi1.player2Uid, 'Jogador 2')}
                    </span>
                    <span className="shrink-0 font-mono font-bold tabular-nums text-[#F8FAFC]">
                      {semi1.score1} × {semi1.score2}
                    </span>
                  </div>
                )}
                {semi2 && (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0F172A] px-3.5 py-2.5 text-xs">
                    <span className="truncate text-[#CBD5E1]">
                      <strong className="text-[#F43F5E]">S2:</strong>{' '}
                      {getPlayerName(semi2.player1Uid, 'Jogador 3')} ×{' '}
                      {getPlayerName(semi2.player2Uid, 'Jogador 4')}
                    </span>
                    <span className="shrink-0 font-mono font-bold tabular-nums text-[#F8FAFC]">
                      {semi2.score1} × {semi2.score2}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Ações */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('bracket')}
              className="flex min-h-[44px] items-center gap-2 rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D97706] whitespace-nowrap cursor-pointer"
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
              <span>Ver chaveamento</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('lobby')}
              className="flex min-h-[44px] items-center gap-2 rounded-md border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#38BDF8] hover:text-[#38BDF8] whitespace-nowrap cursor-pointer"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Sala de espera</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex min-h-[44px] items-center gap-2 rounded-md border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-white/50 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Novo campeonato</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
