import { ScreenId } from '../types/tournament';

interface FooterProps {
  onNavigate: (screen: ScreenId) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-white/10 bg-[#070B14] pb-20 md:pb-0">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#94A3B8]">
          <span className="font-display text-lg font-bold tracking-wide text-[#F8FAFC]">
            EQUIPE EVITA MISTÉRIO
          </span>
          <span aria-hidden="true">·</span>
          <span>Campeonato para 4 amigos</span>
        </div>

        <nav
          aria-label="Links do rodapé"
          className="flex flex-wrap items-center gap-6 text-sm text-[#94A3B8]"
        >
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Início
          </button>
          <button
            type="button"
            onClick={() => onNavigate('lobby')}
            className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sala de Espera
          </button>
          <button
            type="button"
            onClick={() => onNavigate('bracket')}
            className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Chaveamento
          </button>
          <button
            type="button"
            onClick={() => onNavigate('rules')}
            className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Regras
          </button>
        </nav>
      </div>
    </footer>
  );
}
