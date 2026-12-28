# Security Specification — EQUIPE EVITA MISTÉRIO

## Data Invariants
1. Every room document ID matches `^[A-Z0-9]{6}$` and equals `data.code`.
2. Each room has strictly `1 <= playerCount <= 4` and `1 <= playerUids.size() <= 4`.
3. A 5th player can NEVER join a room: `create` on `/rooms/{roomId}/players/{playerId}` requires `existingRoom.playerCount < 4` and atomic `getAfter` increment.
4. Only the room host (`hostId == request.auth.uid`) can transition `status` from `waiting` to `semifinals`, and ONLY when `playerCount == 4`.
5. Only the room host can advance semifinal winners, set the champion, shuffle slots, or delete the room.
6. No PII (email, phone, photoURL) is stored in `/rooms` or `/rooms/{roomId}/players`.
7. Once `status == 'finished'`, the room document is locked against further updates.
8. Non-members cannot read `/rooms/{roomId}/players` and cannot list other users' rooms.

## Dirty Dozen Malicious Payloads
1. **5th Player Join**: Creating `/rooms/ABC123/players/uid5` when `playerCount == 4`. -> DENIED.
2. **Guest Starts Match**: Updating `status: 'semifinals'` as non-host. -> DENIED.
3. **Host Starts With < 4 Players**: Updating `status: 'semifinals'` when `playerCount == 3`. -> DENIED.
4. **Shadow Field Injection**: Creating a room with extra field `isAdmin: true`. -> DENIED.
5. **Identity Spoofing**: Creating a player doc with `uid: 'someone-else'` under own auth. -> DENIED.
6. **Self-Assigned Host Role**: Guest creating `/players/{uid}` with `role: 'host'`. -> DENIED.
7. **Unverified Email Write**: Creating or joining a room with `email_verified: false`. -> DENIED.
8. **Room Enumeration**: Running `list` on `/rooms` without filtering to own `playerUids`. -> DENIED.
9. **Oversized Nickname**: Setting `nickname` with 200 characters. -> DENIED.
10. **Non-Member Player Read**: Reading `/rooms/ABC123/players/uid1` when not in `playerUids`. -> DENIED.
11. **Terminal State Overwrite**: Changing `championUid` after `status == 'finished'`. -> DENIED.
12. **Client Timestamp Spoof**: Passing a past/future `createdAt` instead of `request.time`. -> DENIED.
