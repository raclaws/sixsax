# Declarative Entity-Primitive Plugin Architecture

## 1. Purpose & Core Distinction
Cadence separates universal **execution primitives** from opt-in **entity / reference primitives**:

- **Execution primitives (Core Linear):** `Domain`, `Issue`, `Sub-issue`, `Project`, `Milestone`, `WorkflowStateDef`, `LabelGroupDef`. Finite, directional, status-driven work that eventually completes or cancels.
- **Entity / Reference primitives (Opt-in Plugins):** `Person`, `Organization`, `Vendor`, `Contract`, `Asset`, etc. Persistent, identity-bearing, non-terminal records linked across issues, projects, and domains over time.

> **Core Invariant:** If a plugin is disabled or removed, core Cadence behaves identically to pure Linear. `IssueData` and `Project` schemas never gain plugin-specific foreign keys (e.g., `personId`, `vendorId`).

> **Identity Rule:** `Person` ≠ `User`. Auth seats (`user.uid`, workspace roles) remain strictly separate from entity records. A `Person` record may hold only an optional, non-authoritative `linkedUserId?: string`.

---

## 2. Plugin Format: Declarative JSON Manifest (`.cadence-plugin.json`)
Plugins are **data-only JSON manifests**—never arbitrary JS/TS executed inside the browser bundle. Cadence's host runtime safely renders and executes every primitive using its own virtualized lists, pickers, filters, `RichTextBody`, and `Z` undo engine.

```json
{
  "manifestVersion": 1,
  "id": "local.people",
  "version": "1.0.0",
  "name": "People",
  "description": "Persistent contact and stakeholder records linked to work.",
  "primitives": [
    {
      "id": "person",
      "name": "Person",
      "plural": "People",
      "icon": "user",
      "color": "#7C86E8",
      "scope": "workspace",
      "fields": [
        { "key": "role", "label": "Role", "type": "text" },
        { "key": "email", "label": "Email", "type": "email", "searchable": true },
        { "key": "kind", "label": "Type", "type": "select", "options": ["Candidate", "Client", "Vendor", "Advisor"] },
        { "key": "url", "label": "Profile", "type": "url" }
      ],
      "listColumns": ["kind", "role", "email"],
      "searchKeys": ["title", "email", "role"]
    }
  ],
  "relations": [
    {
      "key": "subject",
      "label": "Person",
      "inverseLabel": "Related work",
      "from": ["issue", "project"],
      "to": "local.people:person",
      "cardinality": "many"
    }
  ],
  "defaults": {
    "domainSuggestions": ["hiring", "ops"],
    "showInSidebar": true
  }
}
```

**Distribution outside `src/`:**
- **Import / Export:** Drop or paste `.cadence-plugin.json` in `Settings → Plugins`.
- **Local Folder / Vault Sync:** Store manifests at `plugins/<pluginId>.json` and records at `entities/<pluginId>/<typeId>.json` + `links.json`.
- **Optional Registry URL (later):** Fetch signed/hashed static JSON manifests.
- **Multi-user (later):** Store workspace manifests at `workspaces/{wsId}/plugins/{pluginId}`.

Custom rendering or active integrations (Gmail, GitHub, PDF annotators, automations) remain **out-of-process** via `/mcp` + webhooks (or a future `<iframe sandbox>` view slot) using the same `pluginId:typeId` contract.

---

## 3. Storage & Codebase Touchpoints

### IndexedDB (`cadence_solo_v1`, one-time `DB_VERSION` `2 → 3`)
Three generic stores allow adding/removing unlimited plugins with zero future DB migrations:

| Store | Primary Key / Indexes | Shape |
| :--- | :--- | :--- |
| `installedPlugins` | `pluginId` | `{ manifest, enabled, installedAt, updatedAt, source: 'builtin' \| 'file' \| 'url' }` |
| `entityRecords` | `recordId` (indexes: `[pluginId, typeId]`, `domainId`, `updatedAt`) | `{ id, pluginId, typeId, schemaVersion, domainId: string \| null, title, properties: Record<string, unknown>, propertyUpdatedAt?: Record<string, number>, description, archived, createdAt, updatedAt }` |
| `entityLinks` | `linkId` (indexes: `[fromKind, fromId]`, `[toPluginId, toTypeId, toId]`) | `{ id, pluginId, relationKey, fromKind: 'issue' \| 'project' \| 'entity', fromId, toKind: 'issue' \| 'project' \| 'entity', toPluginId?, toTypeId?, toId, createdAt }` |

### Store & Runtime (`src/store/pluginStore.ts`)
- Strict manifest validator (schema version, reverse-DNS ID regex, allowed field types, max counts, `lucide` icon allowlist, no raw HTML/script).
- Pre-indexed reactive lookup maps (`recordsByKey`, `linksBySource`, `linksByTarget`) to protect the `<16ms` virtualized rendering budget.

### Minimal Additive Hooks in Existing Unions
- `ViewId`: add `'entity'` (+ `activeEntityRef: { pluginId, typeId, recordId? }`).
- `FavoriteItem.kind`: add `'entityType' | 'entityRecord'`.
- `ContextMenuState.kind`: add `'entityRecord'`.
- `FilterField`: support namespaced `'link:<pluginId>:<relationKey>'`.
- `UndoEntry`: add optional `previousEntityRecords?` and `previousEntityLinks?`.
- `SyncMessage` (`BroadcastChannel`): add `SYNC_PLUGINS`, `UPSERT_ENTITY_RECORDS`, `DELETE_ENTITY_RECORDS`, `UPSERT_ENTITY_LINKS`, `DELETE_ENTITY_LINKS`.
- `WorkspaceSnapshot`: keep `version: 1 | 2` readable with optional `plugins?`, `entityRecords?`, `entityLinks?`.

### Reused UI Shells
- `Sidebar.tsx`: quiet plugin section showing enabled `showInSidebar` primitives (hidden when none).
- `EntityListView.tsx`: reuses virtualized density (`34px`/`38px`), `J/K` + `inputMode`, `Search`, `Filter`, and `Display (⇧V)`.
- `EntityDetailPane.tsx`: reuses `RichTextBody` (notes), typed field editor, and live bidirectional **Backlinks**.
- `IssueDetailPane` / `ProjectDetailsSidebar`: single compact **`Linked`** section + split-pane `SearchablePicker`.
- `Settings → Plugins`: import manifest, soft toggle (`enabled`), inspect record/link footprint, export archive, or purge.

---

## 4. Lifecycle: Install → Disable → Upgrade → Remove
1. **Install:** Validate manifest schema & compatibility, write to `installedPlugins`; UI hooks activate immediately without reload/rebuild.
2. **Disable *(Soft Off)*:** Sets `enabled: false`. Hides sidebar entries, `⌘K` actions, pickers, and filters while keeping all records and links untouched in IndexedDB.
3. **Upgrade:** Additive changes apply automatically. Breaking field removals/type changes preserve old values under `_unmapped` rather than silently wiping data.
4. **Uninstall / Remove *(Explicit Policy)*:** Displays footprint (e.g., record & link counts) and offers:
   - **Export & remove:** Downloads `<pluginId>-backup.json` (manifest + records + links) before removing rows.
   - **Keep dormant:** Unregisters manifest and quarantines records until purged or reinstalled.
   - **Purge completely:** Deletes manifest, `entityRecords`, bidirectional `entityLinks`, and plugin-tagged views/filters without touching core Issues/Projects.

---

## 5. Future Risk & Conflict Audit

| # | Risk / Conflict | Severity | Failure Mode | Required Guardrail |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Domain (`Sprint C2`) ↔ Plugin ownership** | **High** | Deleting a Domain or moving an Issue across Domains conflicts with domain-scoped vs. workspace-wide plugins. | Every primitive declares `scope: 'workspace' \| 'domain'`. On Domain delete, prompt whether scoped records move or archive/export. Links to workspace-wide entities persist across domain moves. |
| **2** | **Dangling `entityLinks` & `Z` undo** | **High** | Deleting an Issue/Project/Entity leaves orphan edges; undoing a delete without restoring links silently loses context. | Snapshot affected `entityLinks` inside the same `UndoEntry`. Hide orphan edges defensively in UI and prune during explicit cleanup/purge. |
| **3** | **Multi-user sync conflicts & rule validation** | **High** | Whole-object LWW on `properties` clobbers concurrent edits; arbitrary nested keys overwhelm static Firestore rules. | Maintain `propertyUpdatedAt[fieldKey]` (or emit per-field patch deltas). In cloud mode, enforce generic bounds (key count, payload size, flat primitives) in rules and validate against the workspace manifest in the server gatekeeper. |
| **4** | **`Person` vs. `User` vs. `Assignee` collision** | **Medium** | Conflating auth seats with editable entity records undermines RBAC and offboarding. | Never derive permissions from `entityRecords`. Keep only an optional, non-authoritative `linkedUserId?: string`. |
| **5** | **`<16ms` list perf & link-join cost** | **Medium** | Joining `entityLinks` into 1,000+ issue rows on every scroll/keystroke degrades into O(n·m). | Pre-index in reactive `Map`s (`linksBySource`, `linksByTarget`) and compute badges only for visible virtualized rows. |
| **6** | **Backup compatibility & GDPR erasure** | **Medium** | Strict snapshot validation rejects older backups; `Person` records hold PII across notes, links, and delta logs. | Keep `version: 1 \| 2` snapshots valid (`[]` defaults). Support one-click Purge wiping records, notes, bidirectional links, and future delta snapshots/keys. |
| **7** | **Schema drift & Notion/Airtable creep** | **Low–Med** | Field type changes break sorts/filters; unrestricted custom columns erode keyboard-first calm. | Keep removed/changed legacy values under `_unmapped`. Cap manifest complexity (max fields per primitive, few default list columns). |

---

## 6. Security Model

Declarative JSON manifests eliminate the largest plugin threat (**arbitrary JavaScript / RCE inside the browser origin**). The remaining attack surfaces are guarded across five layers:

### A. Declarative Manifest Hardening *(Solo + Multi-User)*
- **Key validation & prototype pollution:** Validate every `pluginId`, `typeId`, and `field.key` against a strict regex (e.g., `^[a-z][a-z0-9_]*$`), explicitly reject `__proto__` / `constructor` / `prototype`, and keep dynamic lookups inside `Map`s.
- **Bounds & no ReDoS:** Cap manifest JSON size (`<= 64 KB`), primitives per plugin, fields per primitive (`<= 20`), select options (`<= 50`), and string lengths. Never accept user-supplied regex patterns.
- **Safe rendering & URL allowlist:** Render exclusively via React JSX (zero raw HTML injection). Allow only `https?://` on `url` fields and markdown links (and `mailto:` on `email` fields); reject `javascript:` / `data:` / `vbscript:`.
- **Namespace reservation & spoofing:** Reserve `core.*` / `builtin.*` for host-bundled manifests; clearly badge imported external files so plugins cannot impersonate Settings or system UI.
- **Install / upgrade preview:** Display an explicit diff of added primitives, fields, and relations before committing to `installedPlugins`.

### B. PII & Local Cache Protection
- **XSS containment:** Any XSS exposes the entire local IndexedDB (including `Person` emails, phones, and interview notes). Maintain strict CSP (`script-src 'self'`) and safe JSX rendering.
- **Shared/lost devices:** Wire `SignOutOptions.clearLocalCache` in `src/components/AuthContext.tsx` to wipe local IndexedDB on sign-out when requested (and mandate in future enterprise DLP mode).
- **Right to erasure (GDPR):** **Purge** wipes `entityRecords`, `description`/notes, and all bidirectional `entityLinks`, extending to delta-snapshot scrubbing / crypto-shredding in cloud mode.

### C. Supply-Chain Integrity *(Future Remote Registries)*
- Never auto-fetch or silently auto-update manifests from external URLs.
- Require pinned **SHA-256 hashes / signatures** on remote registries and explicit approval whenever an upgrade adds fields, changes `scope`, or widens `relations`.

### D. Multi-User & Cloud Boundaries
- **Admin-only manifest changes:** Only workspace `owner` / `admin` may install, upgrade, disable, or delete plugins. Regular members only read/write *records* inside authorized workspace/domain scopes.
- **Never trust `entityRecords` for RBAC:** Permissions derive solely from `users` / `workspaces/{wsId}/members`—never from a `Person` record's editable fields.
- **Bounded cloud validation:** Security rules enforce flat primitive types, max key counts, and payload sizes; the authoritative server gatekeeper validates keys/types strictly against the installed manifest version.

### E. Out-of-Process & Sandbox Escape Hatches
- **`/mcp` & webhooks:** Run strictly out-of-process with **least-privilege scoped tokens** (e.g., `read:local.people:person`), short TTLs, one-click revocation, rate limits, and audit logging.
- **Optional custom UI widgets (later):** Isolate inside `<iframe sandbox="allow-scripts">` (never pair with `allow-same-origin`) communicating through a narrow, schema-validated `postMessage` bridge.

---

## 7. Ordered Integration Roadmap (Synced with `/docs/roadmap-v1.1.md`)
1. **Sprint C2 (`v1.3d`, Up Next) — Domains:** Land `DomainDef`, decoupled `identifier`, and `domainId: string | null` first so every plugin and core entity shares one scoping key.
2. **Sprint P (`v1.4`, Planned) — Declarative Entity-Primitive Plugins:**
   - **P1 (`v1.4a`) — Storage, Validator & Reference Manifest:** One-time `DB_VERSION` `2 → 3` (`installedPlugins`, `entityRecords`, `entityLinks`), strict validator & security baseline, `BroadcastChannel` + `WorkspaceSnapshot` additive support, `UndoEntry` link snapshots, and `local.people` preset.
   - **P2 (`v1.4b`) — Generic Entity UI, Links & Lifecycle:** `EntityListView`, `EntityDetailPane` with live backlinks, `Linked` section + `SearchablePicker` on Issues/Projects, `Settings → Plugins` (import preview, soft disable, export archive, purge), and `SignOutOptions.clearLocalCache` wire-up.
   - **P3 (`v1.4c`) — Cross-Domain Scoping, Upgrades & Tests:** `link:` filter tokens, Domain delete/move handling for scoped records, `_unmapped` upgrade preservation, and security/regression test suite.
3. **Sprint D (`v1.5`, Postponed) — Initiatives & Sidebar Customization:** Reuses Sprint P instead of adding a one-off `Entity / Customer` table.
4. **Sprint E (`v2.0`, Far Horizon) — `/mcp` Server Plug, BYOK AI & Multi-User Hardening:** Solo login page/auth gate is already shipped; remaining scope plugs `/mcp` into both core Domains/Issues/Projects and generic entity tools behind scoped revocable tokens.

*(See also `/docs/multi-user-sync-architecture.md` for delta sync, compliance, and cost-allocation invariants.)*

