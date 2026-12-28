import type {
  PlayerSlot,
  RoomDocument,
  RoomPlayerDocument,
} from '../types/tournament';

export const MAX_PLAYERS = 4;
export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 18;
export const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const JERSEY_NUMBERS = [10, 9, 7, 11];

export function generateRoomCode(): string {
  const letter = () =>
    CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  const digit = () => Math.floor(Math.random() * 10);
  return `${letter()}${letter()}${letter()}${digit()}${digit()}${digit()}`;
}

export function stripRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function formatRoomCodeDisplay(raw: string): string {
  const cleaned = stripRoomCode(raw);
  if (cleaned.length <= 3) return cleaned;
  return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`;
}

export function buildOrderedSlots(
  room: RoomDocument,
  playersByUid: Record<string, RoomPlayerDocument>,
  currentUid: string | null
): PlayerSlot[] {
  return [0, 1, 2, 3].map((slotIndex) => {
    const uid = room.playerUids[slotIndex] ?? null;
    const player = uid ? playersByUid[uid] : undefined;

    if (!uid || !player) {
      return {
        slotIndex,
        uid: null,
        nickname: null,
        jerseyNumber: JERSEY_NUMBERS[slotIndex],
        ready: false,
        connected: false,
        role: null,
        isCurrentUser: false,
        lastSeenMs: null,
      };
    }

    const lastSeenMs =
      player.lastSeenAt && typeof player.lastSeenAt.toMillis === 'function'
        ? player.lastSeenAt.toMillis()
        : null;

    return {
      slotIndex,
      uid,
      nickname: player.nickname,
      jerseyNumber: player.jerseyNumber,
      ready: player.ready,
      connected: player.connected,
      role: player.role,
      isCurrentUser: currentUid === uid,
      lastSeenMs,
    };
  });
}

export function getInitials(name: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
