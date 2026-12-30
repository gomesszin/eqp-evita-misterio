import { useState, type FormEvent, type RefObject } from 'react';
import {
  ArrowRight,
  AlertCircle,
  Trophy,
  Loader2,
} from 'lucide-react';
import { ASSETS, type ScreenId } from '../types/tournament';
import {
  formatRoomCodeDisplay,
  NICKNAME_MAX,
  NICKNAME_MIN,
  stripRoomCode,
} from '../data/tournamentState';

interface HomeViewProps {
  actionBusy: boolean;
  actionError: string | null;
  activeRoomCode: string | null;
  nickname: string;
  roomCodeInput: string;
  onNicknameChange: (value: string) => void;
  onRoomCodeChange: (value: string) => void;
  onCreateMatch: (nickname: string) => Promise<void>;
  onJoinMatch: (nickname: string, code: string) => Promise<void>;
  onClearError: () => void;
  onNavigate: (screen: ScreenId) => void;
  nicknameInputRef: RefObject<HTMLInputElement | null>;
}

const MATCH_GALLERY = [
  {
    src: ASSETS.goalkeeperSave,
    alt: 'Goleiro realizando defesa espetacular embaixo dos refletores',
    kicker: 'Semifinais ao vivo',
    title: 'Disputas simultâneas com 15 perguntas sorteadas',
    subtitle: 'Jogador 1 × 2 e Jogador 3 × 4 começam no mesmo instante.',
  },
  {
    src: ASSETS.pitchDuel,
    alt: 'Dois jogadores frente a frente no círculo central do gramado à noite',
    kicker: 'Regra Adivinhar',
    title: 'Parou a leitura, travou o rival, 10s para cravar',
    subtitle: 'Quem responde primeiro pontua — se errar, ponto do adversário.',
  },
  {
    src: ASSETS.championCelebration,
    alt: 'Jogador comemorando o título com os braços abertos sob confetes dourados',
    kicker: 'Grande Final',
    title: '15 perguntas difíceis e um único campeão',
    subtitle: 'Sem disputa de 3º lugar. Em caso de empate, desempate automático.',
  },
] as const;

export function HomeView({
  actionBusy,
  actionError,
  activeRoomCode,
  nickname,
  roomCodeInput,
  onNicknameChange,
  onRoomCodeChange,
  onCreateMatch,
  onJoinMatch,
  onClearError,
  onNavigate,
  nicknameInputRef,
}: HomeViewProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [strikerImgFailed, setStrikerImgFailed] = useState(false);
  const [failedGallery, setFailedGallery] = useState<Record<number, boolean>>({});

  const displayError = localError || actionError;

  const handleCreate = async () => {
    const trimmed = nickname.trim();
    if (trimmed.length < NICKNAME_MIN) {
      setLocalError(
        `Digite seu apelido com pelo menos ${NICKNAME_MIN} letras para criar a partida.`
      );
      nicknameInputRef.current?.focus();
      return;
    }
    setLocalError(null);
    onClearError();
    await onCreateMatch(trimmed);
  };

  const handleJoin = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = nickname.trim();
    const cleaned = stripRoomCode(roomCodeInput);

    if (trimmed.length < NICKNAME_MIN) {
      setLocalError(
        `Digite seu apelido com pelo menos ${NICKNAME_MIN} letras antes de entrar.`
      );
      nicknameInputRef.current?.focus();
      return;
    }
    if (cleaned.length !== 6) {
      setLocalError(
        'Informe o código completo de 6 caracteres da sala (ex.: GOL-402).'
      );
      return;
    }
    setLocalError(null);
    onClearError();
    await onJoinMatch(trimmed, cleaned);
  };

  return (
    <div className="w-full">
      {/* Hero Dinâmico com Jogadores em Ação */}
      <section className="relative flex min-h-[calc(100svh-4rem)] w-full items-center overflow-hidden border-b border-white/10">
        {!heroImgFailed ? (
          <img
            src={ASSETS.heroPlayers}
            alt="Dois jogadores de futebol disputando a bola em alta velocidade no gramado molhado à noite"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0F2347] via-[#070B14] to-[#1D0F1B]"
          />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#070B14]/80 via-[#070B14]/55 to-[#070B14]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#070B14]/92 via-[#070B14]/65 to-[#070B14]/45"
        />

        <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 items-stretch gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
          {/* Coluna Esquerda */}
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="mb-3 text-sm font-semibold text-[#38BDF8]">
              Duelo multiplayer de conhecimentos sobre futebol
            </p>
            <h1
              className="font-display text-balance font-extrabold leading-[0.95] tracking-tight text-[#F8FAFC]"
              style={{ fontSize: 'clamp(2.85rem, 5.6vw, 4.9rem)' }}
            >
              EQUIPE EVITA MISTÉRIO
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#E2E8F0] sm:text-lg">
              Reúna exatamente quatro amigos em dispositivos diferentes. Salas
              privadas com código, 15 perguntas sorteadas automaticamente para
              cada semifinal e uma grande final ao vivo.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/15 pt-6 text-sm text-[#CBD5E1]">
              <span>Exatamente 4 jogadores</span>
              <span aria-hidden="true" className="text-[#38BDF8]">·</span>
              <span>2 semifinais simultâneas</span>
              <span aria-hidden="true" className="text-[#F43F5E]">·</span>
              <span>1 grande final</span>
            </div>
          </div>

          {/* Coluna Direita: Entrada direta na partida */}
          <div className="flex items-center lg:col-span-5">
            <div className="w-full rounded-xl border border-white/15 bg-[#0B1222]/90 p-6 shadow-2xl backdrop-blur-md sm:p-8">
              <div className="mb-6">
                <h2 className="font-display text-3xl font-bold tracking-wide text-[#F8FAFC]">
                  Entrar em campo
                </h2>
                <p className="mt-1 text-sm text-[#94A3B8]">
                  Escolha seu apelido para criar uma sala privada ou entrar com
                  o código de um amigo.
                </p>
              </div>

              <form onSubmit={handleJoin} noValidate className="space-y-5">
                {!activeRoomCode && roomCodeInput.length === 6 && (
                  <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-sm text-[#FDE68A]">
                    Convite detectado para a sala{' '}
                    <span className="font-mono font-bold tracking-widest">
                      {formatRoomCodeDisplay(roomCodeInput)}
                    </span>
                    . Digite seu apelido e clique em entrar.
                  </div>
                )}

                {activeRoomCode && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3.5 py-2.5 text-xs text-[#E0F2FE]">
                    <span>
                      Você já está na sala{' '}
                      <strong className="font-mono tracking-wider text-[#F8FAFC]">
                        {formatRoomCodeDisplay(activeRoomCode)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('lobby')}
                      className="font-bold text-[#38BDF8] underline underline-offset-2 cursor-pointer"
                    >
                      Abrir sala
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="player-nickname"
                    className="mb-2 block text-sm font-medium text-[#F8FAFC]"
                  >
                    Seu apelido
                  </label>
                  <input
                    ref={nicknameInputRef}
                    id="player-nickname"
                    type="text"
                    maxLength={NICKNAME_MAX}
                    value={nickname}
                    onChange={(e) => {
                      onNicknameChange(e.target.value);
                      if (localError) setLocalError(null);
                      if (actionError) onClearError();
                    }}
                    placeholder="Ex.: Gabriel, Lucas, Rafa..."
                    autoComplete="nickname"
                    disabled={actionBusy}
                    className="min-h-[48px] w-full rounded-lg border border-white/15 bg-[#070B14] px-4 py-3 text-base text-[#F8FAFC] placeholder-[#64748B] transition-colors focus:border-[#38BDF8] focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="room-code"
                    className="mb-2 flex items-center justify-between text-sm font-medium text-[#F8FAFC]"
                  >
                    <span>Código de acesso à sala</span>
                    <span className="text-xs font-normal text-[#94A3B8]">
                      Para entrar
                    </span>
                  </label>
                  <input
                    id="room-code"
                    type="text"
                    maxLength={7}
                    value={formatRoomCodeDisplay(roomCodeInput)}
                    onChange={(e) => {
                      onRoomCodeChange(stripRoomCode(e.target.value));
                      if (localError) setLocalError(null);
                      if (actionError) onClearError();
                    }}
                    placeholder="EX.: GOL-402"
                    disabled={actionBusy}
                    className="min-h-[48px] w-full rounded-lg border border-white/15 bg-[#070B14] px-4 py-3 font-mono text-base font-bold tracking-[0.18em] text-[#F59E0B] uppercase placeholder-[#64748B] transition-colors focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25 disabled:opacity-60"
                  />
                </div>

                {displayError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-lg border border-[#F43F5E]/45 bg-[#F43F5E]/10 px-3.5 py-2.5 text-sm text-[#FECDD3]"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#F43F5E]"
                      aria-hidden="true"
                    />
                    <span>{displayError}</span>
                  </div>
                )}

                <div className="flex flex-col gap-3 pt-1">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleCreate}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#38BDF8] px-5 py-3 text-base font-bold text-[#070B14] transition-colors hover:bg-[#0EA5E9] disabled:opacity-60 cursor-pointer"
                  >
                    {actionBusy ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Sincronizando...</span>
                      </>
                    ) : (
                      <>
                        <span>Criar partida</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="flex min-h-[48px] w-full items-center justify-center rounded-lg border border-white/25 bg-transparent px-5 py-3 text-base font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B] hover:text-[#F59E0B] disabled:opacity-60 cursor-pointer"
                  >
                    Entrar em partida
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Galeria Visual de Ação (Ritmo Dinâmico de Transmissão) */}
      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 lg:px-8 lg:pt-20">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#F43F5E]">
              Clima de mata-mata noturno
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl">
              Três etapas até o título
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#94A3B8]">
            Do apito inicial ao troféu erguido, cada segundo conta na disputa
            entre os quatro amigos.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {MATCH_GALLERY.map((card, index) => (
            <article
              key={card.title}
              className="group relative flex min-h-[270px] flex-col justify-end overflow-hidden rounded-xl border border-white/10 bg-[#0F172A]"
            >
              {!failedGallery[index] ? (
                <img
                  src={card.src}
                  alt={card.alt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedGallery((prev) => ({ ...prev, [index]: true }))
                  }
                  className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-br from-[#16223D] to-[#070B14]"
                />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/65 to-[#070B14]/15"
              />
              <div className="relative z-10 p-5">
                <p
                  className={`text-xs font-semibold ${
                    index === 2
                      ? 'text-[#F59E0B]'
                      : index === 1
                        ? 'text-[#F43F5E]'
                        : 'text-[#38BDF8]'
                  }`}
                >
                  {card.kicker}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold leading-tight text-[#F8FAFC]">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#CBD5E1]">
                  {card.subtitle}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Seção Editorial com Atacante em Ação */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <p className="text-sm font-semibold text-[#38BDF8]">
                Estrutura do campeonato
              </p>
              <h2 className="mt-2 font-display text-balance text-4xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl">
                Quatro amigos, dois jogos ao mesmo tempo e um só campeão
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#94A3B8]">
                O EQUIPE EVITA MISTÉRIO sincroniza apenas jogadores reais. Ao
                iniciar, a máquina sorteia 15 perguntas únicas para cada
                semifinal e 15 difíceis para a Grande Final — e você ainda pode
                personalizar se quiser.
              </p>
            </div>

            <div className="mt-10 divide-y divide-white/10 border-t border-b border-white/10">
              <div className="flex flex-col gap-1 py-6 sm:flex-row sm:items-baseline sm:gap-6">
                <span className="font-mono text-sm font-bold text-[#38BDF8] tabular-nums shrink-0">
                  01.
                </span>
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    Sala privada com bloqueio para 5º jogador
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#94A3B8]">
                    Cada sala aceita exatamente 4 participantes reais. Assim que
                    a quarta vaga é ocupada, o sistema bloqueia novas entradas.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1 py-6 sm:flex-row sm:items-baseline sm:gap-6">
                <span className="font-mono text-sm font-bold text-[#F43F5E] tabular-nums shrink-0">
                  02.
                </span>
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    Lançamento automático das duas semifinais
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#94A3B8]">
                    O anfitrião joga junto com os amigos: as duas partidas
                    começam juntas com perguntas sem repetição e avanço
                    automático entre rodadas.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1 py-6 sm:flex-row sm:items-baseline sm:gap-6">
                <span className="font-mono text-sm font-bold text-[#F59E0B] tabular-nums shrink-0">
                  03.
                </span>
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    Grande final ao vivo e sem 3º lugar
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#94A3B8]">
                    Os dois vencedores se enfrentam na arena decisiva após a
                    contagem regressiva de 10 segundos, com desempate automático
                    se terminar igual.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() => onNavigate('rules')}
                className="min-h-[44px] rounded-md border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#38BDF8] hover:text-[#38BDF8] whitespace-nowrap cursor-pointer"
              >
                Ver resumo das regras
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-full min-h-[380px] overflow-hidden rounded-xl border border-white/10 bg-[#0F172A]">
              {!strikerImgFailed ? (
                <img
                  src={ASSETS.strikerVolley}
                  alt="Atacante de futebol saltando para finalizar de voleio sob os refletores do estádio"
                  referrerPolicy="no-referrer"
                  onError={() => setStrikerImgFailed(true)}
                  className="h-full w-full object-cover object-top"
                />
              ) : (
                <div className="flex h-full min-h-[380px] flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#16223D] to-[#070B14] p-8 text-center">
                  <Trophy className="h-14 w-14 text-[#F59E0B]" aria-hidden="true" />
                  <p className="font-display text-2xl font-bold text-[#F8FAFC]">
                    Troféu EQUIPE EVITA MISTÉRIO
                  </p>
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#070B14] via-[#070B14]/65 to-transparent"
              />
              <div className="absolute right-0 bottom-0 left-0 p-6">
                <p className="text-xs font-semibold text-[#F59E0B]">
                  Decisão em jogo único
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
                  Quem conhece mais bola levanta a taça da resenha
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
