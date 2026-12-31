# Cadence v1.0 (Solo) — Sprint Plan & End-of-Dev Spec

**Product Scope:** Single-user, local-first, zero-server Linear-inspired issue workspace (`React 19 + TypeScript + Tailwind v4 + MobX + IndexedDB + BroadcastChannel`), hosted on AI Studio.  
**Grounding Reference:** `/docs/linear-reference.md`

---

## Sprint 1 — Input Ergonomics, Race Fixes & Canonical Shortcuts
**Goal:** Bulletproof zero-mouse table interaction and align Cadence’s Action Registry with Linear’s canonical keymap.

- [x] **Hover / Selection Race Hardening**
  - Add `inputMode: 'keyboard' | 'pointer'` on `WorkspaceStore` with a `4px` pointer-move deadzone before switching back from keyboard mode.
  - Toggle `data-input-mode="keyboard"` on the list container during `J`/`K`/`↑`/`↓` to suppress CSS `:hover` and `group-hover` dual highlights.
  - Freeze pointer hover updates whenever `editingIssueId !== null` or `hasOverlayOpen === true`.
  - Make inline property clicks on any row in `selectedIds` edit the whole selection instead of narrowing to 1 row.
- [x] **Inline Row Rename (`R`) & Issue Delete (`⌘⌫`)**
  - `R` (or hover edit button) swaps row title to a single-line `<input>` inside the `38px` row (`Enter` commits with `Z` undo, `Esc` cancels, `onBlur` protects scrolled-off drafts).
  - `⌘⌫` / `Ctrl+Backspace` deletes focused/selected issue(s) with `Z` undo.
- [x] **Canonical Shortcut Alignment**
  - `Shift+P` → Move to Project (freeing `Shift+M` for Milestones)
  - `F` → Filter menu (rebind Focus star toggle to `Shift+F`)
  - `⌘B` / `Ctrl+B` → Toggle List / Board view

**Exit Check:** Zero dual hover/cursor highlights while holding `J`/`K`; `R` renames cleanly at 60fps; `⌘⌫` + `Z` restores deleted issues cleanly.

---

## Sprint 2 — Solo Domain CRUD (Projects, Labels, Deadlines, Relations)
**Goal:** Make all core Linear solo properties and containers fully editable, persisted in IndexedDB, synced across tabs, and included in JSON backups.

- [x] **Due Dates (`Shift+D`), Estimates (`Shift+E`) & Relations**
  - Add `dueDate: number | null` with `Shift+D` picker, `⌘⇧D` clear, and overdue indicators.
  - Add `estimate: number | null` (`1, 2, 3, 5, 8`) with `Shift+E` picker.
  - Add issue relations (`blocking`, `blockedBy`, `duplicateOf` with Triage duplicate merge).
- [x] **Project Details View (`G` → `P` & Project Header)**
  - Dedicated Projects overview + per-project header: editable title, summary, status (`Planned`, `In Progress`, `Paused`, `Completed`, `Canceled`), priority (`P`→`P`), target date, **Milestones** (`Shift+M`), and live completion progress bar.
- [x] **Project & Custom Label CRUD + Sync Parity**
  - Create, rename, recolor, archive, and delete custom projects and custom labels (migrating `DEFAULT_LABELS` into `WorkspaceStore` + IndexedDB + `BroadcastChannel` + JSON snapshot).

**Exit Check:** Full CRUD works for Projects, Milestones, Custom Labels, Due Dates, and Relations; changes survive hard refresh and sync across two open tabs.

---

## Sprint 3 — Tokenized Filters (`F`), Display Options (`Shift+V`) & Manual Ordering
**Goal:** Replace static toolbar selects with Linear’s unified Views, Sorting, and Contiguous Bulk Selection engine.

- [x] **Tokenized Filter Builder (`F`) & Saved Custom Views**
  - Keyboard-driven filter popover (`is` / `is not` across Status, Priority, Project, Label, Due Date) with removable filter chips and **"Save view"** pinned to the sidebar.
- [x] **Display Options (`Shift+V`)**
  - Per-view `ViewConfig`: layout, `groupBy`, `sortBy` (`Manual`, `Priority`, `Due Date`, `Updated`, `Created`, `Title`), direction, `showCompleted`, `showEmptyGroups`, and toggleable visible row properties.
- [x] **Fractional `sortOrder` & Contiguous Bulk Selection**
  - Fractional midpoint `sortOrder` for O(1) drag-and-drop and `Alt+↑/↓` / `Alt+Shift+↑/↓` reordering in Board view or `No grouping` lists.
  - `Shift+J`/`K`, `Shift+Click`, `⌘A` / `Ctrl+A` visible selection, plus multi-row drag.

**Exit Check:** Create/save a custom filtered view, adjust `Shift+V` display options, manually reorder rows in O(1), and bulk-edit a `Shift+J` range with `Z` undo.

---

## Sprint 4 — Checklists, Quick Copy, Project Labels, Context Menu & v1.0 Ship Hardening
**Goal:** Complete writing ergonomics, scoped Project Labels, right-click context menus, retrospective bug fixes, backup safety, and verify all v1.0 End-of-Dev gates.

- [x] **Scoped Project Labels (`L` on Projects)**
  - Add `scope: 'issue' | 'project'` to `LabelDef` and `labels: string[]` to `Project` (keeping Issue labels separate from Project labels in `L`, `F` filters, and `Group by: Label`).
  - Add Issue / Project scope tabs in `Manage labels` plus `L` shortcut support on Projects overview (`G` → `P`) and Project Header.
- [x] **Right-Click Context Menu (`onContextMenu`)**
  - Adaptive, viewport-clamped context menu for Issue rows & Board cards (Triage actions, Properties, Editing/Relations, Manual Reorder, Quick Copy, Delete) that preserves native text menus inside inputs and supports bulk multi-select (`selectedIds`).
  - Context menus for Project rows (`G` → `P`) and Sidebar Saved Views (`Rename`, `Duplicate`, `Delete`).
- [x] **Interactive `- [ ]` Checklists & Clickable URLs**
  - Interactive markdown task checkboxes and clickable external links inside issue descriptions and personal notes.
- [x] **Quick-Copy Actions & Detail Shortcuts**
  - Quick-copy actions (`⌘.` Issue ID, `⌘⇧.` git branch slug, `⌘⇧,` `#issue=ENG-104` deep link with hash-open support).
  - Bind `E` (focus description) and `⌘⇧O` (quick-add sub-issue).
- [x] **Retrospective Bug Fixes, DB Migration & Strict JSON Validation**
  - Support inline `R` rename inside `BoardCard`; handle `sortBy !== 'manual'` cleanly during intra-column drag / `Alt+↑/↓`; protect Project/Milestone/Label/CustomView deletes with undo or confirmation; prune orphaned filter rules on Project/Label delete.
  - Versioned IndexedDB v2 schema migration + strict JSON Export/Import validation (preserving exact empty `[]` collections on round-trip).
- [x] **Full v1.0 Verification** (`tsc --noEmit`, `vite build`, zero-mouse end-to-end flow; ready for AI Studio Publish).

---

## Determinate End of Dev (v1.0 Ship Gate)

Development for **Cadence v1.0 (Solo)** is **complete** once all four gates pass:

1. **Strict Scope Freeze:** Single-user, local-only only. No server sync, auth, team assignees, Cycles, or external webhooks in v1.0.
2. **Full Solo CRUD + Round-Trip Portability:** Issues, Sub-issues, Projects (with Details/Milestones), Custom Labels, Deadlines, and Custom Views support Create/Edit/Delete, persist in IndexedDB, and **Export → Clear → Import JSON** restores 100% of state identically.
3. **Zero-Mouse & Zero-Race Verification:** Triage, `R` inline rename, `Shift+P`/`D`/`L`/`S` bulk edits, `F` filtering, `⌘B` board drag, and `Z` undo work with **zero mouse dependency**, **zero dual hover/cursor highlights**, and `<16ms` optimistic mutations across 1,000+ issues.
4. **Clean Build & Live Host:** `tsc --noEmit` and `vite build` pass with zero errors, and the app is published live via AI Studio Publish.

---

**Next Up (Post-1.0):** See [`/docs/roadmap-v1.1.md`](./roadmap-v1.1.md) for the documented v1.1 plan covering **Tier 1–3 Visual Polish** and **Sub-Issue Nesting & Parent Linking**.
