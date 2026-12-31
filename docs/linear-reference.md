# Linear Grounding Reference (Solo / Local-First Cadence)

Grounding specification extracted from Linear’s official documentation (`linear.app/docs`) and adapted for **Cadence** (single-user, client-only, local-first workspace).

---

## 1. Canonical Keyboard Shortcut Map

Linear separates **frequent primary actions** (plain keys) from **secondary/structural actions** (`Shift + Key`) and **navigation** (`G + Key` chords).

### Navigation & Global
| Action | Shortcut (macOS / Windows) | Notes |
| --- | --- | --- |
| Command menu | `⌘K` / `Ctrl+K` | Context-aware; acts on active/selected item(s) |
| Shortcut sheet | `?` | Searchable binding list |
| Filter issues | `F` | Opens tokenized filter builder |
| Display options | `Shift+V` | Layout, grouping, ordering, visible properties |
| Toggle List / Board | `⌘B` / `Ctrl+B` | Switches active layout |
| Go to Triage / Inbox | `G` then `I` | Intake queue |
| Go to Active Issues | `G` then `A` | Active workflow |
| Go to Backlog | `G` then `B` | Backlog issues |
| Go to Projects | `G` then `P` | Projects list / overview |
| Go to All Issues | `G` then `E` | Full workspace list |

### Cursor, Selection & Reordering
| Action | Shortcut | Notes |
| --- | --- | --- |
| Move cursor down / up | `J` / `K` or `↓` / `↑` | Decoupled virtual cursor |
| Open focused item | `Enter` | Opens detail view (`Esc` returns) |
| Toggle item selection | `X` | Adds/removes focused row from selection |
| Contiguous range select | `Shift+Click` | Selects range in visual order |
| Select all visible | `⌘A` / `Ctrl+A` | When not inside an editable input |
| Clear selection / close | `Esc` | Layered: Overlay → Blur input → Detail → Selection |
| Manual reorder (nudge) | `Alt+↑` / `Alt+↓` | Requires Board view or `No grouping` + Manual order |
| Manual reorder (extremes) | `Alt+Shift+↑` / `Alt+Shift+↓` | Moves item to top/bottom of group/list |

### Issue Editing & Properties
| Action | Shortcut (macOS / Windows) | Notes |
| --- | --- | --- |
| Create issue | `C` | Opens compose modal |
| Create sub-issue | `⌘⇧O` / `Ctrl+Shift+O` | Links child under focused/open parent |
| Open sub-issues | `⌘⇧↓` / `Ctrl+Shift+↓` | Step into child sub-issues |
| Rename title inline | `R` | Focuses/edits title directly |
| Edit issue | `E` | Opens issue edit focus |
| Change Status | `S` | Opens status picker (bulk-capable) |
| Change Priority | `P` | Opens priority picker (`Urgent, High, Medium, Low, None`) |
| Add / Move to Project | `Shift+P` | Assigns issue to a project |
| Add / Move to Milestone | `Shift+M` | Assigns issue to a project milestone |
| Add / Move to Cycle | `Shift+C` | Assigns issue to an active/upcoming cycle |
| Add / Toggle Labels | `L` | Opens label selector |
| Remove Label | `Shift+L` | Opens label removal selector |
| Set Estimate | `Shift+E` | Sets effort/points |
| Set Due Date | `Shift+D` | Opens deadline picker |
| Remove Due Date | `⌘⇧D` / `Ctrl+Shift+D` | Clears deadline |
| Delete Issue | `⌘⌫` / `Ctrl+Backspace` | Deletes issue (undoable via `Z` / `⌘Z`) |
| Copy Issue ID | `⌘.` / `Ctrl+.` | Copies `ENG-104` |
| Copy Git Branch Name | `⌘⇧.` / `Ctrl+Shift+.` | Copies slugged branch identifier |
| Copy Issue URL | `⌘⇧,` / `Ctrl+Shift+,` | Copies deep link |
| Submit / Save comment | `⌘↵` / `Ctrl+Enter` | Descriptions auto-save; explicit actions use `⌘↵` |

### Project View Editing (`G` → `P`)
| Action | Shortcut | Notes |
| --- | --- | --- |
| Set Project Priority | `P` then `P` | Double-tap `P` on selected project(s) |
| Project Status | `S` | `Planned`, `In Progress`, `Paused`, `Completed`, `Canceled` |
| Rename / Edit Project | `R` / `E` | Edits project metadata |
| Project Target Date | `Shift+D` | Sets project target completion date |

---

## 2. Domain Model & Feature Behavior

### Issue Workflow, Triage & Due Dates
- **Fixed Workflow Categories:** Every status belongs to one semantic category (`Triage`, `Backlog`, `Unstarted / Todo`, `Started / In Progress`, `Completed / Done`, `Canceled`).
- **Triage Actions:** Incoming items can be **Accepted** (moved into active workflow), **Declined** (canceled), **Snoozed** (hidden until time/activity), or **Marked as Duplicate** (cancels duplicate and merges notes/links into the canonical issue).
- **Relations:** Supports `Parent / Sub-issue`, `Related`, `Blocking`, `Blocked by`, and `Duplicate of`.
- **Sub-issues (List, Board & Detail):**
  - **Nested sub-issues** display mode (`⇧V`) nests matching sub-issues directly beneath their parent in a collapsible hierarchy regardless of child status, without duplicating them in other group buckets.
  - Filtered-out parent fallback promotes orphaned matching sub-issues to top level with a `PARENT-ID ›` prefix.
  - Issue Detail Sub-issues menu (`…` / sliders) supports local **"Order by"** sorting (scoped to the user's current view rather than global workspace order) and persistent **"Always hide completed sub-issues"** while keeping `done/total` totals accurate; sub-issue mini-rows stay crisp without noisy strikethrough.
  - Board view supports grouping/organizing by Parent issue or displaying parent references cleanly.
- **Due Dates & Urgency Coloring:**
  - Shortcut `Cmd+D` (or `⇧D` in Cadence) opens deadline picker; `F` filters by `Overdue`, `Due today`, `Due soon`, `Has due date`, or `No due date`.
  - **Red:** Due **today** (same calendar day) or **overdue** on active issues.
  - **Orange / Amber:** **Approaching** (due soon, e.g., within 3 days).
  - **Muted / Neutral:** Completed or canceled issues keep neutral styling without active overdue urgency alerts.

### Projects & Milestones
- **Properties & 2-Row Navigation:** Name, 1-line summary, rich Markdown **Overview** spec, icon/color, status (`Planned`, `In Progress`, `Paused`, `Completed`, `Canceled`), **Health** (`On track`, `At risk`, `Off track`, or `No update`), priority, **Start date** + **Target date**, project labels, **Resources** (external links), and **Milestones** (checkpoints with target dates; active unfinished milestone highlighted with a yellow diamond). Top chrome separates **Breadcrumb + Favorite star** above the **View Tabs (`Overview | Issues`) + `Details ⌘I` strip**.
- **Overview-First UX & Details Inspector (`⌘I`):** Opening a project lands on a lightweight **Overview** hub (icon, title, summary, inline property triggers, `"Write first project update"`, description, and `+ Milestone` when empty); `⌘I` toggles the collapsible right-hand **Details** sidebar (`Properties ▾`, `Milestones ▾`, `Progress ▾`, `Resources ▾`), while Projects list lives cleanly under **Projects (`G P`)** without cluttering the left sidebar rail.
- **Progress Calculation (`Scope / Started / Completed`):** Automatically derived from child issues and surfaced as **Scope**, **Started**, and **Completed** metrics (with milestone/project progress starting once issues move to **Started** and increasing at **Completed**, alongside target-date pacing).

### Labels & Label Groups
- Labels apply to both **Issues** and **Projects**.
- **1-Level Label Groups:** Labels can belong to a single parent group (no nested sub-groups):
  - **Single-select (default):** Mutually exclusive—applying a label from the group automatically replaces any sibling label in that group.
  - **Multi-select (optional):** Group type can be switched from single-select to multi-select in workspace label settings.

### Views, Favorites, Filtering, Grouping & Ordering (`Shift+V`, `F`)
- **Custom Views (`Opt/Alt+V`) = Saved Filter Predicates + Display Config:** Durable filtered views surfaceable as top-bar tabs alongside built-in views (`Active`, `Backlog`, `All Issues`, saved views).
- **Favorites:** Starring views or projects pins personal quick-access shortcuts at the top of the sidebar under **Favorites**.
- **Filters (`F`):** Composable rules with `is` / `is not` / `includes` / `excludes` and `AND` / `OR` combinators.
- **Display Options (`Shift+V`):**
  - Layout: `List` or `Board` (`⌘B` / `Ctrl+B`)
  - Grouping: `Status`, `Priority`, `Project`, `Cycle`, `Label`, `None` (flat list), plus `Show empty groups` toggle and `+` quick-add on group headers
  - Ordering: `Manual`, `Priority`, `Status`, `Title`, `Estimate`, `Due date`, `Last created`, `Last updated`, with ascending/descending `Direction` toggle (disabled for `Manual`)
  - Manual ordering works in **Board** layout or in **List** layout when Grouping is set to `None`, using fractional/midpoint `sortOrder` keys for O(1) drag-and-drop and `Alt+↑/↓` reordering.
  - Visibility & Footer: Toggle completed issues visibility, sub-issue nesting/hiding, visible properties, and show `N issues hidden by display options · Show options` when display rules conceal matching items.

---

## 3. Cadence Architecture Notes (Local-First Solo Stack)
- **State Layer (MobX):** `mobx` + `mobx-react-lite` with `makeAutoObservable(this)` on `IssueModel`, `ProjectModel`, and `WorkspaceStore`; granular `observer()` rows ensure single-property mutations only re-render affected rows/counters.
- **Persistence & Portability:** Synchronous in-memory MobX graph flushed asynchronously in dirty batches to **IndexedDB** (`cadence_solo_v1`), synced across open tabs via **`BroadcastChannel`**, and fully exportable/importable as versioned **JSON snapshots** (zero backend required).
- **Keymap Alignment Notes (Current Proof vs. Canonical Linear):**
  - Project assignment currently uses `M` in Cadence → canonical Linear uses `Shift+P` (with `Shift+M` for Milestones).
  - Focus star currently uses `F` in Cadence → canonical Linear reserves `F` for **Filter** and uses `⌘B` / `Ctrl+B` for List/Board toggle (Cadence currently uses `V`).
