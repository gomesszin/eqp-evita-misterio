import { useState, type FormEvent, type RefObject } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  AlertCircle,
  Trophy,
  Loader2,
  LogOut,
} from 'lucide-react';
import { ASSETS, type ScreenId } from '../types/tournament';
import {
  formatRoomCodeDisplay,
  NICKNAME_MAX,
  NICKNAME_MIN,
  stripRoomCode,
} from '../data/tournamentState';

interface HomeViewProps {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  actionBusy: boolean;
  actionError: string | null;
  activeRoomCode: string | null;
  nickname: string;
  roomCodeInput: string;
  onNicknameChange: (value: string) => void;
  onRoomCodeChange: (value: string) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCreateMatch: (nickname: string) => Promise<void>;
  onJoinMatch: (nickname: string, code: string) => Promise<void>;
  onClearError: () => void;
  onNavigate: (screen: ScreenId) => void;
  nicknameInputRef: RefObject<HTMLInputElement | null>;
}

export function HomeView({
  user,
  authReady,
  authBusy,
  actionBusy,
  actionError,
  activeRoomCode,
  nickname,
  roomCodeInput,
  onNicknameChange,
  onRoomCodeChange,
  onSignIn,
  onSignOut,
  onCreateMatch,
  onJoinMatch,
  onClearError,
  onNavigate,
  nicknameInputRef,
}: HomeViewProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [trophyImgFailed, setTrophyImgFailed] = useState(false);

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
      {/* Seção Hero com Estádio Noturno */}
      <section className="relative flex min-h-[calc(100svh-4rem)] w-full items-center overflow-hidden border-b border-white/10">
        {!heroImgFailed ? (
          <img
            src={ASSETS.heroStadium}
            alt="Campo de futebol iluminado à noite com gramado verde e refletores amarelos"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0F2417] via-[#090D0B] to-[#090D0B]"
          />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#090D0B]/85 via-[#090D0B]/75 to-[#090D0B]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#090D0B]/95 via-[#090D0B]/75 to-[#090D0B]/55"
        />

        <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 items-stretch gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
          {/* Coluna Esquerda */}
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="mb-3 text-sm font-medium text-[#FACC15]">
              Duelo multiplayer de conhecimentos sobre futebol
            </p>
            <h1
              className="font-display text-balance font-extrabold leading-[0.95] tracking-tight text-[#F4F6F4]"
              style={{ fontSize: 'clamp(2.75rem, 5.5vw, 4.75rem)' }}
            >
              EQUIPE EVITA MISTÉRIO
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#D4DCD7] sm:text-lg">
              Reúna exatamente quatro amigos em dispositivos diferentes. Salas
              privadas com código, duas semifinais simultâneas e uma grande
              final sincronizada em tempo real.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/15 pt-6 text-sm text-[#C3CDC7]">
              <span>Exatamente 4 jogadores</span>
              <span aria-hidden="true" className="text-[#FACC15]">·</span>
              <span>2 semifinais simultâneas</span>
              <span aria-hidden="true" className="text-[#FACC15]">·</span>
              <span>1 grande final</span>
            </div>
          </div>

          {/* Coluna Direita: Painel Real de Autenticação / Sala */}
          <div className="flex items-center lg:col-span-5">
            <div className="w-full rounded-xl border border-white/15 bg-[#0E1411]/95 p-6 shadow-2xl sm:p-8">
              <div className="mb-6">
                <h2 className="font-display text-3xl font-bold tracking-wide text-[#F4F6F4]">
                  Entrar em campo
                </h2>
                <p className="mt-1 text-sm text-[#9AA8A0]">
                  {user
                    ? 'Escolha seu apelido para criar uma sala privada ou entrar com o código de um amigo.'
                    : 'Entre com sua conta Google para conectar sua vaga real em qualquer celular, tablet ou computador.'}
                </p>
              </div>

              {!authReady ? (
                <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 text-sm text-[#9AA8A0]">
                  <Loader2
                    className="h-6 w-6 animate-spin text-[#22C55E]"
                    aria-hidden="true"
                  />
                  <span>Verificando sessão...</span>
                </div>
              ) : !user ? (
                <div className="space-y-5">
                  {roomCodeInput.length > 0 && (
                    <div className="rounded-lg border border-[#FACC15]/35 bg-[#FACC15]/10 px-4 py-3 text-sm text-[#FEF08A]">
                      Convite detectado para a sala{' '}
                      <span className="font-mono font-bold tracking-widest">
                        {formatRoomCodeDisplay(roomCodeInput)}
                      </span>
                      . Entre para reservar sua vaga.
                    </div>
                  )}

                  {displayError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-3.5 py-2.5 text-sm text-[#FEF08A]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#FACC15]"
                        aria-hidden="true"
                      />
                      <span>{displayError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={onSignIn}
                    className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-lg bg-[#22C55E] px-5 py-3 text-base font-bold text-[#090D0B] transition-colors hover:bg-[#16A34A] disabled:opacity-60 cursor-pointer"
                  >
                    {authBusy ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Conectando...</span>
                      </>
                    ) : (
                      <>
                        <span>Entrar com Google</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>

                  <p className="text-center text-xs leading-relaxed text-[#9AA8A0]">
                    Seu nome real e e-mail não são exibidos para os outros
                    jogadores — apenas o apelido que você escolher.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleJoin} noValidate className="space-y-5">
                  {activeRoomCode && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/10 px-3.5 py-2.5 text-xs text-[#D1FAE5]">
                      <span>
                        Você já está na sala{' '}
                        <strong className="font-mono tracking-wider text-[#F4F6F4]">
                          {formatRoomCodeDisplay(activeRoomCode)}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('lobby')}
                        className="font-bold text-[#22C55E] underline underline-offset-2 cursor-pointer"
                      >
                        Abrir sala
                      </button>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="player-nickname"
                      className="mb-2 block text-sm font-medium text-[#F4F6F4]"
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
                      className="min-h-[48px] w-full rounded-lg border border-white/15 bg-[#090D0B] px-4 py-3 text-base text-[#F4F6F4] placeholder-[#6B7A71] transition-colors focus:border-[#22C55E] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/30 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="room-code"
                      className="mb-2 flex items-center justify-between text-sm font-medium text-[#F4F6F4]"
                    >
                      <span>Código de acesso à sala</span>
                      <span className="text-xs font-normal text-[#9AA8A0]">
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
                      className="min-h-[48px] w-full rounded-lg border border-white/15 bg-[#090D0B] px-4 py-3 font-mono text-base font-bold tracking-[0.18em] text-[#FACC15] uppercase placeholder-[#5C6961] transition-colors focus:border-[#FACC15] focus:outline-none focus:ring-2 focus:ring-[#FACC15]/25 disabled:opacity-60"
                    />
                  </div>

                  {displayError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-3.5 py-2.5 text-sm text-[#FEF08A]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#FACC15]"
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
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#22C55E] px-5 py-3 text-base font-bold text-[#090D0B] transition-colors hover:bg-[#16A34A] disabled:opacity-60 cursor-pointer"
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
                      className="flex min-h-[48px] w-full items-center justify-center rounded-lg border border-white/25 bg-transparent px-5 py-3 text-base font-semibold text-[#F4F6F4] transition-colors hover:border-[#FACC15] hover:text-[#FACC15] disabled:opacity-60 cursor-pointer"
                    >
                      Entrar em partida
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-[#9AA8A0]">
                    <span className="truncate pr-2">
                      Conectado com sua conta Google
                    </span>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="flex items-center gap-1 text-[#9AA8A0] transition-colors hover:text-[#F4F6F4] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Trocar conta</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Seção Editorial */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <p className="text-sm font-medium text-[#22C55E]">
                Estrutura do campeonato
              </p>
              <h2 className="mt-2 font-display text-balance text-4xl font-bold tracking-tight text-[#F4F6F4] sm:text-5xl">
                Quatro amigos, dois jogos ao mesmo tempo e um só campeão
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#9AA8A0]">
                O EQUIPE EVITA MISTÉRIO sincroniza apenas jogadores reais — sem
                bots e sem perguntas criadas automaticamente. Você mantém o
                controle completo do torneio.
              </p>
            </div>

            <div className="mt-10 divide-y divide-white/10 border-t border-b border-white/10">
              <div className="flex flex-col gap-1 py-6 sm:flex-row sm:items-baseline sm:gap-6">
                <span className="font-mono text-sm font-bold text-[#FACC15] tabular-nums shrink-0">
                  01.
                </span>
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F4F6F4]">
                    Sala privada com bloqueio para 5º jogador
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#9AA8A0]">
                    Cada sala aceita exatamente 4 participantes reais. Assim que
                    a quarta vaga é ocupada, o sistema bloqueia novas entradas.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1 py-6 sm:flex-row sm:items-baseline sm:gap-6">
                <span className="font-mono text-sm font-bold text-[#FACC15] tabular-nums shrink-0">
                  02.
                </span>
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F4F6F4]">
                    Controle exclusivo do anfitrião
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#9AA8A0]">
                    Somente quem criou a sala pode sortear os confrontos e
                    iniciar as duas semifinais simultâneas quando os 4 entrarem.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1 py-6 sm:flex-row sm:items-baseline sm:gap-6">
                <span className="font-mono text-sm font-bold text-[#FACC15] tabular-nums shrink-0">
                  03.
                </span>
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F4F6F4]">
                    Grande final ao vivo
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#9AA8A0]">
                    Os vencedores avançam em tempo real para o palco decisivo
                    pelo troféu do EQUIPE EVITA MISTÉRIO.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() => onNavigate('rules')}
                className="min-h-[44px] rounded-md border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F4F6F4] transition-colors hover:border-[#22C55E] hover:text-[#22C55E] whitespace-nowrap cursor-pointer"
              >
                Ver resumo das regras
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-full min-h-[340px] overflow-hidden rounded-xl border border-white/10 bg-[#111814]">
              {!trophyImgFailed ? (
                <img
                  src={ASSETS.trophyFinal}
                  alt="Troféu moderno em metal preto fosco e amarelo dourado sobre gramado verde"
                  referrerPolicy="no-referrer"
                  onError={() => setTrophyImgFailed(true)}
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="flex h-full min-h-[340px] flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#17211C] to-[#090D0B] p-8 text-center">
                  <Trophy className="h-14 w-14 text-[#FACC15]" aria-hidden="true" />
                  <p className="font-display text-2xl font-bold text-[#F4F6F4]">
                    Troféu EQUIPE EVITA MISTÉRIO
                  </p>
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#090D0B]/95 via-[#090D0B]/55 to-transparent"
              />
              <div className="absolute right-0 bottom-0 left-0 p-6">
                <p className="text-xs font-medium text-[#FACC15]">
                  Decisão em jogo único
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-[#F4F6F4]">
                  A taça da resenha está esperando os dois finalistas
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
