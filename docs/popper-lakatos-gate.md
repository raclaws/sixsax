# Popper–Lakatos Pre-Sprint Gate

A lightweight design gate run **before** major features or architectural sprints (e.g., Sprint P Plugins, Sprint D Initiatives, Sprint E MCP/BYOK). Unlike conventional QA/QC—which checks *"does the code match the spec?"*—this gate tests *"does this idea break our core commitments, or turn the protective belt into degenerating patches?"*

---

## Concepts
- **Hard Core:** The small set of non-negotiable invariants that define Cadence (2–4 bullets per sprint).
- **Protective Belt:** Adjustable mechanisms around the core (validators, sync, caching, undo, pickers, UI guards).
- **Duhem–Quine Rule:** When something breaks, trace whether the fault is in the *design assumption*, the *core invariant*, the *implementation*, or the *test* before touching code.
- **Progressive vs. Degenerating Fix:**
  - *Progressive:* Explains the failure and eliminates the whole **class** of related failures (including untested cases).
  - *Degenerating:* Patches only the single symptom (e.g., `if (edgeCase)`) and forces future features to add more patches.

---

## The 5-Step Gate (Run Before Coding)

1. **State the Hard Core (2–4 bullets)**
   - Name the invariants this sprint is *not* allowed to violate.
2. **Popper Pass (Try to break it)**
   - Treat the proposed design as a hypothesis and write **3–5 concrete counterexamples** (data loss, cross-domain leaks, reload/sync races, undo conflicts, security/abuse paths).
3. **Lakatos Classification**
   - For each counterexample, classify:
     - **Belt fix (progressive)** — smallest change removing the whole class of failure.
     - **Belt fix (degenerating)** — warning sign; look for a missing shared invariant.
     - **Core conflict** — two core commitments contradict each other (no clean belt fix exists).
4. **Cost / Risk / Recurrence Filter** *(anti-over-refactoring rule)*
   - **Fix now:** High/silent data-loss or security risk with low implementation cost.
   - **Defer & log:** Expensive rewrites for low solo risk—wait until the *same* root area breaks repeatedly or real usage justifies the cost.
   - **Drop/replace the core:** Only when belt fixes demonstrably fight each other or the same core area keeps recurring.
5. **Re-Attack After Real Use**
   - Automated tests check hypotheses we already imagined; **real user feedback** supplies the empirical test.
   - Re-run this gate on major fixes (including what used to pass) and track recurrence across sprints.

---

## Compact Gate Template (Copy Per Sprint)

```markdown
### Popper–Lakatos Gate — <Sprint / Feature Name>
**Hard Core (must not break):**
- ...

**Counterexamples (Popper):**
1. ...
2. ...
3. ...

**Classification & Decision (Lakatos + Cost/Risk/Recurrence):**
| Failure | Class (Belt Prog/Degen or Core) | Recurrence | Fix Now vs. Defer |
|---|---|---|---|
| ... | ... | First / Recurring | ... |
```

---

## Applied Audits
- [Post-Sprint C2 Audit (Domains & Whole-App)](./audit-popper-lakatos-c2.md) — captured 2026-12-31.
