# Cadence Audit — Popperian Falsification & Lakatosian Analysis (Post-Sprint C2)

Date: 2026-12-31
Scope: Sprint C2 (Domains) and whole-app architecture (pre-Sprint P / Plugins)
Status: Analysis only — no source fixes applied yet.

---

## Part 1: Popperian Falsification (Trying to Break the Design)

### A. Sprint C2 (Domains) Failures

1. **CRITICAL — `mergeWorkspaceSnapshots` collapses all domains' `isDefault` & `triage` states** (`src/store/syncEngine.ts:366–415`)
   - Global single-`triage` check (lines 366–381) drops a second domain's triage state if no merged issue references it yet.
   - Global single-default check (lines 398–415) picks one `chosenDefaultId` across all domains and clears `isDefault: undefined` on every other domain's default state.
   - `labelGroups` is completely absent from `syncEngine.ts`, so any merge wipes all label groups and their domain bindings.
   - Deleted domains resurrect from older snapshots (no deletion tombstones); conflicting keys silently auto-rename in `resolveDomainList` without updating issue identifiers.

2. **CRITICAL — `undo()` full-array rewind & `deleteDomain` persistence/flush gaps** (`src/store/workspaceStore.ts:4647–4669`, `4947–4989`, `6391–6495`)
   - `createIssue`, `updateDomain`, `moveIssuesToDomain`, and `moveProjectToDomain` push the entire `this.domains` array onto `undoStack`. Creating `OPS-1` → renaming `OPS` to `OPER` → undoing `OPS-1` silently reverts `OPER` back to `OPS` (and rewinds `nextIssueNumber`, colors, icons, and `isDefault` across every domain).
   - `deleteDomain` clears `domainId: null` on `savedProjectViews` in memory (lines 4947–4949) without calling `saveMetaValue('savedProjectViews', ...)` or storing `previousSavedProjectViews` for undo. Reloading restores the dead `domainId`.
   - `deleteDomain` calls `saveAndSyncWorkflowStates()` immediately (line 4985) while leaving reassigned issues on a debounced `scheduleFlush()` (line 4989). Unlike `deleteWorkflowState` (line 6216), a reload or tab sync in that window sees orphaned issue status IDs.

3. **CRITICAL — Key reuse shadows live issues in `resolveIssueByKey`** (`src/store/workspaceStore.ts:945–959`, `4600–4601`, `4780–4798`)
   - Rename `ENG` → `CORE`: legacy issue keeps `id: "ENG-1"`, becomes `identifier: "CORE-1"`, aliases `["ENG-1"]`.
   - Create a new domain reusing key `ENG`: first issue gets `identifier: "ENG-1"`, sees `issuesById.has("ENG-1")` is true (line 4601), falls back to `id: "iss_..."`.
   - `resolveIssueByKey("ENG-1")` checks `this.issuesById.get(upper)` *first* (line 948) — permanently resolving `#issue=ENG-1` and `⌘K` to the old `CORE-1` issue instead of the live `ENG-1` issue.

4. **HIGH — Cross-domain FK boundary leaks**
   - Multi-select `S` (Status): `ContextualPicker.tsx:134–140` picks `targetIds[0]`'s domain; `patchIssues` (`workspaceStore.ts:4079–4082`, `4158`) stamps that raw status ID straight onto issues in other domains.
   - Multi-select `L` (Labels): `toggleLabelOnIssues` (`workspaceStore.ts:4434–4469`) has zero domain check and stamps domain-only labels onto other domains' issues.
   - Move to project: `ContextualPicker.tsx:275` lists `activeProjects` across all domains; `patchIssues` (`workspaceStore.ts:4160–4165`) sets `issue.projectId` with no domain check. `moveProjectToDomain(..., false)` also leaves old-domain issues inside the moved project.
   - Project template apply: `CreateProjectModal.tsx:74–84` copies `[...tpl.labels]` without domain filtering.

5. **HIGH — Dangling `domainId` on templates after `deleteDomain`** (`src/store/workspaceStore.ts:4943–4950`)
   - `deleteDomain` resets `customViews` and `savedProjectViews` but never touches `issueTemplates` or `projectTemplates`. Templates pinned to a deleted domain keep a dead `domainId` (0 matching projects, no matching option in `CompactSelect`, domain-scoped labels hidden).

6. **MEDIUM — Validation, Markdown & counter edge cases**
   - `validateWorkspaceSnapshot` (`src/store/db.ts:423–551`) does not check that `issue.domainId` / `project.domainId` exist in `domains`, that `issue.status` belongs to `issue.domainId`, that `label.domainId === labelGroup.domainId`, or that `identifier` values are unique.
   - `pushWorkspaceToDirectory` writes `${issue.id}.md` (not `identifier`), and `pullWorkspaceFromDirectory` validates frontmatter `status` globally rather than per domain (`src/store/syncEngine.ts:736`, `801–804`).
   - `createIssue` (`workspaceStore.ts:4596–4599`) special-cases `resolvedDomainId === this.defaultDomainId && targetDomain.key === 'ENG'` to use `Math.max(nextIssueNumber, nextNum)`.

---

### B. Whole-App Failures

1. **Auth Gate vs. Local-First Privacy (Core Contradiction)**
   - Workspace data sits unencrypted in IndexedDB (`cadence_solo_v1`). `signOut()` (`src/components/AuthContext.tsx:148–168`) accepts `options.clearLocalCache` but does not implement it.
   - `AuthGate` (`src/components/AuthGate.tsx:35–41`) blocks access unless Firebase Auth resolves `authorized` — offline or blocked popups lock you out of your own local IndexedDB data.
   - `firestore.rules:170–175` allows `isAllowlistedOwner()` `get` access on `/workspaces/{workspaceId}` regardless of `ownerUid`, and hardcodes the owner email.

2. **Folder Sync & Vault Traps**
   - `pushWorkspaceToDirectory` (`src/store/syncEngine.ts:708–766`) always writes plaintext `cadence-workspace.json` and `issues/*.md` even when a vault passphrase is active; `.cadence-vault.json` is written alongside them rather than replacing them.
   - `pushFolderSync` (`src/store/workspaceStore.ts:6881–6921`) overwrites `cadence-workspace.json` and deletes `issues/*.md` not in the local snapshot (`syncEngine.ts:746–754`) without pulling/merging first. `folderAutoSync` (1200ms debounce) can silently destroy another device's unpulled edits.
   - `vaultPassphraseValue` is memory-only (`workspaceStore.ts:6781–6785`). Reloading silently stops updating `.cadence-vault.json` during auto-sync.
   - `pullWorkspaceFromDirectory` (`syncEngine.ts:814–825`) ignores newly added `.md` files, drops edits within `1500ms` of `updatedAt`, ignores edits to labels/project/milestone/relations, and truncates any description containing `\n## Notes\n` (`syncEngine.ts:598`).
   - `exportWorkspaceJson()` (`workspaceStore.ts:6558–6579`) and `replaceWorkspaceDatabase()` (`src/store/db.ts:1051–1088`) omit `savedProjectViews` and `projectsDisplay`.
   - `mergeWorkspaceSnapshots()` omits `labelGroups` entirely and has no deletion tombstones.

3. **Persistence & Multi-Tab Consistency**
   - `flushDirtyIssuesNow()` (`workspaceStore.ts:1004–1018`) clears `dirtyQueue` and broadcasts `UPSERT_ISSUES` over `BroadcastChannel` *before* `persistIssuesBatch(batch)` resolves. If IDB fails, both tabs keep the edit in memory and lose it on reload.
   - `handleSyncMessage` (`workspaceStore.ts:786–795`) applies incoming `UPSERT_ISSUES` without comparing `updatedAt`.
   - Multi-store mutations issue separate IDB writes; `handlePersistError` (`workspaceStore.ts:990–1002`) only rolls back the single failed store.
   - `ErrorBoundary.tsx:42–59` offers only `Reload page` — no raw-JSON export or local reset hatch if persisted state causes a boot crash.

4. **Relations, Undo & Markdown**
   - `addRelation()` (`workspaceStore.ts:4267–4326`) only guards self-loops and same-direction duplicates; it allows 2-cycles (`A blocks B` + `B blocks A`), N-cycles, and contradictory links across `blockingIds`/`blockedByIds`.
   - `undoStack` uses full array snapshots (`previousDomains`, `previousProjects`, `previousLabels`, `previousLabelGroups`, `previousCustomViews`, `previousWorkflowStates`) instead of per-entity inverse deltas, capped at 25 in-memory entries with no redo stack.
   - `RichTextBody.tsx:14–15` uses a flat regex, so `[label](url)` links and nested formatting fail.

---

## Part 2: Lakatosian Analysis (Hard Core vs. Protective Belt)

### Current Hard Core
1. Local-first IndexedDB is the single source of truth (fast optimistic UX, no server dependency).
2. Linear-style solo primitives scoped by Domains (immutable `id`, mutable `identifier` + aliases, per-domain issue workflows/labels, workspace-wide project statuses).
3. User-owned portable backups & optional encrypted folder sync (JSON + Git-friendly Markdown).
4. Firebase Auth gates entry to the solo shell.

### Current Protective Belt
`syncEngine.ts`, `validateWorkspaceSnapshot`, `BroadcastChannel` handler, `dirtyQueue`, `undoStack`, `resolveIssueByKey`, pickers, `ErrorBoundary`, `RichTextBody`.

> **Core Contradiction:** Core #1 and Core #4 directly oppose each other.

### Area-by-Area Evaluation

| Area | Fault (Duhem–Quine) | Smallest Class-Eliminating Fix (Belt) | Progressive vs. Degenerating | Re-Attack Edge Case | Lakatos Verdict |
|---|---|---|---|---|---|
| **Domains & Identifiers (C2)** | Ambiguous invariant (`domainId` treated as strict FK in some paths, soft filter in others) + legacy `id === identifier` | One shared domain-invariant helper across mutations/validators; `resolveIssueByKey` precedence `identifier` → `id` → `previousIdentifiers`; per-domain `triage`/`isDefault` in `mergeWorkspaceSnapshots`; template cleanup + `savedProjectViews` persistence in `deleteDomain` | **Progressive:** one gate eliminates all boundary leaks. (**Degenerating:** per-modal `if (domains.length > 1)` patches & `key === 'ENG'` special cases.) | Pre-rename deep links (`#issue=ENG-1`) shift after key reuse; cross-domain `issue.projectId` must be explicitly forbidden or explicitly blessed | **Keep core**, patch belt; drop `id === identifier` & `ENG` special case |
| **Persistence / Tabs / Undo** | Uncoordinated fire-and-forget multi-store writes + no revision ordering + snapshot-array undo | Flush issues before deleting metadata; retain failed `dirtyQueue` items for retry & broadcast after IDB commit; check `updatedAt` in `BroadcastChannel`; add raw-JSON export/reset to `ErrorBoundary` | **Progressive:** single multi-store IDB transaction per command + per-entity inverse deltas. (**Degenerating:** adding more `previous*` full-array fields to `undoStack`.) | Optimistic UI vs. delayed broadcast; undo delta colliding with cross-tab deletion (needs existence/revision check) | **Upgrade foundation** before Sprint P (Plugins) |
| **Folder Sync / Vault / Markdown** | One function (`pushWorkspaceToDirectory`) mixes 3 incompatible contracts (backup, encrypted vault, bidirectional Git Markdown) | Shared snapshot field manifest across export/validate/merge/replace; safe Markdown boundary; warn when reload drops `vaultPassphraseValue` | **Progressive:** split Vault-only (zero plaintext) vs. pull-before-push folder sync with tombstones vs. explicit one-way Markdown export. (**Degenerating:** more `lastModified + 1500` heuristics.) | Two offline devices writing to cloud storage still conflict without tombstones + deterministic tie-breaking | **Drop combined assumption**; split into clean modes |
| **Relations / Hierarchy** | Local guard (`sourceId !== targetId`) mistaken for global DAG invariant | Single DFS `wouldCreateCycle` check + reject contradictory opposite-direction links | **Progressive:** one helper kills 2-cycles, N-cycles, and contradictions | Concurrent offline merges can still form a cycle; keep visited-set guards + cycle warning on traversal | **Keep core**, patch belt |
| **Auth Gate vs. Local-First** | Direct contradiction inside the hard core (locked out offline + unencrypted at rest on sign-out) | None — no clean belt patch exists | **Degenerating:** offline grace timers or warning banners over plaintext IndexedDB | Shared device / plugin storage leaks plaintext after sign-out | **Core contradiction — choose one**: (A) true local-first solo with optional Auth for sync, or (B) cloud source of truth + wipe/encrypt-on-signout |

### Recommended Pre-Plugin Hardening Order
1. Resolve **Core #1 vs #4** (Local-first offline vs. Auth-gated cloud).
2. Unify `WorkspaceSnapshot` manifest (`labelGroups`, `savedProjectViews`, `projectsDisplay`) and split **Vault-only** vs. **pull-before-push folder sync**.
3. Upgrade persistence/undo to **transactional multi-store writes**, commit-before-broadcast with `updatedAt` checks, **per-entity delta undo**, and `ErrorBoundary` recovery hatch.
4. Close C2 invariants (`syncEngine` per-domain triage/defaults, `resolveIssueByKey` precedence, single domain-invariant helper, `deleteDomain` flush order + templates) and add DAG cycle guard to `addRelation`.
