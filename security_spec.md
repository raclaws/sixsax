# Cadence Identity & Workspace Security Spec

## 1. Data Invariants
1. Every read/write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. Private PII (`email`, `displayName`, `photoURL`) lives exclusively under `/users/{userId}/private/info` and is strictly readable/writable only by `request.auth.uid == userId`.
3. Only the allowlisted verified owner email (`gsutawirya@gmail.com`) may bootstrap the initial `personal` workspace (`workspaces/personal`), its `owner` membership record, and read/write solo access until team invites are introduced.
4. All document IDs (`userId`, `workspaceId`, `memberUid`, `adminUid`) must satisfy `isValidId()` (`^[a-zA-Z0-9_\-]+$`, length 1–128).
5. `ownerUid`, `uid`, `id`, `createdAt`, and `addedAt` are immutable after creation; `createdAt`/`updatedAt`/`addedAt` must equal `request.time`.
6. Membership roles (`owner` | `admin` | `member`) cannot be self-assigned or escalated by non-owners; `admins/{uid}` is strictly read-only for the owning user and write-locked from client SDKs.
7. Global catch-all denies every unlisted path (including issue data, which stays local in IndexedDB during Phase 1).

## 2. "Dirty Dozen" Malicious Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read/write** to `/workspaces/personal` or `/users/{uid}/private/info`.
2. **Email spoofing** (`email: "gsutawirya@gmail.com"`, `email_verified: false`) attempting profile write or workspace access.
3. **Non-allowlisted verified Google user** attempting to read or create `/workspaces/personal`.
4. **Shadow field injection** on `/users/{uid}/private/info` (`{ ...valid, isAdmin: true }`).
5. **UID spoofing** on `/users/alice/private/info` creation with `{ uid: "bob" }`.
6. **Cross-user PII leak**: User B attempting `get` on `/users/alice/private/info`.
7. **Self-assigned admin**: Client attempting `set` on `/admins/{uid}`.
8. **Role escalation**: Non-owner member attempting `update` on `/workspaces/personal/members/{uid}` with `{ role: "owner" }`.
9. **Owner takeover**: Updating `/workspaces/personal` with `{ ownerUid: "attacker" }`.
10. **Client-forged timestamp**: Creating workspace with `createdAt` set to a past timestamp instead of `request.time`.
11. **Path/value ID poisoning**: Using a 500-character or invalid-character (`../hack`) `workspaceId`, or `displayName` exceeding 120 characters.
12. **Blanket list scraping**: Attempting `list` on `/workspaces` or `/workspaces/personal/members` as an unauthorized user.
