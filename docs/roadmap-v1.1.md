# Cadence v1.1 (Solo) — Post-1.0 Visual Polish & Sub-Issue Nesting Spec

**Prerequisite:** Cadence v1.0 (Solo) shipped (`/docs/roadmap.md`).  
**Scope:** Keep the zero-server, local-first, single-user architecture (`IndexedDB` + `BroadcastChannel` + `MobX`) and `<16ms` virtualized rendering budget across 1,000+ issues.

---

## Post-1.0 Sprint Sequence (Properly Scoped)

- **Pre-Sprint Gate:** Publish **Cadence v1.0** live on AI Studio (use `Export JSON` first if migrating data from preview).
- **Sprint 5 (`v1.1a`) — Tier 1 Visual Craft & Detail Ergonomics:** High-impact surface elevation, row/card focus rails, micro-transitions, and Detail inspector alignment (zero data-model risk).
- **Sprint 6 (`v1.1b`) — Sub-Issue Nesting & Parent Linking:** Dedicated sprint for hierarchy engine, virtualized nested rows, `⇧V` sub-issue modes, cycle-safe `Set parent` picker, and reorder edge cases.
- **Sprint 7 (`v1.1c`) — Prose Richness, Empty States & Ergonomics:** Inline markdown in `RichTextBody`, Triage Zero / empty-state line art, segmented project bars, plus optional `⌘\` sidebar collapse & density toggle.
- **Sprint 8 (`v1.2`, Optional) — Local-First Sync & External Access:** Add background **E2EE Cloud Vault**, **Private GitHub/Disk Sync**, or **Full-Stack `/mcp`** (per `/docs/architecture-notes-v1.2.md`) without sacrificing `<16ms` local IndexedDB speed.

---

## 1. Visual Polish Recommendations

### Tier 1 — High-Impact Craft (Recommended)
- **Row & Card Focus Precision**
  - Add a `2px` `#5E6AD2` left accent rail on the active/focused `IssueRow` and `Project` row so `J`/`K` keyboard navigation reads immediately at a glance.
  - Refine `BoardCard` hover/focus border contrast, add a subtle translucent drop-slot preview when dragging cards between columns, and standardize card metadata baseline alignment.
- **Floating Layer Elevation (`⌘K`, Pickers, Context Menu)**
  - Add a subtle inner top-edge highlight (`inset 0 1px 0 rgba(255,255,255,0.05)`) and crisp layered shadows on `CommandPalette`, `ContextualPicker`, `ContextMenu`, `FilterBuilderPopover`, `DisplayOptionsPopover`, and modals.
  - Tighten `KbdTokens` alignment and add clearer section dividers inside `CommandPalette`.
- **Snappy Micro-Interactions**
  - Add subtle `90–120ms` opacity/scale entrance transitions on menus, popovers, and modals (strictly honoring `prefers-reduced-motion: reduce`).
  - Morph quick-copy icons (`Copy` / `GitBranch` / `Link2` → `Check` for `1.2s`) in `IssueDetailPane` alongside the toast feedback.

### Tier 2 — Reading, Writing & Project Polish (Recommended)
- **Rich Prose Polish (`RichTextBody`)**
  - Extend `RichTextBody` (pure React JSX bindings, no raw HTML injection) to format inline `` `code` `` spans, **bold**, *italic*, and `- ` / `* ` unordered bullet lists alongside interactive `- [ ]` checklists and external `https?://` links.
  - Tighten the Detail View Properties inspector into an evenly aligned key-value grid with subtle hover-reveal clear controls.
- **Triage Zero & Empty States**
  - Replace plain empty-state copy across Triage, Focus, Backlog, Filtered Empty, Saved Views, and Archived Projects with minimal geometric SVG line-art icons and one-click / shortcut next actions.
- **Projects Overview & Header Polish**
  - Upgrade project progress bars into segmented indicators (`done` `#5E6AD2`, `in_progress` amber, remaining muted track) and highlight overdue counts cleanly on `ProjectsOverview` and `ProjectHeader`.

### Tier 3 — Optional Ergonomics & Themes
- **Collapsible Sidebar (`⌘\`) & Density Toggle:** Add a toggleable/collapsible sidebar rail and a **Compact (`34px`) / Comfortable (`38px`)** row density preference in `DisplayOptionsPopover`.
- **Optional Daylight Theme:** Extract surface/border hex tokens into CSS variables in `src/index.css` if a light or high-contrast theme is desired later.

---

## 2. Sub-Issue Nesting & Hierarchy Spec (Recommended for v1.1)

Cadence v1.0 already persists `IssueData.parentId`, `IssueModel.subIssues`, and `IssueModel.subIssueProgress`, plus quick sub-issue creation (`⌘⇧O`). In v1.0, sub-issues still render as flat sibling rows in the main list. v1.1 makes parent-child hierarchy first-class across List, Board, Display Options, and Pickers.

### Core UX Design
1. **Expandable Nested List Rows (`VirtualizedIssueList`)**
   - Parent rows with `subIssues.length > 0` display a clickable expand/collapse chevron (`▸` / `▾`) next to or integrated with the `done/total` sub-issue badge.
   - Keyboard support: pressing `→` (expand) / `←` (collapse) on a focused parent row toggles its nested children (stored in `collapsedParentIds` on `WorkspaceStore`).
   - Child rows render indented (`~24px` left indent with a subtle vertical hairline guide) directly beneath their parent while staying inside the virtualized flat row array (`FlatRow`) so `<16ms` scrolling and `J`/`K` navigation remain unchanged.
   - **Visual depth cap:** Cap list indentation visually at **2 levels** (`Parent → Child → Sub-child`) even if deeper `parentId` chains exist, preserving readability inside `38px` rows.
2. **Sub-Issue Display Mode in `⇧V` (`DisplayOptionsPopover`)**
   - Add `subIssueMode: 'nested' | 'flat' | 'hidden'` to `ViewDisplayConfig` (normalized safely with default `'nested'`):
     - **Nested (default):** Sub-issues nest under their parent whenever both appear in the same view/group.
     - **Flat:** Legacy v1.0 behavior—all matching issues render at top level.
     - **Parent-only (`hidden`):** Hide sub-issues from top-level list rows so only parent issues + `2/4` progress appear (useful for high-level triage/roadmapping).
3. **Cross-Group & Filtered-Parent Edge Cases (Linear Rule)**
   - **Same group or `groupBy: 'none'`:** When both parent and child match the active view/filters and belong to the same group, nest the child under its parent and omit it from the top-level list (no duplicate rows).
   - **Filtered-out parent or split groups:** When a child matches the view/group (e.g., child is `In Progress` in `Active`, or `Focused` in `Focus`, while parent is `Backlog`) and its parent is absent from that bucket, promote the child to render at top-level in that bucket with a muted `PARENT-ID ›` prefix before its title.
4. **Board View (`BoardView`)**
   - Keep Kanban cards flat (never nest cards inside cards).
   - Display a subtle `↳ ENG-102` parent reference on child `BoardCard`s alongside the existing `2/4` badge on parent cards.
5. **Attach / Detach Parent (`Set parent issue`)**
   - Add a `'parent'` `PickerMode` accessible from the Issue Context Menu, `IssueDetailPane` breadcrumb/sidebar, and `⌘K` Command Palette (optional binding `⌘⇧U` / `Set parent issue`).
   - Enforce **cycle prevention** when selecting a parent (disallow setting an issue as its own parent or setting any descendant as its parent) and support **Remove parent** with `Z` undo.
6. **Manual Reorder (`Alt+↑/↓` & Drag) Rules with Nesting**
   - When `subIssueMode === 'nested'` and `groupBy === 'none'`, reordering a top-level parent moves the parent (keeping its expanded children visually grouped beneath it); reordering a nested child stays scoped within its siblings (`parentId`), while cross-parent re-parenting uses the **Set parent** picker rather than ambiguous drag-drops.

---

## 3. Balanced Implementation Roadmap (Sprints 5–8)

### Sprint 5 (`v1.1a`) — Tier 1 Visual Craft & Detail Ergonomics
**Goal:** Deliver the biggest visual upgrade across rows, cards, floating overlays, and the Detail inspector without altering `visualOrderedIds` or storage schemas.
- [x] **Row & Card Focus Precision:** `2px` `#5E6AD2` left focus rail on `IssueRow` and `ProjectsOverview`; refined `BoardCard` hover/focus contrast, translucent drop-slot preview, and clean baseline metadata alignment.
- [x] **Floating Surface Elevation:** Inner top-edge highlight (`inset 0 1px 0 rgba(255,255,255,0.05)`) and layered shadows on `CommandPalette`, `ContextualPicker`, `ContextMenu`, `FilterBuilderPopover`, `DisplayOptionsPopover`, and modals.
- [x] **Micro-Interactions & Detail Inspector:** `90–120ms` opacity/scale overlay entrances (honoring `prefers-reduced-motion`), copy-icon `Check` morph feedback in `IssueDetailPane`, and tighter Properties key-value grid alignment.

**Exit Check:** Zero layout regressions, crisp separation across all overlays, and `60fps` scroll on 1,000+ issues.

---

### Sprint 6 (`v1.1b`) — Sub-Issue Nesting & Parent Linking
**Goal:** Make parent-child hierarchy first-class across List, Board, Display Options, and Pickers while keeping `J`/`K`/drag predictable.
- [x] **Types & Display Config:** Add `subIssueMode` (`'nested' | 'flat' | 'hidden'`) to `ViewDisplayConfig` + `normalizeViewDisplay`; add `'parent'` `PickerMode`.
- [x] **Store Hierarchy Engine:** Add `collapsedParentIds`, `toggleParentCollapsed(id)`, `setParentIssue(childIds, parentId)` (with cycle guard + `Z` undo), parent-aware `visualOrderedIds`, and scoped reorder rules.
- [x] **Virtualized Nested Rows & Keyboard:** Render `▸`/`▾` toggles, `24px` child indent (2-level visual cap) + vertical guide, `→`/`←` expand/collapse, and standalone `PARENT-ID ›` prefix when a parent is absent from the current view/group.
- [x] **Board & Parent Picker:** Add `↳ PARENT-ID` hint on `BoardCard` and **Set parent issue** (`⌘⇧U` / Context Menu / Detail breadcrumb) in `ContextualPicker`, `ContextMenu`, and `IssueDetailPane`.

**Exit Check:** Nested collapse/expand, cross-group promotion, cycle guard, and `J`/`K`/`Shift+J`/`Z` undo pass across List and Board views.

---

### Sprint 7 (`v1.1c`) — Prose Richness, Empty States & Workspace Ergonomics
**Goal:** Finish reading/writing polish, empty-state clarity, segmented project progress, and optional power-user layout toggles.
- [x] **Rich Prose (`RichTextBody`):** Safe React JSX rendering for inline `` `code` ``, **bold**, *italic*, and `- ` / `* ` bullet lists alongside `- [ ]` checklists and external links.
- [x] **Empty States & Segmented Project Bars:** Minimal geometric SVG line-art empty states (Triage Zero, Focus, Backlog, Filtered Empty, Saved Views, Archived Projects) and segmented `done` / `in_progress` bars on `ProjectsOverview` & `ProjectHeader`.
- [x] **Optional Tier 3 Ergonomics:** `⌘\` collapsible sidebar rail, **Compact (`34px`) / Comfortable (`38px`)** row density toggle in `⇧V`, and CSS theme surface tokens.

**Exit Check:** Zero raw HTML injection in prose, clean empty states across all views, and smooth density/sidebar toggling.

---

### Sprint 8 (`v1.2`, Optional) — Local-First Sync & External Access
**Goal:** Add cross-device persistence and/or external agent interoperability while preserving `<16ms` local IndexedDB speed and `Z` undo.
- [x] **Select Sync Driver:** Implement **E2EE Cloud Vault** (`Web Crypto` AES-GCM + Firebase Auth/Firestore), **Private GitHub Repo Sync** (OAuth + debounced snapshot / Git Trees API), **Local Disk Folder** (File System Access API), **Google Drive**, or **Native Cloud SQL + `/mcp`**.
- [x] **Non-Blocking Background Sync:** Debounced async push/pull, `revision`/`commit SHA` optimistic concurrency, `updatedAt` issue-level merge on offline conflicts, and optional trusted-device `CryptoKey` persistence.

**Exit Check:** Offline edits work at `<16ms` and sync/merge cleanly across two devices or browser origins without blocking UI interactions.

---

**Future Reference (v1.2+ Sync, E2EE, Git & MCP):** See [`/docs/architecture-notes-v1.2.md`](./architecture-notes-v1.2.md) for documented options and AI Studio runtime constraints.

---

## 4. Known Issues & Follow-Up Notes (Logged 2026-12-16)

- [x] **1. Nested sub-issue does not appear on list, only in Details (`IssueDetailPane` / `VirtualizedIssueList`)**
  - **Notes:**
    - `createSubIssue()` in `src/components/IssueDetailPane.tsx` now inherits the parent's non-terminal `status` and `focused` flag, `createIssue()` expands `collapsedParentIds` when `parentId` is set, `seed.ts` includes same-status `in_progress` sub-issues, and `VirtualizedIssueList.tsx` tracks `parentSignature` in its memo dependencies.
- [x] **2. Right-click context menu regression (`ContextMenu` / `VirtualizedIssueList`)**
  - **Notes:**
    - Restored `bg-[#151821] border border-white/[0.11]` on `ContextMenu.tsx`, `DisplayOptionsPopover.tsx`, and `ContextualPicker.tsx`, and added `onContextMenu` support to collapsed `Sidebar.tsx` project icons and `IssueDetailPane.tsx` sub-issue rows.
- [x] **3. Refocus on right-click & outside left-click (`ContextMenu` / row focus)**
  - **Notes:**
    - Right-clicking an item should refocus the active cursor/target onto it, and when a right-click context menu is open and the user left-clicks outside it (e.g., on another item or surface), closing the menu should allow the click/refocus to take effect on the newly clicked target.
- [x] **4. Linear-style true collapsible sub-issue nesting (`VirtualizedIssueList` / `WorkspaceStore`)**
  - **Notes:**
    - Switch from bucket-scoped, expanded-by-default nesting (`collapsedParentIds`) to Linear-style parent-scoped collapsible sub-issues (`expandedParentIds`, collapsed by default).
    - Expanding a parent (`▸/▾`, `→/←`, or `2/4` indicator) reveals its matching children directly beneath the parent row regardless of whether children differ in status/group, without duplicating those children in other group buckets when `subIssueMode === 'nested'`.
    - Preserve the `PARENT-ID ›` top-level promotion fallback when a child matches the view/filters but its parent is filtered out.

---

## 5. Next Sprint Plan (Grounded in `linear.app/docs`, Updated 2026-12-17)

### Sprint A (`v1.3a`) — Core UX & Linear Parity Pass (Before Declutter)
- [x] **Right-Click & Outside Left-Click Refocus (`ContextMenu`):**
  - Right-clicking any issue, project, or saved view immediately focuses that item as the context menu opens.
  - Left-clicking outside an open context menu dismisses it without swallowing the click/refocus onto the newly clicked target.
- [x] **Linear-Style Collapsible Sub-Issue Nesting & Detail Polish (`⇧V` + List + `IssueDetailPane`):**
  - Cross-status/cross-group collapsible nesting directly beneath visible parent rows (`expandedParentIds`, collapsed by default, no duplicate bucket rows), with clickable `done/total` progress ring + `→/←` toggle and clean `↳` child alignment.
  - Keep `PARENT-ID ›` promotion when a child matches the view/filters while its parent is excluded.
  - Add `IssueDetailPane` Sub-issues header toolbar (`▾ Sub-issues ◔ 4/5` + display/order popover + `+`): support local **"Order by"** sorting (manual, status, priority, due date) and persistent **"Always hide completed sub-issues"** toggle while keeping `done/total` counts accurate.
  - Clean sub-issue mini-row styling (no noisy `line-through` across titles/labels/dates; completed items render muted neutral date styling instead of active overdue warnings) and a quiet hairline-separated continuous canvas instead of nested bordered cards.
- [x] **2-Row Header Separation (`Issue Views` & `Projects`):**
  - Separate the top bar cleanly into a **Breadcrumb + Favorite star (`☆`)** row above a **Tabs + Toolbar strip** (`Overview | Issues` + right-aligned `Details ⌘I` on Projects; `Active | Backlog | All Issues | Saved Views` + `Filter` / `Display` / `List-Board` on Issue Views).
- [x] **De-Duplicated Project Overview & `Scope / Started / Completed` Progress (`ProjectOverviewPane` + `ProjectDetailsSidebar`):**
  - Lighten `ProjectOverviewPane` into an uncluttered Linear-style hub: Icon + Title + Summary + inline property triggers + centered `"Write first project update"` bar (when empty) + Description/Spec + lightweight `+ Milestone` action when empty (removing duplicate milestone cards from the center canvas).
  - Keep collapsible `Properties ▾`, `Milestones ▾` (active unfinished milestone highlighted, weighted progress starting at **Started** and increasing at **Completed**), `Progress ▾` (**Scope**, **Started**, **Completed** metrics + target-date tracking & breakdowns), and `Resources ▾` inside `ProjectDetailsSidebar` (`⌘I`).
- [x] **1-Level Label Groups (`Issue` & `Project` scope):**
  - Optional 1-level parent groups (`exclusive: true` single-select by default; toggleable to multi-select per group in `LabelManagerModal`).
  - Grouped `L` picker (`Group / Label` search, inline swap for exclusive groups) + clean Filter (`F`) and Group (`⇧V`) compatibility.
- [x] **Due Date Urgency Rules (`linear.app/docs`):**
  - Highlight **Due Today** (same calendar day) and **Overdue** in **Red**; highlight **Approaching / Due Soon** (within 3 days) in **Orange/Amber**; keep completed/canceled issues visually muted.
- [x] **Views, Favorites, Group `+` & Hidden-Issues Footer:**
  - Surface saved Custom Views (`Opt/Alt+V`) as 1-click top-bar tabs alongside built-in views + add **Favorites** pinning in the sidebar.
  - Add `+` quick-create button on list group headers pre-filling that group's property (`status`, `priority`, `project`, or `label`).
  - Render `N issues hidden by display options · Show options` footer whenever display settings conceal matching issues.

### Sprint A1 (`v1.3a1`) — Linear Parity Polish: Milestones, Display/Filter & View Details
**Goal:** Close the remaining UI/UX parity gaps surfaced from Linear screenshots across Project Milestones, Issue & Project Display/Filter popovers, and right-hand `Details (⌘I)` summary drawers on Issue and Projects views before moving to Sprint B declutter.

- [x] **Project Overview Milestones & Sidebar Density (`ProjectOverviewPane` + `ProjectDetailsSidebar`):**
  - Remove the duplicate top-right `View issues (N) →` button from `ProjectOverviewPane` (Row 2 `Issues` tab handles switching).
  - Restore a clean, collapsible **`Milestones`** section below `Description` in `ProjectOverviewPane` **whenever milestones exist** (keeping only `+ Milestone` when empty): expandable accordion rows (`◆` filled/purple at 100% or completed, `◇` amber outline for active, muted `◇` for upcoming), right-aligned `{N} issues · {pct}%`, inline milestone description editing inside expanded rows, and `+ Milestone` at the bottom.
  - Streamline `ProjectDetailsSidebar` `Milestones ▾` rows to a crisp single-line layout (`◆/◇` diamond status glyph + title + `{pct}% of {total}`), hover summary tooltip (`total / started / completed`), hover **`See issues` + `...`** menu (Edit, Move up/down, Complete, Delete), and a subtle **`No milestone`** filter row at the bottom.
- [x] **Display Options Parity (`DisplayOptionsPopover` for Issues & Projects):**
  - Anchor `Display` (`⇧V`) cleanly as a crisp top-right popover (no heavy full-screen dim wall) with a **`Reset`** footer button to restore default display config.
  - On **Issue Views**, add `Show triage issues` toggle, `Sub-grouping` / `Nested sub-issues` mode clarity, and clean property toggle chips (`ID`, `Priority`, `Status`, `Project`, `Milestone`, `Due date`, `Labels`, `Updated`).
  - Add **Projects View Display (`⇧V`)**: support **List / Board**, **Grouping** by `Status`, `Priority`, `Health`, **`Label group`** (pick a Project Label Group, e.g., `Business Unit`), or `No grouping`, **Ordering** (`Manual`, `Status`, `Priority`, `Target date`, `Name`), `Show archived/closed projects`, `Show empty groups`, toggleable display properties (`Milestones`, `Summary`, `Priority`, `Status`, `Health`, `Target date`, `Issues`, `Labels`), and group header `+` quick-create project pre-fill.
- [x] **Filter Builder Parity & Saved Project Views (`FilterBuilderPopover` + `App.tsx`):**
  - Anchor `Filter` (`F`) as a clean top-right popover menu (preserving full keyboard `F` + `Tab` + `Arrow` + `Enter` speed).
  - Support **Projects View Filtering** (`Status`, `Priority`, `Health`, `Labels` / Project Label Groups, `Dates`, `Milestones`, `Archived`, and summary search) + tokenized filter strip + **`Save view`** to pin custom **Project Views** as 1-click Row 2 tabs in `ProjectsOverview` (e.g., `All projects | In Progress | Per BU`).
- [x] **View-Level Right `Details (⌘I)` Summary Drawers (`Issue Views` & `Projects Overview`):**
  - Extend the `Details (⌘I)` toggle button and collapsible right inspector drawer (`w-[288px]`) to **Issue Views** and **Projects Overview** (matching single-project `Details`):
    - **Issue Views `Details`:** Live rollup of visible/filtered issues across **`Labels` | `Priorities` | `Projects` | `Statuses`** tabs (clickable rows to quick-filter).
    - **Projects Overview `Details`:** Portfolio rollup of visible projects across **`Health` | `Statuses` | `Priorities` | `Labels`** tabs (e.g., `No updates  11`, `At risk  1`, `On track  2`, clickable to quick-filter).
- [x] **Shared `DetailsDrawer` & `OverlayPopover` Shell Primitives:**
  - Extract reusable `DetailsDrawer` (`w-[288px]` collapsible right inspector) and `OverlayPopover` (top-right anchored popover with transparent click-away and optional footer slot) so Project, Issue, and Projects views share identical chrome and dismiss behavior.
- [x] **Step 5 Stress & Dual-Path Verification (`src/test/sprintA1_parity.test.tsx`):**
  - Add automated stress and dual-path coverage for long names, 300+ rows, 0 rows, narrow viewports, and completing core Sprint A1 flows mouse-only and keyboard-only.
- [x] **Readability Floor — WCAG AA ≥ 4.5:1 *(Design Rule 11, highest priority)*:**
  - Replace sub-AA normal-size muted text (`text-zinc-500` at 3.67–4.05:1, `text-zinc-600` at 2.29–2.53:1, `text-zinc-700` at 1.70–1.87:1) with AA-passing muted tokens (≥4.5:1 across `#0b0c0f` / `#111318` / `#13161e` / `#151821`), and use `#7c86e8`+ whenever the `#5e6ad2` accent renders as text.
- [x] **Visible Path — Eliminate Hover-Only Core Actions *(Design Rule 8, highest priority)*:**
  - Replace `opacity-0` hover-only reveals (`group-hover:opacity-100` / `cadence-hover-reveal`) on core controls—row rename/edit, group `+`, description `Edit`, milestone actions, status `Set default`, sidebar pin/delete, and detail clear buttons—with subtle always-visible resting controls or a visible `...` menu.
- [x] **Optimistic Error Toast & Rollback *(Design Rule 9 / Audit `P-021`)*:**
  - Surface IndexedDB write failures in `src/store/db.ts` instead of swallowing them in empty `catch {}` blocks; show a clear error toast and roll back failed optimistic mutations.

### Sprint A1.5 (`v1.3a-status`) — Custom Workflow Statuses (`Category + Custom States`)
**Goal:** Replace hardcoded 6-status limits with Linear's category-backed `WorkflowStateDef` model before Templates so simple tasks and multi-stage pipelines (e.g., `Sourced`, `Interview`, `Test`, `Decision`, `Hired`, `Rejected`, `Withdraw`) share workflow categories seamlessly.

- [x] **Category-Backed `WorkflowStateDef` Schema & Persistence (`IndexedDB` + Sync):**
  - Introduce `StatusCategory = 'triage' | 'backlog' | 'unstarted' | 'started' | 'completed' | 'canceled'` and `WorkflowStateDef` (`id`, `name`, `color`, `category`, `position`, optional `description`, `isDefault`, & `hotkey`).
  - Keep the 6 default states (`triage`, `backlog`, `todo` [Default], `in_progress`, `done`, `canceled`) as defaults for zero-migration backward compatibility with existing issues and backups.
  - Route all core logic via `category` (`Triage`, `Active = unstarted + started`, `Backlog`, `Show completed = completed + canceled`, due-date urgency muting, and weighted `Scope / Started / Completed` project progress).
- [x] **Statuses Manager in Settings (`Issues → Statuses`):**
  - Group custom statuses under the 6 category headers (`Triage`, `Backlog`, `Unstarted`, `Started`, `Completed`, `Canceled`) with `+` add per category, inline rename, optional description (e.g., `Hiring-Pipeline`), live issue count (`N issues`), color swatch picker, reorder within category, **`Set as default`** state marker (`Default`), and safe delete (auto-reassign affected issues with `Z` undo).
  - Add **`Issue ordering` on status change** setting (`When an issue moves to a later status, place it: First / Last / No action`) for manual-sort lists.
- [x] **Dynamic Status Consumption Across UI:**
  - Update `StatusIcon` (rendered by `category` glyph + custom state `color`), `ContextualPicker` (`S`), `VirtualizedIssueList` (`Group by Status` + sub-issue ordering), `BoardView` columns, `FilterBuilderPopover`, `QuickCreateModal` (using the `Default` status), `IssueDetailPane`, and `syncEngine.ts` to read dynamically from `workspaceStore.orderedStatuses`.

### Sprint A1.75 (`v1.3a-ux`) — Interaction Foundations *(Before Templates)*
**Goal:** Lock down the shared searchable picker, consistent dialog shortcuts, and right-click menu boundaries once so Sprint A2 (`Templates`) inherits them instead of retrofitting new modals and pickers later.

- [x] **Better picker dialogs with search:** Standardize a searchable picker dialog/popover (e.g., picking a project, milestone, label, or template for an issue) so all selection flows share fast keyboard search.
- [x] **Context-aware dialog shortcuts:** Support consistent shortcuts inside creation/edit dialogs (e.g., New Issue, New Project, and upcoming Templates) that reuse the same relevant key based on context.
- [x] **Right-click handling outside the table (`Sidebar`, chrome, etc.):** Audit where custom right-click menus should apply vs. where right-click should be disabled or left to default browser behavior, locking down the surface before adding `"Save as template"` menu items.

### Sprint A2 (`v1.3a2`) — Issue & Project Templates
**Goal:** Add Linear-style reusable Issue and Project templates (grounded in single-user Solo Cadence workflows), reusing the searchable picker, dialog shortcut rules, and context-menu boundaries from Sprint A1.75.

- [x] **Template Data Model & Persistence (`IndexedDB` + Backup/Sync):**
  - Add `IssueTemplate` (name, description/checklist body, default title prefix, status, priority, projectId, labels, estimate, plus optional child **sub-issue stubs**) and `ProjectTemplate` (name, summary, overview spec, color, default status, priority, labels, default **milestones**, and starter **issue stubs**).
  - Persist templates in `IndexedDB` (`cadence_solo_v1`), broadcast via `BroadcastChannel`, and include in JSON Export/Import + Encrypted Vault/Folder sync.
- [x] **Create & Manage Templates + `"Save as template"`:**
  - Add a **Templates** manager accessible from Sidebar / `⌘K` Command Palette (`Issue templates` & `Project templates` tabs) to create, edit, duplicate, or delete templates.
  - Add **"Save as template"** action on any existing Issue (`IssueDetailPane` / Context Menu) and Project (`ProjectOverviewPane` / `ProjectDetailsSidebar` / Context Menu) to capture its current structure & sub-issues/milestones in one click.
- [x] **Apply Templates in Creation Flows:**
  - Add a searchable template selector inside `QuickCreateModal` (`C` / `+ New issue`) and `CreateProjectModal` (`New project`), plus instant `"New issue from template..."` / `"New project from template..."` commands in `⌘K`.

### Sprint A2.1 (`v1.3a-ux2`) — Split-Pane Picker Preview & Template Parity
**Goal:** Finish in-flight picker and template interactions cleanly with zero schema or layout churn, establishing the upgraded `SearchablePicker` for every downstream sprint.

- [x] **Split-Pane Preview on Rich Pickers (`SearchablePicker` + `ContextualPicker`):**
  - Add an optional `renderPreview?: (item) => ReactNode` right-hand preview pane + top context chip (`ENG-142 · Title`) + bottom shortcut footer (`↵ Apply`, `⌥↵` secondary action where useful, `Esc Close`) to `SearchablePicker` and `ContextualPicker`.
  - Enable split-pane preview **only** for rich entities (keep atomic pickers—Status, Priority, Estimate, Due date, Labels—compact single-column):
    - **Project (`⇧P`):** status, priority, health, target date, progress (`done/total`), labels, summary.
    - **Templates (`New from template...` / `T`):** default properties, description snippet, sub-issue stubs or milestones + starter issues.
    - **Parent / Relation / Duplicate issues:** status, priority, project, milestone, due date, description snippet.
    - **Milestone (`⇧M`):** target date, progress `%`, issue count, description.
- [x] **Mac `Option+<key>` Shortcut Fix (`e.code` matching):**
  - Match `e.code` (`KeyS`, `KeyP`, `KeyM`, `KeyL`, `KeyT`, `KeyF`) in `QuickCreateModal` and `CreateProjectModal` so `⌥+<key>` shortcuts work reliably on macOS (where Option produces characters like `ß`, `π`, `†`, `¬`).
- [x] **Outside Right-Click Dismiss (`ContextMenu`):**
  - Ensure right-clicking blank app chrome (Sidebar, headers, toolbars) closes an already-open `ContextMenu` instead of being skipped by `if (e.defaultPrevented) return`.
- [x] **`TemplatesManagerModal` Picker & Shortcut Parity:**
  - Replace native `<select>` dropdowns in `TemplatesManagerModal` (status, priority, project, estimate) with `SearchablePicker` and add matching context-aware dialog shortcuts.
- [x] **Minor Dialog & Overlay Wiring:**
  - [x] Wire `⇧D` (due date) and `⇧E` (estimate) shortcuts inside `QuickCreateModal`.
  - [x] Track the `⌘K` template picker dialog (`templatePickerMode`) in `workspaceStore` so `hasOverlayOpen` stays accurate.

### Sprint B1 (`v1.3b1`) — Shell Chrome: Unified `Settings`, Sidebar Tidy & Context Top Bar
**Goal:** Lock down the calm Linear-style frame and single `Settings` hub *before* adding new settings tabs or entities, so nothing gets retrofitted twice.

- [x] **Unified `SettingsModal` & Sidebar Footer Collapse:**
  - Consolidate the 6 sidebar footer rows (`Issue statuses`, `Manage labels`, `Templates`, `Sync & Vault`, `Export JSON`, `Import JSON`) into one tabbed **`Settings`** modal (`Statuses`, `Labels`, `Templates`, `Data & Sync`).
  - Leave only **`Settings`** (with a subtle dot when folder/vault sync is connected), quiet **`Templates`**, and **`Shortcuts (?)`** at the bottom — cutting the collapsed `52px` rail from 5 footer icons to 2.
- [x] **Function-Based Sidebar Trim:**
  - Replace the full-width `Command menu...` bar with compact **`Search (⌘K)`** + **`Compose (C)`** icons next to the workspace header.
  - Trim `Workspace` nav to distinct daily views (`Triage`, `Focus`, `Issues` [landing on Active, switching `Backlog` / `All` via Row 2 tabs], `Projects`).
  - Show **`Views`** only when saved views exist (matching `Favorites`), drop the permanent `"Save current view..."` placeholder row, and move saved-view `Trash2` to context menu / `⋯`.
  - Show counts **only where they mean action** (`Triage`, `Focus`), keeping `All` / `Projects` quiet.
- [x] **Context-Aware Ghost Top Bar (`App.tsx` + `ProjectsOverview.tsx`):**
  - Switch Row 1 top-right to a quiet ghost button: **`+ New issue`** on issue views, **`+ New project`** on Projects Overview (removing the duplicate `New project` button from Row 2), and **`N / M ↑ ↓`** stepping on Issue Detail.
  - Make Row 2 right toolbar compact icon-only (`Filter`, `Display`, `Details`) and tuck `List / Board` inside `Display (⇧V)` (keeping clear accessible labels).
- [x] **Visual Hierarchy Pass *(Design Rules 1–3)*:**
  - Darken outer frame/sidebar slightly below a lifted rounded content canvas so chrome separates from content with fewer `border-b`/`border-r` hairlines.
  - Quiet non-status palette colors (labels/projects) so status and priority carry primary chromatic meaning.
  - Slim `ProjectHeader` on the `Issues` tab down to a compact progress/milestone filter strip and `All projects` link.

### Sprint B2 (`v1.3b2`) — Shared Primitives & `workspaceStore` Modularization
**Goal:** Shrink duplicated UI helpers and split the monolithic store right before the next schema additions (`ProjectStatusDef` and `Initiatives`).

- [x] **Consolidate Shared UI Primitives:** Extract shared `toDateInputValue`, segmented progress bar, and color swatch picker helpers across project, issue, and settings components.
- [x] **Modularize `workspaceStore.ts`:** Extract pure filtering/sorting/grouping selectors, hierarchy tree builders, and project/milestone mutation helpers into focused modules while keeping `WorkspaceStore` as the clean MobX facade.

### Sprint C1 (`v1.3c`) — Custom Project Statuses (`ProjectStatusDef`)
**Goal:** Mirror Sprint A1.5's category-backed workflow model for Projects, dropping straight into the new `Settings → Statuses` hub and modular store.

- [x] **Category-Backed `ProjectStatusDef` Schema & Sync:**
  - Replace the hardcoded 5-state `ProjectStatus` union with `ProjectStatusCategory = 'backlog' | 'planned' | 'started' | 'paused' | 'completed' | 'canceled'` + `ProjectStatusDef`, keeping the 5 default IDs (`planned`, `in_progress`, `paused`, `completed`, `canceled`) for zero-migration backward compatibility.
  - Persist `projectStatuses` in `IndexedDB` + JSON backup + folder/vault sync + `Z` undo.
- [x] **`Projects → Statuses` Tab & Dynamic Consumers:**
  - Add a **`Projects`** tab inside `Settings → Statuses` (reusing the shared swatch picker + `StatusManagerModal` UI).
  - Switch all 13 consumers (`src/types/issue.ts`, `seed.ts`, `workspaceStore.ts`, `Icons.tsx`, `ContextualPicker.tsx`, `FilterBuilderPopover.tsx`, `ProjectsOverview.tsx`, `ProjectsViewDetailsDrawer.tsx`, `ProjectHeader.tsx`, `ProjectOverviewPane.tsx`, `ProjectDetailsSidebar.tsx`, `CreateProjectModal.tsx`, `TemplatesManagerModal.tsx`) to read from `workspaceStore.orderedProjectStatuses`.

### Sprint C2 (`v1.3d`, Planned — Ordered) — Domains (Solo Scoped Workspaces)
**Goal:** Introduce mandatory `Domain` ownership on Issues & Projects so distinct areas of solo work get their own ID prefixes, domain-scoped issue/project labels, and category-backed issue statuses (while keeping **Project statuses workspace-wide**).

#### Sprint C2.1 (`v1.3d1`) — Schema, Decoupled Identifiers & Safe Migration *(Up Next)*
- [ ] **`DomainDef` & Scoped Fields:** Add `DomainDef` (`id`, `name`, `key`, `color`, `position`, `description?`, `isDefault?`, `nextIssueNumber`, `updatedAt`) and `domainId` across `IssueData`, `Project`, `WorkflowStateDef`, `LabelDef`/`LabelGroupDef` (nullable = Workspace-shared), `IssueTemplate`/`ProjectTemplate` (optional), and `CustomView`/`SavedProjectView` (optional).
- [ ] **Decoupled Identifiers:** Store `identifier` (e.g., `OPS-12`, `HIR-4`) + `previousIdentifiers?: string[]` separately from immutable internal `id` so moves and prefix renames never break `parentId`, blockers, duplicates, undo, or sync.
- [ ] **Persistence, Sync & Zero-Breakage Migration:** Bump `IndexedDB` snapshot support, JSON Export/Import, and sync merge; auto-migrate legacy data into 1 default domain (`General`, key `ENG`) with existing labels staying Workspace-shared (`domainId: null`).

#### Sprint C2.2 (`v1.3d2`) — `Settings → Domains` & Scoped Managers
- [ ] **`Settings → Domains` Tab:** Create, edit (name, unique 2–5 char `key`, color, description), reorder, `Set as default`, and enforce **minimum 1 domain** (`domains.length <= 1` disables delete).
- [ ] **Safe Reassign & Delete Flow:** Instant delete + `Z` undo if empty; **Reassign & Delete** dialog if populated (moves issues/projects, auto-maps statuses by canonical `category`, lets user promote or move domain-scoped labels, shifts `isDefault` if needed, supports `Z` undo).
- [ ] **Scoped `Labels` & Issue `Statuses` Tabs:** Add domain scope filter (`All / Shared / <Domain>`) in `LabelManagerModal` (both `Issues` and `Projects` tabs, enforcing label-group domain consistency) and in `StatusManagerModal` **Issues** tab only (`Projects` stays workspace-wide).

#### Sprint C2.3 (`v1.3d3`) — Navigation, Creation, Pickers & Move Flows
- [ ] **Sidebar & Unified Daily Views:** Add collapsible per-domain sidebar sections (`Domain → Issues / Projects`) while keeping `Triage` unified across all domains (`Focus` was removed earlier).
- [ ] **Context-Aware Creation & Scoped Pickers:** Mandatory `domainId` pre-filled from active view/project in `QuickCreateModal` and `CreateProjectModal`; filter `L` / `S` / `F` / `⇧V` by active domain. Cross-domain `Group by Status` groups by canonical **category** (or `Domain`); single-domain shows exact custom states.
- [ ] **Cross-Domain Move & Links:** Add **Move to domain** (`ContextMenu`, `IssueDetailPane`, `ProjectDetailsSidebar`, `⌘K`) via split-pane `SearchablePicker`. Keep cross-domain parent/blocker/duplicate links intact (show prefix/color in pickers), auto-map status by `category`, strip incompatible domain-only labels (`Z` undo), and optionally offer to move a project's issues when moving the project.

#### Sprint C2.4 (`v1.3d4`) — Templates, Saved Views & Parity Tests
- [ ] **Domain-Aware Templates:** Filter/default templates by optional `domainId`; applying across domains maps `status` by canonical `category` and skips incompatible domain-only labels.
- [ ] **Saved Views, `Details` Rollups & Tests:** Graceful fallback if a saved view's domain is deleted, domain rollup inside `Details` drawer, and regression tests covering migration, min-1 delete/reassign, label scoping, identifier aliases, and cross-domain moves.

### Brand Note & UI Polish Pass (`v1.3p`, Can Run Anytime)
**Brand Idea — `Six`:**
- [ ] **Rename visible brand `Cadence` → `Six`** *(pending confirmation)*: Replace Sidebar wordmark, Login wordmark, & custom geometric mark (subtle 6-node/hex mark echoing the 6 workflow categories) + `index.html` `<title>` / `og:title` and user-facing copy (e.g., error notices).
- [ ] **Preserve data compatibility:** Keep internal IndexedDB key (`cadence_solo_v1`), `localStorage` prefixes, and `.cadence-vault.json` reader compatible so existing local workspaces and backups load without migration friction.

**Ordered UI Polish Phases:**
- [x] **Phase 1 — Atmosphere, Typography & Header Calm *(from screenshot audit)*:**
  - Shift from cool blue-black (`#0B0C0F` / `#101217`) to slightly warmer neutral charcoal (e.g., `#0E0E10` frame → `#141416` canvas) and remove leftover `#0B0C0F` / `#0E1015` patches inside the lifted canvas (`BoardView`, `VirtualizedIssueList` sticky headers & hidden footer, `ProjectHeader`, `DetailsDrawer`, `IssueDetailPane`), routing hexes through CSS variables in `src/index.css`.
  - Switch UI sans from `Plus Jakarta Sans` to sharper neutral grotesque (`Inter` / system SF Pro); bump Row 2 tabs from `11px` → `12px` to match the header; soften double Row 1/Row 2 borders and replace the heavy boxed active tab with a quiet tonal fill or underline.
  - Add a subtle leading view icon beside the Row 1 breadcrumb title (`Active Issues`) and tighten spacing between title, `tabular-nums` count, and favorite `☆`.
  - Soften empty states: place at optical center (`~40%` height), replace loud solid indigo `+ New issue` CTA with a quiet tonal button matching Row 1, and use calmer monochrome line art.
- [x] **Phase 2 — Entity Icons & Full Color Picker (`Projects` & future `Domains`):**
  - Add optional `icon?: string | null` (curated searchable icon name from `lucide-react` or emoji) alongside `color` on `Project` (and `DomainDef` in Sprint C2).
  - Render a soft tinted rounded-square icon badge (matching `Hiring - Data Governance` reference) instead of plain color dots on project headers, overview, sidebar favorites, and pickers.
  - Build a shared **Icon & Color Picker** popover (`Icons | Emojis` tabs, searchable icon grid, preset swatches + optional HEX/hue-saturation picker) for Projects, Domains, and Labels.
- [x] **Phase 3 — Progressive `Started` Pie Glyphs & Status Color Popover *(verified against reference)*:**
  - **Only `started` auto-varies its icon:** Compute each `started` state's pie-wedge fill dynamically from its index among `n` states in `started` (`n === 1` → `0.5`; `n > 1` → evenly spaced `~16%` to `~84%`, e.g. `5` states yield `In Progress` ~`16%`, `Sourced` ~`33%`, `Interview` `50%`, `Test` ~`67%`, `Decision` ~`84%`). Reordering inside `started` auto-updates the wedges.
  - All other categories (`triage`, `backlog`, `unstarted`, `completed`, `canceled`) keep **one fixed glyph** per category.
  - **Status color picker popover:** Clicking a status icon badge in `Settings → Statuses` opens the compact pill popover with 9 preset swatches + `|` divider + rainbow custom color wheel (no separate custom icon picker on statuses).
  - Refine `triage` glyph to a crisp filled amber badge (with subtle double-arrow or dot), add optional muted slash-circle variant for `Duplicate`, and surface `hotkey` (`0–9`) right-aligned in the `S` picker.
- [x] **Phase 4 — Native Controls, Focus Rings & Narrow-Viewport Check:**
  - Replace remaining native `<select>` dropdowns (`DisplayOptionsPopover`, `LabelManagerModal`, `IssueDetailPane`, `ContextualPicker`) with consistent styled menus/pickers; unify modal radii (`rounded-[10px]`), hairline border alphas (`white/[0.06]` / `[0.11]`), and resting control opacities (`opacity-60`).
  - Add consistent keyboard `:focus-visible` rings, smooth sidebar/drawer transitions, clean top-bar wrapping at narrow widths, and keep `check-design-rules.mjs --strict` at **0/0/0/0**.

### Pre-Sprint Gate — Popper–Lakatos Review (Required Before Big Sprints)
**Process:** See [`/docs/popper-lakatos-gate.md`](./popper-lakatos-gate.md) (Popper falsification → Lakatos core vs. belt → cost/risk/recurrence filter → real-user re-attack).  
**Latest Audit (2026-12-31):** [`/docs/audit-popper-lakatos-c2.md`](./audit-popper-lakatos-c2.md) — C2 built & passing (17/17 files, 108/108 tests); high-leverage audit fixes deferred for next session:
- [ ] **Fix-Now Batch (low cost, high data-loss/boundary risk):**
  - Preserve/merge `labelGroups` in `syncEngine.ts`; add `savedProjectViews` & `projectsDisplay` to `WorkspaceSnapshot`, export/import, and `replaceWorkspaceDatabase`.
  - Scope `triage` and `isDefault` uniqueness *per domain* in `mergeWorkspaceSnapshots`.
  - Fix `deleteDomain` flush order (issues before `workflowStates`), persist/undo `savedProjectViews`, and clear/reassign dangling `domainId` on `issueTemplates`/`projectTemplates`.
  - Fix `resolveIssueByKey` precedence (`identifier` → `id` → `previousIdentifiers`).
  - Enforce domain checks in `patchIssues` (cross-domain status/project), `toggleLabelOnIssues`, and `CreateProjectModal.applyTemplate`.
- [ ] **Deferred Until Recurrence / Multi-Device Need:** transactional multi-store IDB writes, delta-based undo/redo, tombstone sync & Vault-only split, DAG cycle checks, and Auth vs. Offline core decision.

### Sprint P (`v1.4`, Planned — After C2 & Audit Fix-Now Batch) — Declarative Entity-Primitive Plugins
**Goal:** Support non-work persistent primitives (e.g., `Person`, `Organization`, `Vendor`, `Asset`) as **data-only `.cadence-plugin.json` manifests** stored outside `src/`—keeping core Issues/Projects pure Linear while remaining safe, removable, and ready for multi-user/MCP. *(Full spec & security model: `/docs/plugin-architecture.md`.)*

#### Sprint P1 (`v1.4a`) — Generic Storage, Manifest Validator & Reference Manifest
- [ ] **One-Time IndexedDB Bump (`DB_VERSION` `2 → 3`):** Add `installedPlugins`, `entityRecords` (with `propertyUpdatedAt` per-field LWW timestamps), and `entityLinks` stores with zero future DB migrations required per plugin. Keep `IssueData` and `Project` untouched.
- [ ] **Strict Validator & Security Baseline (`src/store/pluginStore.ts`):** Validate `manifestVersion`, regex IDs/keys (block `__proto__`, `constructor`, `prototype`), size/field/option caps (`≤64 KB`, no raw regexes), reserved namespaces (`core.*`, `builtin.*`), safe `lucide` icons, and `https?://` / `mailto:` URL rules.
- [ ] **Sync, Backup & Undo Plumbing:** Add additive `SyncMessage` (`BroadcastChannel`) verbs, optional `WorkspaceSnapshot` fields (preserving `version: 1 | 2` compatibility), `UndoEntry` link/record snapshots, and pre-indexed reactive `Map` lookups (`linksBySource`, `linksByTarget`). Bundle `local.people` as an opt-in reference manifest.

#### Sprint P2 (`v1.4b`) — Generic Entity Views, Linking & `Settings → Plugins`
- [ ] **Generic Entity UI Shells:** Reuse Cadence chrome for `EntityListView` (virtualized `34px`/`38px`, `J/K`, `Search`, `Display ⇧V`), `EntityDetailPane` (`RichTextBody` notes + live bidirectional **Backlinks**), and a single quiet sidebar section for enabled `showInSidebar` primitives.
- [ ] **Linking from Core Work Items:** Add one compact **`Linked`** section inside `IssueDetailPane` and `ProjectDetailsSidebar` backed by split-pane `SearchablePicker` (gracefully hiding disabled/orphan edges).
- [ ] **`Settings → Plugins` Lifecycle & Cache Wipe:** Import/paste `.cadence-plugin.json` with explicit **install/upgrade diff preview**, soft **Disable** (reversible, preserves data), footprint counter, **Export archive**, **Keep dormant**, and **Purge completely** (including bidirectional links). Wire `SignOutOptions.clearLocalCache` for PII-bearing devices.

#### Sprint P3 (`v1.4c`) — Cross-Domain Scoping, Upgrades & Security Tests
- [ ] **Domain Integration & `link:` Filters:** Support `scope: 'workspace' | 'domain'`, handle domain-scoped entity records during Domain delete/move (`Sprint C2`), and add namespaced `link:<pluginId>:<relationKey>` filter tokens.
- [ ] **Upgrade Safety & Tests:** Preserve removed/type-changed fields under `_unmapped`, add optional pinned SHA-256 verification spec for future remote registries, and write regression tests covering validation, XSS/URL blocking, prototype pollution rejection, soft disable, purge cascades, `Z` undo, and `<16ms` link joins.

### Sprint D (`v1.5`, Postponed) — Initiatives & Sidebar Customization
**Goal:** Optional portfolio grouping and customization, deferred until `Domains` (`Sprint C2`) and `Plugins` (`Sprint P`) land.

- [ ] **Lightweight `Initiative` Model & Persistence:**
  - Add `Initiative` (`id`, `name`, `summary`, `description`, `status`, `color`, `targetDate`, `owner`, `projectIds` / `project.initiativeId`) with JSON Export/Import and folder/vault sync.
- [ ] **Initiatives UI & Rollups:**
  - Reuse `ProjectOverviewPane`, `DetailsDrawer`, and split-pane `SearchablePicker` to link projects, display portfolio progress/health rollups across linked projects (no nested sub-initiatives or extra roadmaps), and add `Initiatives` filtering + `⌘K` actions.
- [x] **Optional `Entity` / `Customer` Object *(superseded by Sprint P)*:**
  - Modeled generically via declarative `.cadence-plugin.json` manifests (`Organization`, `Customer`, `Person`) in **Sprint P** rather than hardcoded core tables.
- [ ] **Customize Sidebar *(in `Settings`)*:**
  - Let users show/hide optional sidebar sections (`Favorites`, `Views`, `Backlog`, `All Issues`, `Initiatives`, enabled Plugins) and reorder Favorites.

### Sprint E (`v2.0`, Far Horizon) — `/mcp` Server Plug, BYOK AI & Multi-User Hardening
**Goal:** Ship a real remote/local MCP server endpoint and multi-user-ready backend gates respecting `Domains`, declarative `Plugins`, and owner/member RBAC (per `/docs/architecture-notes-v1.2.md` and `/docs/multi-user-sync-architecture.md`).

- [x] **Solo Login Page & Auth Gate *(shipped early, local IndexedDB kept)*:**
  - Split-layout Google sign-in screen gated to verified owner (`gsutawirya@gmail.com`) via Firebase Auth + deployed multi-user-ready Firestore identity/workspace rules (`users/{uid}/private/info`, `workspaces/{workspaceId}`, `members/{uid}`, `admins/{uid}`), subtle disabled invite hint, and Sidebar account row + sign-out.
- [ ] **Proper MCP Server Plug (`/mcp`):**
  - Upgrade from zero-server browser storage to a backed full-stack API (`Express` + hosted DB / synced store) exposing a spec-compliant **Model Context Protocol (MCP)** endpoint (`/mcp`, streamable HTTP / SSE) protected by **least-privilege scoped, revocable API tokens** generated in `Settings`.
  - Expose core tools (`list_domains`, `list_issues`, `create_issue`, `update_issue`, `move_issue_domain`, `list_projects`, `update_project`, `add_note`) **plus** generic Sprint P entity tools (`list_entity_types`, `query_entities`, `upsert_entity`, `link_entities`).
- [ ] **Multi-User Plugin & Sync Hardening:**
  - Admin-only plugin install/upgrade/remove checks, authoritative server manifest validation of `entityRecords.properties`, per-field LWW delta sync (`plugin.install`, `entity.patch`, `link.upsert/delete`), strict `entityRecords` ≠ RBAC boundary, and optional GDPR snapshot scrubbing / crypto-shredding.
- [ ] **Optional BYOK AI-Native Chat *(reusing the `/mcp` tool layer)*:**
  - Plug-in user-supplied model/endpoint key (zero LLM margin risk, privacy-preserving) with automatic context from the open issue, project, entity, or selection.
  - Batch action preview/approval with single-entry **`Z` undo** so bulk triage or meeting-dump → milestones/issues flows stay safe and reversible.
  - Open-format companion: keep plain Markdown+YAML directory export + optional `.six-vault.json` E2EE archive as the free zero-lock-in foundation.
- [ ] **Agent Skills & Conventions Pack *(for MCP & native AI)*:**
  - Ship machine-readable guidance so any connected model immediately follows workspace rules (`Domains`, decoupled `identifier`, 6 canonical categories, domain-scoped labels, declarative plugins, batch-safe edits, and note/template conventions) via:
    - **Hosted / exported `llms.txt` + `SKILL.md`** at the root of the app/site and inside every exported workspace folder.
    - **MCP Resources & Prompts** served directly by `/mcp` (plus optional **npm/CLI package**, e.g. `npx @six/mcp` / skills installer, for local agents).



