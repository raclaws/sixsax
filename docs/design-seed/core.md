# Design Seed — Core (Web-Only, Stack-Free, Domain-Agnostic)

Reproducibility model inspired by SAP Fiori: **standard floorplans** + **standard patterns** + **three levels of freedom**, so any builder on the web can produce screens that differ in detail yet look, behave, and hold up like one product.

- **Scope:** Web apps with keyboard and pointer input. (Native mobile is out of scope.)
- **Domain test:** If a rule would change in another product, it belongs in a **Profile** (`profile.*.md`).
- **Stack test:** If a rule names a browser API, framework, or utility class, it belongs in **Optional Web Implementation Notes** at the end—not in Core.
- **Modifier notation:** `Mod` = `Cmd` on macOS, `Ctrl` elsewhere. `Alt` = `Option` on macOS, `Alt` elsewhere.

---

## 1. Generic Nouns

| Core Noun | Meaning |
| :--- | :--- |
| **Item** | Atomic record representing one unit of work or entry. |
| **Container** | Optional bounded grouping that holds Items and aggregates progress. |
| **Checkpoint** | Ordered or dated marker inside a Container. |
| **Facet** | Orthogonal tag attached to Items or Containers, optionally grouped. |
| **State** | Workflow step belonging to one canonical State Category. |
| **Relation** | Hierarchical (parent/child) or peer link between Items. |
| **Property** | Direct scalar or Facet value owned by the record itself. |
| **View** | Saved query slice (`Filter + Group + Sort + Display + Layout`). |
| **Display ID** | Human-facing mutable identifier, decoupled from immutable internal ID. |

---

## 2. Three Levels of Freedom

| Level | Covers | Examples |
| :--- | :--- | :--- |
| **Fixed** *(never varies)* | Tokens contract, interaction grammar, state safety, acceptance checks | Semantic tokens, single Action Registry, `Mod+K` / chords / `Alt+1–9` / remappable single-key verbs, layered `Esc`, Direct-vs-Linked click rule, outside-press menu dismissal, optimistic updates + Undo Stack, input-mode hover suppression, decoupled Display IDs |
| **Patterned** *(chosen from catalog)* | Floorplans and standard controls composed in fixed anatomy | App Shell, View Tab Bar, Collection List, Collection Board, Object Detail, Anchored Picker, Context Menu, Filter Strip, Bulk Action Bar, Toast, Empty State |
| **Free** *(builder decides)* | Brand expression and implementation internals | Microcopy wording, illustration style, icon/emoji pool, framework, state library, folder layout, rendering/virtualization strategy |

---

## 3. Fixed Contracts

1. **Default feel:** **Calm, scannable** rows (`--row-height-default`); higher density is opt-in via **Compact mode** (`--row-height-compact`).
2. **Single Action Registry:** Command menu (`Mod+K`), single-key verbs, two-key chords, view-tab shortcuts (`Alt+1–9`), and right-click context menus all execute from—and display active bindings from—one registry.
3. **Shortcut safety & customizability:**
   - Single-key shortcuts **never fire** inside editable text inputs or while an overlay claims keyboard focus.
   - Provide a workspace preference to **disable single-key shortcuts** globally (keeping `Mod+`, chords, and command menu active).
   - Provide **per-action remapping** with conflict warning and reset-to-defaults; every visible keycap badge reads the active binding.
   - Positional shortcuts (`Alt+1–9`) must survive alternate/non-ASCII keyboard layouts.
4. **Navigation model:** Primary destinations live in the sidebar and `G → <key>` chords (defined in the Profile). View slices inside a Collection are switched via **`Alt+1–9`**—never duplicated as extra chords.
5. **Direct vs. Linked click rule:**
   - **Direct Property** (owned by the row): clicking opens an inline **Anchored Picker**.
   - **Linked Entity** (points to another record such as Container, Checkpoint, or Parent): clicking inside List/Board **navigates** to that entity's Object Detail. Reassign via **Object Detail**, **keyboard shortcut**, or **Context Menu**.
6. **Layered `Esc`:** Top overlay → blur active text input → close Object Detail → clear active selection. Each press unwinds exactly one layer.
7. **Optimistic updates & bounded Undo Stack:**
   - Apply reversible mutations immediately with no blocking spinner.
   - Maintain a **bounded LIFO Undo Stack** (default: last 50 reversible actions). `Z` (when single-key shortcuts are enabled) and `Mod+Z` (outside text inputs) always pop the most recent entry—even after its Toast dismisses.
   - Reserve confirmation dialogs for irreversible or multi-entity cascading operations.
8. **Input-mode awareness:** Track whether the user last moved via pointer or keyboard. Suppress CSS hover washes during keyboard navigation so only one focus indicator appears at a time.
9. **Decoupled identifiers:** Store an immutable internal ID separately from the mutable Display ID so renames, prefix changes, and cross-scope moves never break Relations, undo history, or saved references.
10. **Contrast & focus:** All text meets WCAG AA (≥ 4.5:1) against its surface token. Use `--accent-fill` only for fills/indicators and `--text-accent` for text. Every interactive control displays a visible keyboard focus ring.

---

## 4. Standard Floorplans
*Every screen declares one floorplan before selecting patterns.*

| Floorplan | Purpose | Standard Composition |
| :--- | :--- | :--- |
| **Collection** | Browse, filter, group, sort, and batch-act on many records | App Shell → Breadcrumb Header → View Tab Bar + Toolbar (`Search`, `Filter`, `Display`, `Details`) → Filter Strip *(if active)* → Bulk Action Bar *(if selected)* → **List** or **Board** + optional Details Drawer |
| **Object Detail** | Deep-read, write, link, and inspect one record | App Shell → Breadcrumb Header (`Back`, Display ID, prev/next, copy/actions) → Primary Scrollable Canvas (title, body, nested/linked collections, activity/notes) + Inspector Sidebar (stacked sections) |
| **Manager** | Configure workspace schema and reusable definitions | Centered Dialog or Dedicated Panel → Category Nav → Scoped Header + Add Trigger → Reorderable Row List with inline edit and safe delete/reassign guard |

---

## 5. Pattern Catalog

### 5.1 App Shell
- **Use when:** Framing every workspace view.
- **Anatomy:** (1) Collapsible left sidebar rail (brand, search trigger, compose trigger, primary nav, collapsible Favorites, Saved Views, footer utilities); (2) Main canvas surface (breadcrumb header, optional toolbar row, primary body); (3) Overlay layer above all scrollable containers.
- **Behavior:**
  - *Keyboard:* `Mod+\` collapses/expands sidebar; `Mod+K` toggles command menu from anywhere (including inside inputs); navigation chords show a subtle chord indicator until completed or timed out.
  - *Mouse:* Clicking nav switches floorplans immediately; collapsed rail keeps accessible tooltips for every icon.
  - *Loading:* Shell renders immediately with no full-screen spinner.
  - *Empty:* Hide optional sections (`Favorites`, `Saved Views`) completely when empty.
  - *Error:* Surface persistence/sync failures via non-blocking **Toast** (plus quiet indicator dot on Settings when applicable), never blanking the shell.
- **Don't:** Don't fill the sidebar with individual record lists or duplicate view tabs inside primary navigation.

### 5.2 View Tab Bar
- **Use when:** Switching saved query slices of the same Collection (`Active`, `All`, saved views).
- **Anatomy:** Horizontally scrolling bar of pill tabs (default Profile slices, then user-saved views with color mark) + trailing save-view trigger.
- **Behavior:**
  - *Keyboard:* `Alt+1–9` activates the matching tab (surviving alternate keyboard layouts).
  - *Mouse:* Click activates tab; right-clicking a saved view opens **Context Menu** (`Rename`, `Favorite`, `Delete`); hovering a tab displays a **non-clipping tooltip** (`View <label>` + `Alt <#>`) outside the scrolling bar.
  - *Loading:* Instant local switch.
  - *Empty:* Always display default slices; omit extra dividers when no saved views exist.
  - *Error:* If a saved view references a deleted entity or filter value, render surviving matches with a dismissible notice.
- **Don't:** Don't clip tooltips inside the scrolling bar; don't duplicate tab destinations as extra navigation chords.

### 5.3 Collection List (Calm, Scannable Table)
- **Use when:** Default view for scanning, nesting, reordering, and inline-editing Collections.
- **Anatomy:** Optional column header row (multi-column overviews only) → Sticky opaque group header bands (`--group-header-height`, chevron, glyph, label, count, quick-add) → Hairline-free rows (`--row-height-default` or `--row-height-compact`) ordered left→right: active edge rail, selection checkbox, priority glyph *(hidden when unset)*, tabular Display ID, state glyph *(progressive fill inside active category when configured)*, optional expand chevron, truncated primary title, right-side property pills (`--chip-height`, bare glyphs only, omitted when empty), fixed right-aligned plain-text date column (`--date-col-width`). Nested Items connect with L-shaped elbow guides.
- **Behavior:**
  - *Keyboard:* Move cursor (`J`/`K` or arrows); extend range (`Shift+J`/`K`); toggle selection (`X`); expand/collapse nested children (`←`/`→`); open Object Detail (`Enter`); reorder in manual sort (`Alt+↑`/`↓`); action verbs apply to cursor or active multi-selection.
  - *Mouse:* Click row opens Object Detail; `Shift+click` selects range; click Direct Property pill opens **Anchored Picker**; click Linked Entity pill navigates directly; drag handle reorders when manual sort is enabled; right-click opens **Context Menu**. Show checkbox on hover, focus, or active selection *(expose a visible select-mode toggle when hover is unavailable)*.
  - *Loading:* Skeleton rows matching exact row height (zero layout shift).
  - *Empty:* Render **Empty State** matched to cause (filtered-empty, truly empty, or hidden nested items).
  - *Error:* Roll back failed optimistic change and display error **Toast**.
- **Don't:** Don't draw horizontal dividers between every row; don't render placeholder labels (`"Label"`, `"Date"`, `"—"`) for empty values; don't place boxed icon badges inside dense rows; don't open edit pickers when clicking Linked Entities.

### 5.4 Collection Board
- **Use when:** Tracking Items across State columns with drag-and-drop.
- **Anatomy:** Horizontally scrolling columns (header with State glyph, label, count, quick-add) → Vertically stacked cards (optional ID + priority row when set, optional parent breadcrumb, title, sparse footer metadata with clickable Linked Entity chip, Facets, date, and child progress).
- **Behavior:**
  - *Keyboard:* Move cursor across/within columns; `Enter` opens Object Detail; action verbs edit focused card; `Mod+B` toggles List ↔ Board.
  - *Mouse:* Drag cards between/within columns with a crisp insertion line; click card opens Object Detail; click Linked Entity chip navigates directly.
  - *Loading:* Column skeletons matching card proportions.
  - *Empty:* Quiet drop zone per column; full **Empty State** if entire Collection is empty.
  - *Error:* Return card to prior column/order and show error **Toast**.
- **Don't:** Don't copy full list property density onto cards; keep metadata sparse.

### 5.5 Object Detail & Inspector Sidebar
- **Use when:** Deep-reading, authoring, linking, and reviewing one record.
- **Anatomy:**
  - *Primary canvas:* Breadcrumb bar (`Back`, Display ID, prev/next position, copy/actions) → Editable title → Editable rich/markdown body → Child/linked sections (collapsible, sortable) → Activity/notes composer and feed.
  - *Inspector sidebar:* Stacked hairline-separated sections: (1) **Properties** (direct fields + Parent with `>` jump button); (2) **Facets** (pill tags + `+` trigger); (3) **Linked Container** (change pill + circular `>` jump button + optional clear control, plus Checkpoint row with its own `>` button); (4) **Timestamps** (`Created`, `Updated`); (5) **Footer Actions** (save as template, delete).
- **Behavior:**
  - *Keyboard:* Edit title (`R`); edit body (`E`); property verbs open pickers; add child (`Mod+Shift+O`); `Esc` returns to previous Collection after unwinding overlays/inputs.
  - *Mouse:* Click change pill to reassign via **Anchored Picker**; click `>` to navigate directly; hover `>` to reveal a **non-clipping preview card** (Display ID, bare glyph + name, state, priority, target date, progress ring).
  - *Loading:* Render frame + title immediately; skeleton only missing body content.
  - *Empty:* Subtle inline prompts inside empty body/children/notes (no oversized empty illustration).
  - *Error:* Inline field validation; revert failed writes with **Toast**.
- **Don't:** Don't merge `Change` and `Go to` into one ambiguous click target; don't let preview cards clip inside the scrollable sidebar.

### 5.6 Anchored Picker (Dual Inline / Modal Mode)
- **Use when:** Editing one Property (`State`, `Priority`, `Facet`, `Date`, `Container`, `Checkpoint`, `Parent`).
- **Anatomy:** Top search/command input (hint placeholder + active keycap badge) → Scrollable options list (active checkmarks, drill-in chevrons for grouped Facets) → Optional secondary mode (e.g., custom calendar grid).
- **Behavior:**
  - *Keyboard:* Arrows move highlight; `Enter` applies and closes (multi-select toggles without closing); `Backspace` on empty query / `←` / `Esc` steps out of a drill-in group before closing. Opened via keyboard without a trigger point → centered modal overlay.
  - *Mouse:* Opened via click → anchored adjacent to the trigger, flipping automatically to remain fully inside the viewport; outside press dismisses.
  - *Date variant:* Accepts natural-language text with live parsed preview + quick presets + custom calendar grid (never rely on OS-native date popups).
  - *Grouped Facet variant:* Shows group rows with active values and drill-in; ungrouped options sit beneath a divider; typing searches flat across all options.
  - *Loading:* Instant local filter.
  - *Empty:* `"No matches"` (plus create option when permitted).
  - *Error:* Show inline hint for unparseable input and disable apply until valid.
- **Don't:** Don't require an explicit Save button for single-choice selection; don't fall back to unstyled OS-native dropdowns or date inputs.

### 5.7 Context Menu (Right-Click)
- **Use when:** Exposing cursor-scoped power actions without cluttering resting rows.
- **Anatomy:** Viewport-clamped floating menu grouped by hairlines: (1) Direct Property pickers → (2) Navigation, Edit, Duplicate, Copy actions → (3) Destructive actions separated at the bottom. Each entry: leading glyph, concise verb, right-aligned active keycap badge.
- **Behavior:**
  - *Keyboard:* Arrows navigate; `Enter` executes; `Esc` closes.
  - *Mouse:* Right-clicking an unselected row **immediately moves focus to that row**; right-clicking inside an active multi-selection targets the **entire selection**. Dismisses on an **outside press** (before click completes) so a single left-click on another row both closes the menu and focuses/selects that row. Suppress browser menu on workspace chrome/rows; **preserve** native browser menu inside editable inputs, links, and active text selections.
  - *Loading:* Opens immediately with zero async delay.
  - *Empty:* Omit invalid actions rather than rendering walls of disabled rows; disable only to explain a hard constraint (e.g., minimum one required value).
  - *Error:* Surface failure via error **Toast**.
- **Don't:** Don't maintain separate commands outside the Action Registry; don't place destructive actions adjacent to safe actions without a separator.

### 5.8 Filter Strip, Bulk Action Bar & Toast
- **Use when:**
  - *Filter Strip:* Active filters, search query, or custom View.
  - *Bulk Action Bar:* One or more records selected.
  - *Toast:* Mutation confirmation, Undo Stack access, or recoverable errors.
- **Anatomy:**
  - *Filter Strip:* `[Field | operator | Value | ×]` token chips + `+ Filter` + `Clear` + `Save view`.
  - *Bulk Action Bar:* Selected count → quick property actions with keycaps → `Delete` → `Clear (Esc)`.
  - *Toast:* Single-line message, optional **`Undo (Z)`** trigger, and dismiss button.
- **Behavior:** Clicking operator flips `is` / `is not`; `Esc` clears selection; `Z` / `Mod+Z` pops the latest entry from the Undo Stack even after the Toast fades. Error toasts stay visible until dismissed or given an extended timeout.
- **Don't:** Don't render empty strips/bars when inactive; don't stack overlapping toasts.

### 5.9 Empty State
- **Use when:** A Collection, filtered result, or Manager section has zero rows.
- **Anatomy:** Optically centered (~40% height) quiet monochrome mark → factual heading → one-line explanation or shortcut hint → quiet tonal primary CTA + optional secondary action.
- **Behavior:** Match CTA to exact cause (`Clear filters` when filtered, `New <Item>` when empty, `Show nested` when only children match).
- **Don't:** Don't use saturated hero buttons or tell users `"No items yet"` when active filters are merely hiding matches.

---

## 6. Acceptance Checks
*A screen built from this seed passes only when every applicable check succeeds:*

1. **Action Registry parity:** Changing a shortcut binding updates the command menu, right-click menu, picker badge, and help screen simultaneously.
2. **Editable-field guard:** Typing any single-key shortcut (`c`, `s`, `p`, `l`, `r`, `z`, `j`, `k`) inside an input or rich text field inserts text and triggers zero commands.
3. **Shortcut disable & remap:** Disabling single-key shortcuts suppresses single-key verbs while keeping `Mod+K`, chords, and navigation clicks working; remapping resolves conflicts before saving.
4. **Layout-safe view tabs:** Pressing `Alt+1–9` switches tabs reliably even when the OS produces non-ASCII Option characters (e.g., `¡`, `™`, `£`).
5. **Direct vs. Linked rule:** Clicking a Direct Property chip opens an anchored picker without navigating; clicking a Linked Entity chip navigates to Object Detail without opening an edit picker.
6. **No clipped overlays:** Pickers near viewport edges flip cleanly inside view bounds; View Tab tooltips and Object Detail `>` preview cards never clip inside scrollable parents.
7. **Context menu lifecycle:** Right-clicking an unselected row focuses it and opens scoped actions; right-clicking inside a multi-selection targets all selected rows; one outside left-click dismisses the menu *and* focuses/selects the clicked row; native context menu still opens in inputs, links, and text selections.
8. **Layered `Esc`:** With overlay + focused input + Object Detail + selection all open, pressing `Esc` unwinds strictly one layer per press in order.
9. **Undo Stack consistency:** Performing two reversible actions, waiting for the Toast to dismiss, and pressing `Z` (or `Mod+Z`) twice reverts both actions in LIFO order.
10. **Hover suppression:** Navigating rows by keyboard shows only the keyboard focus indicator—no lingering pointer hover wash.
11. **Calm rows:** Zero horizontal divider lines between rows; priority glyph hidden when unset; no `"Label"`/`"Date"`/`"—"` placeholders on empty properties; checkboxes hidden at rest on pointer devices (with a reachable selection path on touch).
12. **Contrast & focus:** Automated check reports zero text tokens below WCAG AA (4.5:1), zero raw `--accent-fill` used as text, and visible keyboard focus indicators on all interactive controls.
13. **Schema floor & fallback:** Deleting a required schema value enforces the minimum-one-required-value guard; deleting a referenced entity leaves saved Views rendering cleanly without crashing.

---

## 7. Optional Web Implementation Notes
*Non-normative hints for browser implementations (keep these out of Core reviews):*
- Map `Alt+1–9` using physical key codes (`KeyboardEvent.code` matching `Digit1`–`Digit9`) so Option-layer characters on macOS/international layouts work reliably.
- Anchor pickers using `getBoundingClientRect()` and render non-clipping tooltips/preview cards in a top-layer portal or fixed positioning outside scrolling ancestors.
- Dismiss context menus on `pointerdown` (outside check) rather than `click` so the follow-up click transfers focus/selection in one motion.
- Drive themes exclusively through CSS custom properties loaded from `tokens.*.css`.
- Guard automated accessibility/design checks for hover-only controls if your environment requires always-visible hit targets (e.g., muted resting opacity instead of fully hidden).
