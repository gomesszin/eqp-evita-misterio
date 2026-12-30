/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { BracketView } from './components/BracketView';
import { MatchArenaView } from './components/MatchArenaView';
import { RulesView } from './components/RulesView';
import { QuestionManagerDrawer } from './components/QuestionManagerDrawer';
import {
  type LiveRoomState,
  type MatchId,
  type MatchQuestionDocument,
  type RoomDocument,
  type RoomPlayerDocument,
  type ScreenId,
  type SemifinalMatchDocument,
} from './types/tournament';
import { buildOrderedSlots, stripRoomCode } from './data/tournamentState';
import { auth, ensureAnonymousSession } from './lib/firebase';
import {
  advanceToFinal,
  closeRoomAsHost,
  createPrivateRoom,
  findMyActiveRoom,
  joinPrivateRoom,
  leaveRoomAsGuest,
  pingPlayerPresence,
  RoomServiceError,
  shuffleRoomMatchups,
  startChampionship,
  subscribeToPlayers,
  subscribeToRoom,
  toggleMyReady,
} from './services/roomService';
import {
  addMatchQuestion,
  adjustMatchScore,
  advanceMatchQuestion,
  batchAddMatchQuestions,
  deleteMatchQuestion,
  drawAndLaunchExtraQuestion,
  enterPlayerGuessMode,
  finishMatchWithWinner,
  launchMatchQuestion,
  revealAndScoreQuestion,
  skipMatchCountdown,
  skipSpeechReveal,
  submitPlayerAnswer,
  submitPlayerGuess,
  subscribeToAllMatches,
  subscribeToMatchQuestions,
  updateMatchQuestion,
  type NewQuestionInput,
} from './services/matchService';

const NICKNAME_STORAGE_KEY = 'equipe-evita-misterio-nickname';

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<ScreenId>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [nickname, setNickname] = useState<string>(() => {
    try {
      return localStorage.getItem(NICKNAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [roomCodeInput, setRoomCodeInput] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const paramCode = params.get('sala');
    return paramCode ? stripRoomCode(paramCode) : '';
  });

  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [roomDoc, setRoomDoc] = useState<RoomDocument | null>(null);
  const [playersByUid, setPlayersByUid] = useState<
    Record<string, RoomPlayerDocument>
  >({});

  // Independent real-time match states (Semifinal 1, Semifinal 2, Grande Final)
  const [semi1, setSemi1] = useState<SemifinalMatchDocument | null>(null);
  const [semi2, setSemi2] = useState<SemifinalMatchDocument | null>(null);
  const [finalMatch, setFinalMatch] = useState<SemifinalMatchDocument | null>(
    null
  );
  const [semi1Questions, setSemi1Questions] = useState<MatchQuestionDocument[]>(
    []
  );
  const [semi2Questions, setSemi2Questions] = useState<MatchQuestionDocument[]>(
    []
  );
  const [finalQuestions, setFinalQuestions] = useState<MatchQuestionDocument[]>(
    []
  );

  const [questionDrawerOpen, setQuestionDrawerOpen] = useState(false);
  const [questionDrawerMatch, setQuestionDrawerMatch] =
    useState<MatchId>('semi1');
  const [questionDrawerExtra, setQuestionDrawerExtra] = useState(false);

  const [actionBusy, setActionBusy] = useState(false);
  const [busyMatchId, setBusyMatchId] = useState<MatchId | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const nicknameInputRef = useRef<HTMLInputElement | null>(null);
  const prevStatusRef = useRef<RoomDocument['status'] | null>(null);

  useEffect(() => {
    try {
      if (nickname.trim()) {
        localStorage.setItem(NICKNAME_STORAGE_KEY, nickname);
      }
    } catch {
      // Ignore storage errors
    }
  }, [nickname]);

  // Silent anonymous session gate (zero login screen)
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      if (nextUser) {
        setUser(nextUser);
        setAuthReady(true);
        return;
      }
      setUser(null);
      setActiveRoomCode(null);
      setRoomDoc(null);
      setPlayersByUid({});
      setSemi1(null);
      setSemi2(null);
      setFinalMatch(null);
      setSemi1Questions([]);
      setSemi2Questions([]);
      setFinalQuestions([]);
      prevStatusRef.current = null;

      void ensureAnonymousSession()
        .then((anonUser) => {
          if (!active) return;
          setUser(anonUser);
          setAuthReady(true);
        })
        .catch((error) => {
          if (!active) return;
          setAuthReady(true);
          const msg =
            error instanceof Error ? error.message.toLowerCase() : '';
          if (
            msg.includes('operation-not-allowed') ||
            msg.includes('admin-restricted-operation')
          ) {
            setActionError(
              'Ative o provedor Anônimo no painel Authentication do Firebase para liberar as salas sem login.'
            );
          }
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const currentUid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !currentUid) return;
    let cancelled = false;

    const checkExistingRoom = async () => {
      try {
        const foundCode = await findMyActiveRoom(currentUid);
        if (!cancelled && foundCode) {
          setActiveRoomCode(foundCode);
        }
      } catch {
        // Silent on mount
      }
    };

    void checkExistingRoom();
    return () => {
      cancelled = true;
    };
  }, [authReady, currentUid]);

  // Live Firestore subscriptions: Room + Players + Matches + Questions
  useEffect(() => {
    if (!authReady || !currentUid || !activeRoomCode) return;

    const unsubRoom = subscribeToRoom(
      activeRoomCode,
      (nextRoom) => {
        if (!nextRoom.playerUids.includes(currentUid)) {
          setActiveRoomCode(null);
          setRoomDoc(null);
          setPlayersByUid({});
          setSemi1(null);
          setSemi2(null);
          setFinalMatch(null);
          setCurrentScreen('home');
          return;
        }

        const prevStatus = prevStatusRef.current;
        prevStatusRef.current = nextRoom.status;
        setRoomDoc(nextRoom);

        if (prevStatus === null) {
          // Initial load or reconnect: jump directly to active phase
          if (nextRoom.status === 'semifinals') {
            setCurrentScreen('semifinals');
          } else if (
            nextRoom.status === 'final' ||
            nextRoom.status === 'finished'
          ) {
            setCurrentScreen('final');
          }
        } else if (prevStatus === 'waiting' && nextRoom.status === 'semifinals') {
          setCurrentScreen('semifinals');
        } else if (prevStatus === 'semifinals' && nextRoom.status === 'final') {
          setCurrentScreen('final');
        } else if (prevStatus === 'final' && nextRoom.status === 'finished') {
          setCurrentScreen('final');
        }
      },
      () => {
        setActiveRoomCode(null);
        setRoomDoc(null);
        setPlayersByUid({});
        setSemi1(null);
        setSemi2(null);
        setFinalMatch(null);
        setSemi1Questions([]);
        setSemi2Questions([]);
        setFinalQuestions([]);
        prevStatusRef.current = null;
        setActionError('A sala foi encerrada pelo anfitrião.');
        setCurrentScreen('home');
      },
      (err) => {
        console.error('Room listener error:', err);
        setActionError(
          'Não foi possível sincronizar a sala em tempo real. Tente novamente.'
        );
      }
    );

    const unsubPlayers = subscribeToPlayers(
      activeRoomCode,
      (nextPlayers) => setPlayersByUid(nextPlayers),
      (err) => console.error('Players listener error:', err)
    );

    const unsubMatches = subscribeToAllMatches(
      activeRoomCode,
      ({ semi1: nextS1, semi2: nextS2, finalMatch: nextFinal }) => {
        setSemi1(nextS1);
        setSemi2(nextS2);
        setFinalMatch(nextFinal);
      },
      (err) => console.error('Matches listener error:', err)
    );

    const unsubQ1 = subscribeToMatchQuestions(
      activeRoomCode,
      'semi1',
      (qs) => setSemi1Questions(qs),
      (err) => console.error('Semi1 questions listener error:', err)
    );

    const unsubQ2 = subscribeToMatchQuestions(
      activeRoomCode,
      'semi2',
      (qs) => setSemi2Questions(qs),
      (err) => console.error('Semi2 questions listener error:', err)
    );

    const unsubQF = subscribeToMatchQuestions(
      activeRoomCode,
      'final',
      (qs) => setFinalQuestions(qs),
      (err) => console.error('Final questions listener error:', err)
    );

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubMatches();
      unsubQ1();
      unsubQ2();
      unsubQF();
    };
  }, [authReady, currentUid, activeRoomCode]);

  // Real presence heartbeat
  useEffect(() => {
    if (!authReady || !currentUid || !activeRoomCode || !roomDoc) return;
    if (!roomDoc.playerUids.includes(currentUid)) return;

    void pingPlayerPresence(activeRoomCode, currentUid, true);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pingPlayerPresence(activeRoomCode, currentUid, true);
      }
    }, 25_000);

    const handleVisibility = () => {
      void pingPlayerPresence(
        activeRoomCode,
        currentUid,
        document.visibilityState === 'visible'
      );
    };

    const handleUnload = () => {
      void pingPlayerPresence(activeRoomCode, currentUid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [authReady, currentUid, activeRoomCode, Boolean(roomDoc)]);

  const liveRoom = useMemo<LiveRoomState | null>(() => {
    if (!roomDoc || !currentUid) return null;
    return {
      room: roomDoc,
      playersByUid,
      orderedSlots: buildOrderedSlots(roomDoc, playersByUid, currentUid),
      isHost: roomDoc.hostId === currentUid,
    };
  }, [roomDoc, playersByUid, currentUid]);

  const navigate = (screen: ScreenId) => {
    setActionError(null);
    setCurrentScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const formatUserError = (error: unknown, fallback: string): string => {
    if (error instanceof RoomServiceError) return error.message;
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (
      msg.includes('operation-not-allowed') ||
      msg.includes('admin-restricted-operation')
    ) {
      return 'Ative o provedor Anônimo no painel Authentication do Firebase para liberar as salas sem login.';
    }
    if (msg.includes('quota')) {
      return 'Limite diário do banco de dados atingido. Tente novamente mais tarde.';
    }
    return fallback;
  };

  const handleQuickCreate = () => {
    if (currentScreen !== 'home') {
      navigate('home');
      setTimeout(() => nicknameInputRef.current?.focus(), 120);
      return;
    }
    if (nickname.trim().length >= 2) {
      void handleCreateMatch(nickname.trim());
    } else {
      nicknameInputRef.current?.focus();
      nicknameInputRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  };

  const handleCreateMatch = async (playerNickname: string) => {
    setActionBusy(true);
    setActionError(null);
    try {
      const activeUser = user ?? (await ensureAnonymousSession());
      setUser(activeUser);
      const code = await createPrivateRoom(activeUser.uid, playerNickname);
      setSemi1(null);
      setSemi2(null);
      setFinalMatch(null);
      setSemi1Questions([]);
      setSemi2Questions([]);
      setFinalQuestions([]);
      setActiveRoomCode(code);
      setRoomCodeInput(code);
      prevStatusRef.current = 'waiting';
      window.history.replaceState({}, '', `/?sala=${code}`);
      navigate('lobby');
    } catch (error) {
      setActionError(
        formatUserError(error, 'Não foi possível criar a sala. Tente novamente.')
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleJoinMatch = async (playerNickname: string, code: string) => {
    setActionBusy(true);
    setActionError(null);
    try {
      const activeUser = user ?? (await ensureAnonymousSession());
      setUser(activeUser);
      const joinedCode = await joinPrivateRoom(
        activeUser.uid,
        playerNickname,
        code
      );
      setSemi1(null);
      setSemi2(null);
      setFinalMatch(null);
      setSemi1Questions([]);
      setSemi2Questions([]);
      setFinalQuestions([]);
      prevStatusRef.current = null;
      setActiveRoomCode(joinedCode);
      setRoomCodeInput(joinedCode);
      window.history.replaceState({}, '', `/?sala=${joinedCode}`);
      navigate('lobby');
    } catch (error) {
      setActionError(
        formatUserError(
          error,
          'Não foi possível entrar na sala. Confira o código e tente novamente.'
        )
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleReady = async (nextReady: boolean) => {
    if (!activeRoomCode || !user) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await toggleMyReady(activeRoomCode, user.uid, nextReady);
    } catch (error) {
      setActionError(
        formatUserError(error, 'Não foi possível atualizar seu status.')
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleShufflePlayers = async () => {
    if (!liveRoom || !liveRoom.isHost) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await shuffleRoomMatchups(liveRoom.room.code, liveRoom.room.playerUids);
    } catch (error) {
      setActionError(
        formatUserError(error, 'Não foi possível sortear os confrontos.')
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleStartChampionship = async () => {
    if (!liveRoom || !liveRoom.isHost) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await startChampionship(liveRoom.room.code, liveRoom.room.playerUids);
    } catch (error) {
      setActionError(
        formatUserError(
          error,
          'São necessários exatamente 4 jogadores conectados para iniciar.'
        )
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleLeaveOrCloseRoom = async () => {
    if (!liveRoom || !user) return;
    setActionBusy(true);
    setActionError(null);
    try {
      if (liveRoom.isHost) {
        await closeRoomAsHost(liveRoom.room.code, liveRoom.room.playerUids);
      } else {
        await leaveRoomAsGuest(liveRoom.room.code, user.uid);
      }
      setActiveRoomCode(null);
      setRoomDoc(null);
      setPlayersByUid({});
      setSemi1(null);
      setSemi2(null);
      setFinalMatch(null);
      setSemi1Questions([]);
      setSemi2Questions([]);
      setFinalQuestions([]);
      prevStatusRef.current = null;
      window.history.replaceState({}, '', '/');
      navigate('home');
    } catch (error) {
      setActionError(
        formatUserError(error, 'Não foi possível sair da sala agora.')
      );
    } finally {
      setActionBusy(false);
    }
  };

  // --- Question Bank & Match Actions ---
  const handleOpenQuestions = (matchId: MatchId, extraMode = false) => {
    setQuestionDrawerMatch(matchId);
    setQuestionDrawerExtra(Boolean(extraMode));
    setQuestionDrawerOpen(true);
  };

  const handleAddQuestion = async (matchId: MatchId, input: NewQuestionInput) => {
    if (!liveRoom || !liveRoom.isHost) return;
    setActionBusy(true);
    try {
      const p1Uid =
        matchId === 'semi1'
          ? liveRoom.orderedSlots[0]?.uid ?? null
          : matchId === 'semi2'
            ? liveRoom.orderedSlots[2]?.uid ?? null
            : liveRoom.room.semiAWinnerUid ?? semi1?.winnerUid ?? null;
      const p2Uid =
        matchId === 'semi1'
          ? liveRoom.orderedSlots[1]?.uid ?? null
          : matchId === 'semi2'
            ? liveRoom.orderedSlots[3]?.uid ?? null
            : liveRoom.room.semiBWinnerUid ?? semi2?.winnerUid ?? null;
      const existing =
        matchId === 'semi1'
          ? semi1Questions
          : matchId === 'semi2'
            ? semi2Questions
            : finalQuestions;
      await addMatchQuestion(
        liveRoom.room.code,
        matchId,
        p1Uid,
        p2Uid,
        existing,
        input
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleBatchAddQuestions = async (
    matchId: MatchId,
    inputs: NewQuestionInput[]
  ): Promise<number> => {
    if (!liveRoom || !liveRoom.isHost) return 0;
    setActionBusy(true);
    try {
      const p1Uid =
        matchId === 'semi1'
          ? liveRoom.orderedSlots[0]?.uid ?? null
          : matchId === 'semi2'
            ? liveRoom.orderedSlots[2]?.uid ?? null
            : liveRoom.room.semiAWinnerUid ?? semi1?.winnerUid ?? null;
      const p2Uid =
        matchId === 'semi1'
          ? liveRoom.orderedSlots[1]?.uid ?? null
          : matchId === 'semi2'
            ? liveRoom.orderedSlots[3]?.uid ?? null
            : liveRoom.room.semiBWinnerUid ?? semi2?.winnerUid ?? null;
      const existing =
        matchId === 'semi1'
          ? semi1Questions
          : matchId === 'semi2'
            ? semi2Questions
            : finalQuestions;
      return await batchAddMatchQuestions(
        liveRoom.room.code,
        matchId,
        p1Uid,
        p2Uid,
        existing,
        inputs
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateQuestion = async (
    matchId: MatchId,
    questionId: string,
    input: NewQuestionInput
  ) => {
    if (!liveRoom || !liveRoom.isHost) return;
    setActionBusy(true);
    try {
      await updateMatchQuestion(liveRoom.room.code, matchId, questionId, input);
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteQuestion = async (matchId: MatchId, questionId: string) => {
    if (!liveRoom || !liveRoom.isHost) return;
    setActionBusy(true);
    try {
      const existing =
        matchId === 'semi1'
          ? semi1Questions
          : matchId === 'semi2'
            ? semi2Questions
            : finalQuestions;
      await deleteMatchQuestion(
        liveRoom.room.code,
        matchId,
        questionId,
        existing.length - 1
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleLaunchQuestion = async (
    matchId: MatchId,
    durationSec: number,
    questionText: string
  ) => {
    if (!liveRoom || !liveRoom.isHost) return;
    setBusyMatchId(matchId);
    setActionError(null);
    try {
      await launchMatchQuestion(
        liveRoom.room.code,
        matchId,
        durationSec,
        questionText
      );
    } catch (error) {
      setActionError(formatUserError(error, 'Erro ao lançar a pergunta.'));
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleSkipSpeechReveal = async (
    matchId: MatchId,
    answerDurationSec: number
  ) => {
    if (!liveRoom || !liveRoom.isHost) return;
    setBusyMatchId(matchId);
    setActionError(null);
    try {
      await skipSpeechReveal(liveRoom.room.code, matchId, answerDurationSec);
    } catch (error) {
      setActionError(
        formatUserError(error, 'Erro ao pular leitura da pergunta.')
      );
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleRevealQuestion = useCallback(
    async (
      matchId: MatchId,
      correctIndex: number | null,
      correctOptionText?: string
    ): Promise<boolean> => {
      if (!activeRoomCode || !roomDoc || roomDoc.hostId !== currentUid) {
        return false;
      }
      try {
        await revealAndScoreQuestion(
          activeRoomCode,
          matchId,
          correctIndex,
          correctOptionText
        );
        return true;
      } catch (error) {
        setActionError(formatUserError(error, 'Erro ao revelar a resposta.'));
        return false;
      }
    },
    [activeRoomCode, roomDoc, currentUid]
  );

  const handleNextQuestion = useCallback(
    async (
      matchId: MatchId,
      nextIndex: number,
      durationSec: number,
      questionText = ''
    ) => {
      if (!activeRoomCode || !roomDoc || roomDoc.hostId !== currentUid) return;
      setBusyMatchId(matchId);
      setActionError(null);
      try {
        await advanceMatchQuestion(
          activeRoomCode,
          matchId,
          nextIndex,
          durationSec,
          questionText
        );
      } catch (error) {
        setActionError(formatUserError(error, 'Erro ao avançar pergunta.'));
      } finally {
        setBusyMatchId(null);
      }
    },
    [activeRoomCode, roomDoc, currentUid]
  );

  const handleAutoExtraQuestion = useCallback(
    async (matchId: MatchId) => {
      if (!activeRoomCode || !roomDoc || roomDoc.hostId !== currentUid) return;
      setBusyMatchId(matchId);
      setActionError(null);
      try {
        const existing =
          matchId === 'semi1'
            ? semi1Questions
            : matchId === 'semi2'
              ? semi2Questions
              : finalQuestions;
        const otherTexts =
          matchId === 'semi1'
            ? semi2Questions.map((q) => q.text)
            : matchId === 'semi2'
              ? semi1Questions.map((q) => q.text)
              : [...semi1Questions, ...semi2Questions].map((q) => q.text);
        await drawAndLaunchExtraQuestion(
          activeRoomCode,
          matchId,
          existing,
          otherTexts
        );
      } catch (error) {
        setActionError(
          formatUserError(error, 'Erro ao sortear pergunta extra de desempate.')
        );
      } finally {
        setBusyMatchId(null);
      }
    },
    [
      activeRoomCode,
      roomDoc,
      currentUid,
      semi1Questions,
      semi2Questions,
      finalQuestions,
    ]
  );

  const handleSubmitAnswer = async (
    matchId: MatchId,
    playerNumber: 1 | 2,
    questionIndex: number,
    choice: number
  ) => {
    if (!liveRoom) return;
    setBusyMatchId(matchId);
    setActionError(null);
    try {
      await submitPlayerAnswer(
        liveRoom.room.code,
        matchId,
        playerNumber,
        questionIndex,
        choice
      );
    } catch (error) {
      setActionError(formatUserError(error, 'Erro ao enviar sua resposta.'));
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleEnterGuessMode = async (
    matchId: MatchId,
    playerNumber: 1 | 2,
    questionIndex: number,
    stoppedWordCount: number
  ) => {
    if (!liveRoom) return;
    setBusyMatchId(matchId);
    setActionError(null);
    try {
      await enterPlayerGuessMode(
        liveRoom.room.code,
        matchId,
        playerNumber,
        questionIndex,
        stoppedWordCount
      );
    } catch (error) {
      setActionError(formatUserError(error, 'Erro ao acionar o botão Adivinhar.'));
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleSubmitGuess = async (
    matchId: MatchId,
    playerNumber: 1 | 2,
    questionIndex: number,
    guessText: string
  ) => {
    if (!liveRoom) return;
    setBusyMatchId(matchId);
    setActionError(null);
    try {
      await submitPlayerGuess(
        liveRoom.room.code,
        matchId,
        playerNumber,
        questionIndex,
        guessText
      );
    } catch (error) {
      setActionError(formatUserError(error, 'Erro ao enviar seu chute.'));
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleAdjustScore = async (
    matchId: MatchId,
    playerNumber: 1 | 2,
    currentScore: number,
    delta: number
  ) => {
    if (!liveRoom || !liveRoom.isHost) return;
    setBusyMatchId(matchId);
    try {
      await adjustMatchScore(
        liveRoom.room.code,
        matchId,
        playerNumber,
        currentScore,
        delta
      );
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleFinishMatch = async (matchId: MatchId, winnerUid: string) => {
    if (!liveRoom || !liveRoom.isHost) return;
    setBusyMatchId(matchId);
    setActionError(null);
    try {
      await finishMatchWithWinner(liveRoom.room.code, matchId, winnerUid);
    } catch (error) {
      setActionError(formatUserError(error, 'Erro ao encerrar o confronto.'));
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleAdvanceToFinal = async () => {
    if (!liveRoom || !liveRoom.isHost) return;
    const w1 = semi1?.winnerUid;
    const w2 = semi2?.winnerUid;
    if (
      semi1?.status !== 'finished' ||
      semi2?.status !== 'finished' ||
      !w1 ||
      !w2
    ) {
      setActionError(
        'As duas semifinais precisam estar encerradas antes de iniciar a Grande Final.'
      );
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      await advanceToFinal(liveRoom.room.code, w1, w2);
    } catch (error) {
      setActionError(
        formatUserError(error, 'Não foi possível iniciar a Grande Final.')
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSkipFinalCountdown = async () => {
    if (!liveRoom || !liveRoom.isHost) return;
    setActionBusy(true);
    try {
      await skipMatchCountdown(liveRoom.room.code, 'final');
    } catch (error) {
      setActionError(
        formatUserError(error, 'Não foi possível pular a contagem agora.')
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeclareChampion = async (championUid: string) => {
    if (!liveRoom || !liveRoom.isHost) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await finishMatchWithWinner(liveRoom.room.code, 'final', championUid);
    } catch (error) {
      setActionError(
        formatUserError(error, 'Não foi possível encerrar a Grande Final.')
      );
    } finally {
      setActionBusy(false);
    }
  };

  const getPlayerLabel = (uid: string | null | undefined, fallback: string) => {
    if (!uid || !liveRoom) return fallback;
    return liveRoom.playersByUid[uid]?.nickname || fallback;
  };

  const semi1Label = `${liveRoom?.orderedSlots[0]?.nickname ?? 'Jogador 1'} × ${liveRoom?.orderedSlots[1]?.nickname ?? 'Jogador 2'}`;
  const semi2Label = `${liveRoom?.orderedSlots[2]?.nickname ?? 'Jogador 3'} × ${liveRoom?.orderedSlots[3]?.nickname ?? 'Jogador 4'}`;
  const finalLabel = `${getPlayerLabel(liveRoom?.room.semiAWinnerUid ?? semi1?.winnerUid, 'Vencedor Semi 1')} × ${getPlayerLabel(liveRoom?.room.semiBWinnerUid ?? semi2?.winnerUid, 'Vencedor Semi 2')}`;

  return (
    <div className="flex min-h-svh flex-col bg-[#070B14] text-[#F8FAFC]">
      <Header
        currentScreen={currentScreen}
        hasActiveRoom={liveRoom !== null}
        onNavigate={navigate}
        onQuickCreate={handleQuickCreate}
      />

      <main className="flex-1 pb-16 md:pb-0">
        {currentScreen === 'home' && (
          <HomeView
            actionBusy={actionBusy}
            actionError={actionError}
            activeRoomCode={activeRoomCode}
            nickname={nickname}
            roomCodeInput={roomCodeInput}
            onNicknameChange={setNickname}
            onRoomCodeChange={setRoomCodeInput}
            onCreateMatch={handleCreateMatch}
            onJoinMatch={handleJoinMatch}
            onClearError={() => setActionError(null)}
            onNavigate={navigate}
            nicknameInputRef={nicknameInputRef}
          />
        )}

        {currentScreen === 'lobby' && (
          <LobbyView
            liveRoom={liveRoom}
            semi1QuestionCount={semi1Questions.length}
            semi2QuestionCount={semi2Questions.length}
            finalQuestionCount={finalQuestions.length}
            actionBusy={actionBusy}
            actionError={actionError}
            onToggleReady={handleToggleReady}
            onShufflePlayers={handleShufflePlayers}
            onStartChampionship={handleStartChampionship}
            onOpenQuestions={handleOpenQuestions}
            onLeaveOrCloseRoom={handleLeaveOrCloseRoom}
            onNavigate={navigate}
          />
        )}

        {currentScreen === 'bracket' && (
          <BracketView
            liveRoom={liveRoom}
            semi1={semi1}
            semi2={semi2}
            finalMatch={finalMatch}
            actionBusy={actionBusy}
            actionError={actionError}
            onAdvanceToFinal={handleAdvanceToFinal}
            onDeclareChampion={handleDeclareChampion}
            onNavigate={navigate}
          />
        )}

        {(currentScreen === 'semifinals' || currentScreen === 'final') && (
          <MatchArenaView
            mode={currentScreen}
            liveRoom={liveRoom}
            semi1={semi1}
            semi2={semi2}
            finalMatch={finalMatch}
            semi1Questions={semi1Questions}
            semi2Questions={semi2Questions}
            finalQuestions={finalQuestions}
            currentUid={currentUid}
            actionBusy={actionBusy}
            busyMatchId={busyMatchId}
            actionError={actionError}
            onOpenQuestions={handleOpenQuestions}
            onLaunchQuestion={handleLaunchQuestion}
            onSkipSpeechReveal={handleSkipSpeechReveal}
            onRevealQuestion={handleRevealQuestion}
            onNextQuestion={handleNextQuestion}
            onAutoExtraQuestion={handleAutoExtraQuestion}
            onSubmitAnswer={handleSubmitAnswer}
            onEnterGuessMode={handleEnterGuessMode}
            onSubmitGuess={handleSubmitGuess}
            onAdjustScore={handleAdjustScore}
            onFinishMatch={handleFinishMatch}
            onAdvanceToFinal={handleAdvanceToFinal}
            onSkipFinalCountdown={handleSkipFinalCountdown}
            onNavigate={navigate}
          />
        )}

        {currentScreen === 'rules' && <RulesView onNavigate={navigate} />}
      </main>

      <Footer onNavigate={navigate} />

      <QuestionManagerDrawer
        open={questionDrawerOpen}
        initialMatchId={questionDrawerMatch}
        extraMode={questionDrawerExtra}
        semi1Label={semi1Label}
        semi2Label={semi2Label}
        finalLabel={finalLabel}
        semi1Questions={semi1Questions}
        semi2Questions={semi2Questions}
        finalQuestions={finalQuestions}
        busy={actionBusy}
        onClose={() => {
          setQuestionDrawerOpen(false);
          setQuestionDrawerExtra(false);
        }}
        onAddQuestion={handleAddQuestion}
        onBatchAddQuestions={handleBatchAddQuestions}
        onUpdateQuestion={handleUpdateQuestion}
        onDeleteQuestion={handleDeleteQuestion}
      />
    </div>
  );
}
