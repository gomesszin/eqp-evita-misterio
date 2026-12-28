import { ArrowRight } from 'lucide-react';
import { type ScreenId } from '../types/tournament';

interface RulesViewProps {
  onNavigate: (screen: ScreenId) => void;
}

const RULE_ITEMS = [
  {
    index: '01.',
    title: 'Exatamente 4 participantes reais',
    description:
      'Cada sala privada aceita no máximo quatro jogadores autenticados em celulares, tablets ou computadores diferentes. Quando a quarta vaga é preenchida, a entrada de um quinto jogador é bloqueada automaticamente.',
  },
  {
    index: '02.',
    title: 'Salas privadas com código exclusivo',
    description:
      'O anfitrião cria a partida e gera um código único de 6 caracteres (ou link de convite). Cada participante entra com sua conta Google e escolhe apenas o apelido visível na sala.',
  },
  {
    index: '03.',
    title: 'Somente o anfitrião pode iniciar',
    description:
      'Apenas quem criou a sala pode sortear os confrontos e iniciar o campeonato — e o botão de início só é liberado quando os 4 jogadores reais estiverem conectados.',
  },
  {
    index: '04.',
    title: 'Duas semifinais simultâneas e grande final',
    description:
      'As quatro vagas formam a Semifinal 1 (Jogador 1 contra Jogador 2) e a Semifinal 2 (Jogador 3 contra Jogador 4), cada uma com perguntas, placar e cronômetro independentes. A Grande Final só é liberada após o término das duas semifinais.',
  },
  {
    index: '05.',
    title: 'Perguntas exclusivas do organizador',
    description:
      'O aplicativo não gera perguntas automaticamente. Toda a estrutura das arenas fica reservada para você adicionar suas próprias perguntas de futebol.',
  },
];

export function RulesView({ onNavigate }: RulesViewProps) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
      <p className="text-sm font-medium text-[#22C55E]">Formato e regras</p>
      <h1 className="mt-1 font-display text-4xl font-bold tracking-tight text-[#F4F6F4] sm:text-5xl">
        Como funciona o EQUIPE EVITA MISTÉRIO
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#9AA8A0]">
        Resumo direto da estrutura multiplayer em tempo real pensada para reunir
        quatro amigos em dispositivos diferentes.
      </p>

      <div className="mt-10 divide-y divide-white/10 border-t border-b border-white/10">
        {RULE_ITEMS.map((item) => (
          <div
            key={item.index}
            className="flex flex-col gap-2 py-6 sm:flex-row sm:items-baseline sm:gap-8"
          >
            <span className="font-mono text-sm font-bold text-[#FACC15] tabular-nums shrink-0">
              {item.index}
            </span>
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F4F6F4]">
                {item.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#9AA8A0] sm:text-base">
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
          className="flex min-h-[44px] items-center gap-2 rounded-md bg-[#22C55E] px-5 py-2.5 text-sm font-bold text-[#090D0B] transition-colors hover:bg-[#16A34A] whitespace-nowrap cursor-pointer"
        >
          <span>Ir para tela inicial</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bracket')}
          className="min-h-[44px] rounded-md border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F4F6F4] transition-colors hover:border-[#FACC15] hover:text-[#FACC15] whitespace-nowrap cursor-pointer"
        >
          Ver chaveamento
        </button>
      </div>
    </div>
  );
}
