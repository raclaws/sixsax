# Cadence — Screen Spec & Design System Gate

> **Purpose:** Single source of truth for our 5-step design workflow (*Before drawing → Greyscale layout → Visual pass → Interaction → Handoff*) and the repeatable **New Page / Dialog Gate** for every future feature (e.g., Sprint A2 Templates, Searchable Pickers).
>
> **Tie-breaker rule:** When two rules conflict, **Readability (Rule 11, WCAG AA ≥ 4.5:1)** and **Visible Path (Rule 8, no hover-only core actions)** always win over calmness and density.

---

## 1. Visual Contract (Rules 1, 2, 3, 11)

### Surfaces (Dark Theme — current baseline vs. target hierarchy)
| Role | Token | Current | Note |
|---|---|---|---|
| Main Canvas (focal point) | `--cadence-bg` | `#0B0C0F` | Strongest contrast area for rows/content |
| Secondary Chrome (sidebar/rails) | `--cadence-surface-1` | `#0E1015` (sidebar uses `#111318`) | *Deferred v1.4+: darken chrome below main canvas so content leads* |
| Cards / Inline Bars | `--cadence-surface-card` | `#13161E` | Separate with spacing first, surface second, border last |
| Floating Overlays (`⌘K`, menus, modals) | `--cadence-surface-overlay` | `#151821` | Top-edge highlight + layered shadow |

### Text Levels (3 semantic levels — WCAG AA ≥ 4.5:1 floor)
| Level | Planned Token | Target Hex | Ratio on `#0B0C0F` | Ratio on `#151821` | Status |
|---|---|---|---|---|---|
| Primary | `--text-primary` | `#E6E8EC` | **15.94:1** | **14.45:1** | Pass |
| Secondary | `--text-secondary` | `#A1A1AA` (`zinc-400`) | **7.63:1** | **6.92:1** | Pass |
| Muted *(floor)* | `--text-muted` | `#8B8E98` *(replaces `zinc-500/600/700`)* | **~5.8:1** | **~5.3:1** | Target (Sprint A1) |
| Accent text | `--text-accent` | `#7C86E8` *(instead of `#5E6AD2` text)* | **5.99:1** | **5.43:1** | Target (Sprint A1) |

> **Current baseline failures (`scripts/check-design-rules.mjs`):**
> `text-zinc-500` (`#71717A`: 3.67–4.05:1), `text-zinc-600` (`#52525B`: 2.29–2.53:1), `text-zinc-700` (`#3F3F46`: 1.70–1.87:1), and `#5E6AD2` used as text (3.77–4.16:1).

### Colour & Spacing Rules
- **1 Accent:** `#5E6AD2` for interactive focus rails/primary buttons; `#7C86E8` for accent text.
- **Semantic Colour:** Status/priority/health/due-date colours always paired with an **icon or text label** (never colour alone).
- **Spacing Scale:** `4px` base (`gap-1`, `gap-1.5`, `gap-2`, `gap-3`, `px-4`, `px-5`); separate with space first before adding borders.
- **Light Theme Note:** Cadence is currently dark-only. If a light theme is added later, extend `scripts/check-design-rules.mjs` with the light surface/text matrix before shipping.

---

## 2. Core Screen Briefs (Step 1 + Step 4)

### 2.1 Issue Views (`Triage`, `Focus`, `Active`, `Backlog`, `All`, `Saved Views`)
- **Who / Frequency:** Solo builder, **many times daily**.
- **One-sentence job:** Triage, scan, filter, and advance issues rapidly without losing place.
- **Density:** **Compact** (`38px` comfortable / `34px` compact single-line virtualized rows; Board mode cards flat).
- **Core actions (dual-path):**
  | Action | Visible path | Shortcut + `⌘K` | Where detail opens |
  |---|---|---|---|
  | Open issue | Click row | `Enter` / `O` (`Open issue`) | Side pane (`IssueDetailPane`) |
  | Create issue | Top-right `+ New issue` & group `+` | `C` (`New issue`) | Modal (`QuickCreateModal`) |
  | Change status / priority / project / labels | Click metadata cell on row | `S` / `P` / `Shift+P` / `L` | Inline popover (`ContextualPicker`) |
  | Inline rename | Row edit trigger *(make resting-visible in A1)* | `R` (`Rename issue`) | Inline `<input>` |
  | Filter / Display / Layout | Row 2 `Filter`, `Display`, `List/Board` | `F` / `Shift+V` / `⌘B` | Top-right popover |
  | View rollup summary | Row 2 `Details` *(adding in A1)* | `⌘I` | Right drawer (`w-[288px]`) |
  | Delete / Undo | Row `...`/context menu & toast `Undo` | `⌘⌫` / `Z` | Optimistic + toast |
- **4 States:**
  - *Loading:* Boot guard before `isLoaded` resolves (no flash of empty list).
  - *Empty:* Geometric SVG + clear next action (Triage Zero, Focus, Backlog, Filtered empty with `Clear filters`).
  - *Error:* **Gap (`P-021`)** — IndexedDB write failures currently swallowed in `db.ts`.
  - *Rollback:* `Z` undo for mutations + automatic rollback on failed persistence (Sprint A1).

### 2.2 Projects Overview (`ProjectsOverview`)
- **Who / Frequency:** Solo builder, **daily to weekly**.
- **One-sentence job:** Scan portfolio progress/health and jump into or create a project.
- **Density:** **Compact** single-line rows (`tabular-nums` progress/target/issues).
- **Core actions (dual-path):**
  | Action | Visible path | Shortcut + `⌘K` | Where detail opens |
  |---|---|---|---|
  | Open project | Click row | `Enter` | Project Overview (`Row 2: Overview \| Issues`) |
  | New project | Top-right `+ New project` | `⌘K → New project` | Modal (`CreateProjectModal`) |
  | Filter / Display / Save View | Row 2 `Filter`, `Display` *(adding in A1)* | `F` / `Shift+V` | Top-right popover |
  | Portfolio summary | Row 2 `Details` *(adding in A1)* | `⌘I` | Right drawer (`w-[288px]`) |
  | Pin / Edit / Archive / Delete | Visible `...` or resting icons *(fix hover-only in A1)* | Context menu / `L` / `⌘⌫` | Inline / Modal + undo |
- **4 States:** Loading, Empty (no projects / filtered empty / archived empty), Error (**Gap: `P-021`**), Rollback (`Z` undo + failed write rollback).

### 2.3 Project Overview & Issues (`ProjectOverviewPane`, `ProjectDetailsSidebar`, `ProjectHeader`)
- **Who / Frequency:** Solo builder, **daily to weekly** per active project.
- **One-sentence job:** Track a project's goal, milestones, health updates, and scoped issues in one place.
- **Density:** **Roomier prose** on `Overview`; **compact rows** on `Issues` tab and `ProjectDetailsSidebar`.
- **Core actions (dual-path):**
  | Action | Visible path | Shortcut + `⌘K` | Where detail opens |
  |---|---|---|---|
  | Switch `Overview \| Issues` | Row 2 tabs *(remove duplicate `View issues` in A1)* | `⌘K` | Same view frame |
  | Toggle `Details` sidebar | Row 2 `Details` | `⌘I` | Right drawer (`w-[288px]`) |
  | Add / edit / reorder milestone | `+ Milestone` + resting `...` menu *(fix hover-only in A1)* | `Shift+M` (assign) | Inline accordion / sidebar popover |
  | Post health update | `"Write project update"` bar | `⌘K` | Inline composer |
  | Filter issues by milestone | Click milestone row or `No milestone` | Click chip clear | Scoped `Issues` tab |
- **4 States:** Loading, Empty (no milestones / no updates / no issues), Error (**Gap: `P-021`**), Rollback (toast undo + persistence rollback).

### 2.4 Issue Detail Pane (`IssueDetailPane`)
- **Who / Frequency:** Solo builder, **many times daily** while executing work.
- **One-sentence job:** Read/write an issue's spec, notes, sub-issues, relations, and properties without losing list context.
- **Density:** **Balanced** — comfortable reading measure for prose/notes, crisp key-value grid for properties.
- **Core actions (dual-path):**
  | Action | Visible path | Shortcut + `⌘K` | Where detail opens |
  |---|---|---|---|
  | Edit title / description | Click title / resting `Edit` button *(fix hover-only in A1)* | `E` (description) | Inline editor |
  | Edit properties (Status/Priority/etc.) | Click property row + visible clear control *(fix hover-only in A1)* | `S` / `P` / `Shift+P` / `Shift+M` / `Shift+D` / `Shift+E` / `L` | Inline popover |
  | Add / toggle / sort sub-issues | Header `+` and display popover | `⌘⇧O` | Inline row / nested pane |
  | Quick-copy ID / branch / link | Visible copy icons with `Check` morph | `⌘.` / `⌘⇧.` / `⌘⇧,` | Clipboard + toast |
  | Close pane | Close `×` button | `Esc` | Returns focus to row |
- **4 States:** Loading, Empty (`No description`, `No notes`, `No sub-issues`), Error (**Gap: `P-021`**), Rollback (`Z` undo + failed write rollback).

### 2.5 Modals & Settings (`StatusManagerModal`, `LabelManagerModal`, `QuickCreateModal`, `CreateProjectModal`, `SyncVaultModal`)
- **Who / Frequency:** Solo builder — **daily** for `QuickCreateModal`, **occasional** for Managers/Sync.
- **One-sentence job:** Configure workspace primitives or capture a new record accurately in one step.
- **Density:** **Roomy & explicitly labelled** for occasional managers/sync; **compact & fast** for `QuickCreateModal`.
- **Core actions (dual-path):** Every modal supports visible Submit/Cancel/Add buttons, `Esc` dismiss, `Enter`/`⌘Enter` commit, and resting-visible row actions (e.g., `Set default` on `StatusManagerModal` instead of hover-only).
- **4 States:** Loading (sync/vault operations), Empty (no custom labels/states), Error (inline validation + clear persistence/decrypt errors), Rollback (delete status/label with `Z` undo).

---

## 3. Repeatable "New Page / Dialog Gate"

Copy this 6-line brief here **before** writing any new page or dialog (Sprint A2 Templates, Searchable Pickers, future Settings pages):

```markdown
### <Screen / Dialog Name>
- **Who / frequency / one-sentence job:** ...
- **Density:** compact (daily) | roomy + explicit labels (occasional)
- **Visible path + shortcut + `⌘K` entry:** ...
- **Where detail opens:** inline | side pane | popover | modal
- **4 states:** loading / empty / error / rollback
- **Shell slots used:** PageHeader | OverlayDialog | PickerDialog | EmptyState | DetailsDrawer
```

**Automated & Test Gate (must pass before marking done):**
1. Run `node scripts/check-design-rules.mjs` — no new Rule 11 (contrast), Rule 8 (hover-only core action), or Rule 9 (bare `catch {}`) regressions.
2. Add at least one Vitest test proving the screen's core job completes **mouse-only** AND **keyboard-only** (plus empty, long-name, and error state where applicable).
3. Run `npx vitest run`, `compile_applet`, and `lint_applet` cleanly.

---

## 4. Step 5 — Before Handoff Checklist

Before calling a sprint done:
- **Real data stress fixture:** very long titles/project/status names (no overlap/broken alignment), **300+ rows** (smooth virtualization), **0 rows** (clear empty state + next action), and **narrow window (`1024px` / `768px`)**.
- **Cross-screen alignment:** `Issue Views`, `Projects Overview`, and `Project View` share identical `h-11` breadcrumb + `h-10` tab/toolbar positions, top-right `Filter`/`Display` popovers, and `Details (⌘I)` drawer placement.
- **2-minute newcomer check:** Can someone finish the screen's one-sentence job without hovering to hunt for buttons or reading shortcut docs?
