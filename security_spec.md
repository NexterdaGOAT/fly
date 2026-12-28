# Endless Survival Security Specification

## Data Invariants
1. No PII (`email`, `phone`, `address`) is stored in `survivalRooms`, `players`, or `survivalScores`.
2. Every `survivalRooms/{roomId}` document has an immutable `hostUid` matching the creator and server-verified `createdAt`/`updatedAt` timestamps.
3. Every `survivalRooms/{roomId}/players/{playerId}` document requires an existing parent room and can only be created or updated by `request.auth.uid == playerId`.
4. Every `survivalScores/{scoreId}` document uses the deterministic ID `{uid}_{continentId}`, can only be written by its verified owner, and cannot decrease `highestWave` on update.
5. Ended rooms (`status == 'ended'`) are terminally locked against further updates.

## Dirty Dozen Adversarial Payloads
1. **Identity Spoofing (Room Create)**: `hostUid: "other_user_id"` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection (Room Create)**: `{ ..., isAdmin: true }` -> `PERMISSION_DENIED`.
3. **Oversized Room ID**: `roomId: "A".repeat(200)` -> `PERMISSION_DENIED`.
4. **Client Timestamp Forgery**: `createdAt: "2020-01-01T00:00:00Z"` -> `PERMISSION_DENIED`.
5. **Unverified Write**: `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
6. **Non-Host Wave Jump**: member updates `wave: 999` on room -> `PERMISSION_DENIED`.
7. **Post-Ended Mutation**: host updates room after `status == 'ended'` -> `PERMISSION_DENIED`.
8. **Orphan Player Write**: create player under nonexistent `roomId` -> `PERMISSION_DENIED`.
9. **Impersonated Squadmate**: update `/players/otherUid` as `myUid` -> `PERMISSION_DENIED`.
10. **Invalid Coordinate / Mode Poisoning**: `mode: "submarine"` or `hpPct: 9999` -> `PERMISSION_DENIED`.
11. **Leaderboard ID Spoofing**: create `/survivalScores/fake_north_america` -> `PERMISSION_DENIED`.
12. **PII Leak Attempt**: include `email: "a@b.com"` in `SurvivalScore` or `SurvivalPlayer` -> `PERMISSION_DENIED`.
