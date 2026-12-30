import { Home, Users, GitBranch, BookOpen } from 'lucide-react';
import { ScreenId } from '../types/tournament';

interface HeaderProps {
  currentScreen: ScreenId;
  hasActiveRoom: boolean;
  onNavigate: (screen: ScreenId) => void;
  onQuickCreate: () => void;
}

const NAV_ITEMS: { id: ScreenId; label: string; shortLabel: string }[] = [
  { id: 'home', label: 'Início', shortLabel: 'Início' },
  { id: 'lobby', label: 'Sala de Espera', shortLabel: 'Sala' },
  { id: 'bracket', label: 'Chaveamento', shortLabel: 'Chave' },
  { id: 'rules', label: 'Regras', shortLabel: 'Regras' },
];

export function Header({
  currentScreen,
  hasActiveRoom,
  onNavigate,
  onQuickCreate,
}: HeaderProps) {
  const isBracketFamily =
    currentScreen === 'bracket' ||
    currentScreen === 'semifinals' ||
    currentScreen === 'final';

  const getIsActive = (id: ScreenId) => {
    if (id === 'bracket') return isBracketFamily;
    return currentScreen === id;
  };

  return (
    <>
      <header className="sticky top-0 z-40 h-16 w-full border-b border-white/10 bg-[#070B14]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zona 1: Apenas o nome da marca em linha única */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC] transition-colors hover:text-[#38BDF8] focus-visible:outline-2 focus-visible:outline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            EQUIPE EVITA MISTÉRIO
          </button>

          {/* Zona 2: Links de navegação concisos (desktop e tablet) */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7"
          >
            {NAV_ITEMS.map((item) => {
              const active = getIsActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute right-0 -bottom-[1px] left-0 h-[2px] bg-[#38BDF8]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: 1 ação principal */}
          <div className="flex items-center shrink-0">
            {hasActiveRoom ? (
              <button
                type="button"
                onClick={() =>
                  onNavigate(currentScreen === 'lobby' ? 'bracket' : 'lobby')
                }
                className="min-h-[40px] rounded-md bg-[#38BDF8] px-4 py-2 text-sm font-semibold text-[#070B14] transition-colors hover:bg-[#0EA5E9] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentScreen === 'lobby' ? 'Ver chaveamento' : 'Abrir sala'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onQuickCreate}
                className="min-h-[40px] rounded-md bg-[#38BDF8] px-4 py-2 text-sm font-semibold text-[#070B14] transition-colors hover:bg-[#0EA5E9] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Criar partida
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Barra inferior compacta para celulares (abaixo de 15% da altura da tela) */}
      <nav
        aria-label="Navegação mobile"
        className="fixed right-0 bottom-0 left-0 z-40 flex h-16 items-stretch justify-around border-t border-white/10 bg-[#070B14]/95 backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const active = getIsActive(item.id);
          const Icon =
            item.id === 'home'
              ? Home
              : item.id === 'lobby'
                ? Users
                : item.id === 'bracket'
                  ? GitBranch
                  : BookOpen;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex min-w-[64px] flex-1 flex-col items-center justify-center gap-1 px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'text-[#38BDF8]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
