import type { Timestamp } from 'firebase/firestore';

export type ScreenId =
  | 'home'
  | 'lobby'
  | 'bracket'
  | 'semifinals'
  | 'final'
  | 'rules';

export type PlayerRole = 'host' | 'guest';

export type RoomStatus = 'waiting' | 'semifinals' | 'final' | 'finished';

export type MatchId = 'semi1' | 'semi2' | 'final';

export type MatchStatus = 'setup' | 'active' | 'finished';

export type QuestionPhase = 'waiting' | 'answering' | 'revealed';

export type AnswerMode = 'options' | 'guess';

export interface RoomDocument {
  code: string;
  hostId: string;
  status: RoomStatus;
  playerCount: number;
  playerUids: string[];
  semiAWinnerUid: string | null;
  semiBWinnerUid: string | null;
  championUid: string | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoomPlayerDocument {
  uid: string;
  nickname: string;
  slotIndex: number;
  jerseyNumber: number;
  role: PlayerRole;
  ready: boolean;
  connected: boolean;
  joinedAt: Timestamp | null;
  lastSeenAt: Timestamp | null;
}

export interface SemifinalMatchDocument {
  matchId: MatchId;
  roomCode: string;
  label: string;
  player1Uid: string | null;
  player2Uid: string | null;
  status: MatchStatus;
  currentQuestionIndex: number;
  questionCount: number;
  questionPhase: QuestionPhase;
  questionDurationSec: number;
  questionEndsAt: Timestamp | null;
  questionStartedAt?: Timestamp | null;
  countdownEndsAt?: Timestamp | null;
  score1: number;
  score2: number;
  p1AnsweredIndex: number;
  p2AnsweredIndex: number;
  p1Choice: number;
  p2Choice: number;
  p1Mode?: AnswerMode;
  p2Mode?: AnswerMode;
  p1GuessText?: string;
  p2GuessText?: string;
  buzzedByUid?: string | null;
  buzzedWordCount?: number;
  winnerUid: string | null;
  updatedAt: Timestamp | null;
}

export interface MatchQuestionDocument {
  id: string;
  index: number;
  text: string;
  options: [string, string, string, string, string];
  correctIndex: number;
  durationSec: number;
  isExtra?: boolean;
  createdAt: Timestamp | null;
}

export interface PlayerSlot {
  slotIndex: number; // 0..3
  uid: string | null;
  nickname: string | null;
  jerseyNumber: number;
  ready: boolean;
  connected: boolean;
  role: PlayerRole | null;
  isCurrentUser: boolean;
  lastSeenMs: number | null;
}

export interface LiveRoomState {
  room: RoomDocument;
  playersByUid: Record<string, RoomPlayerDocument>;
  orderedSlots: PlayerSlot[];
  isHost: boolean;
}

export const ASSETS = {
  heroPlayers: '/src/assets/images/hero_players_action_1798595967110.jpg',
  strikerVolley: '/src/assets/images/striker_bicycle_shot_1798595967230.jpg',
  goalkeeperSave: '/src/assets/images/goalkeeper_epic_save_1798595965689.jpg',
  championCelebration: '/src/assets/images/player_celebration_final_1798595968089.jpg',
  pitchDuel: '/src/assets/images/football_match_aerial_1798595966126.jpg',
} as const;
