import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ASSETS, type ScreenId } from '../types/tournament';

interface RulesViewProps {
  onNavigate: (screen: ScreenId) => void;
}

const RULE_ITEMS = [
  {
    index: '01.',
    accent: 'text-[#38BDF8]',
    title: 'Exatamente 4 participantes reais',
    description:
      'Cada sala privada aceita no máximo quatro jogadores em celulares, tablets ou computadores diferentes. Quando a quarta vaga é preenchida, a entrada de um quinto jogador é bloqueada automaticamente.',
  },
  {
    index: '02.',
    accent: 'text-[#38BDF8]',
    title: 'Salas privadas com código exclusivo',
    description:
      'O anfitrião cria a partida e gera um código único de 6 caracteres (ou link de convite). Basta digitar o apelido e entrar direto na sala, sem precisar fazer login.',
  },
  {
    index: '03.',
    accent: 'text-[#F43F5E]',
    title: 'Sorteio e lançamento automáticos',
    description:
      'Assim que o anfitrião inicia o campeonato com os 4 jogadores, a máquina sorteia 15 perguntas únicas (Fáceis e Médias) para cada semifinal e lança as duas ao mesmo tempo. Na Grande Final, sorteia 15 perguntas Difíceis.',
  },
  {
    index: '04.',
    accent: 'text-[#F43F5E]',
    title: 'Regra Adivinhar (10s) e 1º clique nas alternativas',
    description:
      'Ao apertar Adivinhar durante a leitura, a pergunta congela na palavra exata e trava o adversário: só quem clicou responde em 10 segundos. Acertou ganha +1 ponto; errou ou estourou o tempo dá +1 ponto ao adversário. A mesma regra vale para o primeiro clique nas 5 alternativas (A–E).',
  },
  {
    index: '05.',
    accent: 'text-[#F59E0B]',
    title: 'Sem disputa de 3º lugar e desempate automático',
    description:
      'A Grande Final só é liberada após o encerramento das duas semifinais. Depois de cada revelação, o jogo avança sozinho em 4 segundos — e sorteia pergunta extra automaticamente se o placar terminar empatado.',
  },
];

export function RulesView({ onNavigate }: RulesViewProps) {
  const [bannerFailed, setBannerFailed] = useState(false);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0F172A] p-6 sm:p-10">
        {!bannerFailed && (
          <img
            src={ASSETS.pitchDuel}
            alt="Dois jogadores no círculo central antes do apito inicial"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070B14]/95 via-[#070B14]/80 to-[#070B14]/60"
        />
        <div className="relative z-10">
          <p className="text-sm font-semibold text-[#38BDF8]">Formato e regras</p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl">
            Como funciona o EQUIPE EVITA MISTÉRIO
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#CBD5E1]">
            Resumo direto do campeonato multiplayer em tempo real pensado para
            reunir quatro amigos em dispositivos diferentes.
          </p>
        </div>
      </div>

      <div className="mt-10 divide-y divide-white/10 border-t border-b border-white/10">
        {RULE_ITEMS.map((item) => (
          <div
            key={item.index}
            className="flex flex-col gap-2 py-6 sm:flex-row sm:items-baseline sm:gap-8"
          >
            <span
              className={`font-mono text-sm font-bold tabular-nums shrink-0 ${item.accent}`}
            >
              {item.index}
            </span>
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
                {item.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#94A3B8] sm:text-base">
                {item.description}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex min-h-[44px] items-center gap-2 rounded-md bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#0EA5E9] whitespace-nowrap cursor-pointer"
        >
          <span>Ir para tela inicial</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bracket')}
          className="min-h-[44px] rounded-md border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B] hover:text-[#F59E0B] whitespace-nowrap cursor-pointer"
        >
          Ver chaveamento
        </button>
      </div>
    </div>
  );
}
