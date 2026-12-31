# Design Seed Profile — Issue / Work Tracker

Domain binding for [`core.md`](./core.md). Swap this file to reuse the exact same Core for another product (examples at bottom).

---

## 1. Noun Mapping

| Core Noun | Product Noun |
| :--- | :--- |
| **Item** | Issue |
| **Container** | Project |
| **Checkpoint** | Milestone |
| **Facet** | Label *(grouped via Label Group, e.g., Type, Context, Area)* |
| **State** | Status *(customizable per category)* |
| **Relation** | Parent / Sub-issue, Blocking / Blocked by, Duplicate of |
| **Display ID** | `<PREFIX>-<NUMBER>` *(e.g., `ENG-12`, decoupled from immutable internal `id`)* |
| **View** | Built-in View tab or Saved Custom View |

---

## 2. Canonical State Categories (6 Fixed Spine)
User-defined statuses always map to one of six categories so rollups, tabs, and cross-scope moves never break:

| Category | Role | Glyph Rule |
| :--- | :--- | :--- |
| **Triage** *(intake)* | Incoming unreviewed Items | Single fixed intake badge |
| **Backlog** | Deferred Items not yet active | Single fixed dotted circle |
| **Unstarted** | Queued and ready to begin | Single fixed open circle |
| **Started** | Actively in progress *(supports multiple steps)* | **Progressive pie-wedge** proportional to step index |
| **Completed** | Done | Single fixed checked circle |
| **Canceled** | Dropped or duplicate | Single fixed muted cross/slash circle |

Project statuses use a separate workspace-wide list mapped to: `backlog`, `planned`, `started`, `completed`, `canceled`.

---

## 3. Direct vs. Linked Properties (Issue)

| Property | Kind | Click in List / Board | Reassign Where |
| :--- | :--- | :--- | :--- |
| **Status** | Direct | Opens Anchored Picker (`S`) | Inline, Detail, Shortcut, Context Menu |
| **Priority** | Direct *(hidden when `none`)* | Opens Anchored Picker (`P`) | Inline, Detail, Shortcut, Context Menu |
| **Labels** | Direct (grouped Facet) | Opens Anchored Picker (`L`) | Inline, Detail, Shortcut, Context Menu |
| **Due date** | Direct (date + natural language) | Opens Anchored Picker (`⇧D`) | Inline, Detail, Shortcut, Context Menu |
| **Estimate** | Direct (optional numeric) | Opens Anchored Picker (`⇧E`) | Inline, Detail, Shortcut, Context Menu |
| **Project** | Linked Container | **Navigates** to Project Overview | Detail (`>` preview beside pill), `⇧P`, Context Menu |
| **Milestone** | Linked Checkpoint | **Navigates** to Project filtered to Milestone | Detail (`>` jump beside pill), `⇧M`, Context Menu |
| **Parent** | Linked Relation | **Navigates** to Parent Issue | Detail (`>` jump beside pill), `Mod+Shift+U`, Context Menu |

---

## 4. Navigation, Default View Tabs & Shortcuts

### Sidebar Primary Nav
- **Triage** *(intake queue, actionable count badge)*
- **Issues** *(opens View Tab 1: `Active`)*
- **Projects** *(Project Collection Overview)*

### Default Issues View Tab Bar (`Alt+1–9`)
1. `Active` (`Alt+1`) — Unstarted & Started items
2. `Backlog` (`Alt+2`) — Backlog items
3. `All Issues` (`Alt+3`) — Everything except hidden completed/canceled per Display settings
4. `...Saved Custom Views` (`Alt+4–9`) — User-saved query slices

### Default Keyboard Bindings *(all single-key verbs are disableable & remappable)*
| Scope | Chord / Key | Action |
| :--- | :--- | :--- |
| Global | `Mod+K` | Toggle command menu |
| Global | `Mod+\` | Toggle sidebar rail |
| Global | `Z` / `Mod+Z` | Pop Undo Stack (last 50 reversible actions) |
| Navigation | `G` then `I` | Go to Triage |
| Navigation | `G` then `E` | Go to Issues (`Active` tab) |
| Navigation | `G` then `P` | Go to Projects |
| Navigation | `Alt+1–9` | Switch Issues View Tab |
| Collection | `C` | Create new Issue |
| Collection | `J` / `K` or `↑` / `↓` | Move cursor |
| Collection | `Shift+J` / `Shift+K` | Extend selection range |
| Collection | `X` | Toggle selection on cursor row |
| Collection | `←` / `→` | Collapse / expand sub-issues |
| Collection | `Enter` | Open Issue Detail |
| Collection | `Mod+B` | Toggle List ↔ Board |
| Collection | `F` / `Shift+V` / `/` | Open Filter / Display options / Search |
| Edit | `S` / `P` / `L` | Status / Priority / Labels picker |
| Edit | `Shift+D` / `Shift+E` | Due date / Estimate picker |
| Edit | `Shift+P` / `Shift+M` | Move to Project / Set Milestone |
| Edit | `R` / `E` | Rename title / Edit description |
| Edit | `Mod+Shift+O` | Add sub-issue |
| Edit | `Mod+Backspace` | Delete target Issue(s) |
| Detail | `Mod+I` | Toggle Inspector / Details drawer |

---

## 5. Schema Guardrails
- **Minimum one required value:** Status managers enforce at least one Status inside critical categories (and any future scope/namespace selector enforces at least one required scope with a safe Reassign & Delete flow).
- **Empty entity icon rule:** Containers auto-assign a randomized icon from a curated pool on creation—no color-only Containers.

---

## 6. Swapping This Profile (Quick Proof)
Same `core.md` + `tokens.dark.css`, zero pattern changes:

| Core Noun | Recruiting Pipeline | Research Vault | Client Ops / CRM |
| :--- | :--- | :--- | :--- |
| **Item** | Candidate | Note / Paper | Deal / Request |
| **Container** | Role / Opening | Topic / Study | Account |
| **Checkpoint** | Interview Stage | Reading Milestone | Renewal Date |
| **Facet** | Skill, Source | Tag, Method | Region, Tier |
| **State** | Sourced → Screen → Offer → Hired | Inbox → Reading → Cited → Archived | Lead → Active → Won → Lost |
| **Chords** | `G I` Inbox, `G E` Candidates, `G P` Roles | `G I` Inbox, `G E` Library, `G P` Topics | `G I` Inbox, `G E` Deals, `G P` Accounts |
