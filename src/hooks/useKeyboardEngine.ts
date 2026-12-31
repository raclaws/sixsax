import { useEffect, useRef, useState } from 'react';
import { ActionContext, ActionDef } from '../types/issue';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

interface KeyboardEngineOptions {
  actions: ActionDef[];
  context: ActionContext;
  onEscapeOverlay: () => void;
  onEscapeDetail: () => void;
  onSwitchViewTab?: (index: number) => void;
}

export function useKeyboardEngine({
  actions,
  context,
  onEscapeOverlay,
  onEscapeDetail,
  onSwitchViewTab,
}: KeyboardEngineOptions) {
  const [pendingChord, setPendingChord] = useState<string | null>(null);
  const chordTimerRef = useRef<number | null>(null);
  const latestRef = useRef({
    actions,
    context,
    pendingChord,
    onEscapeOverlay,
    onEscapeDetail,
    onSwitchViewTab,
  });

  latestRef.current = {
    actions,
    context,
    pendingChord,
    onEscapeOverlay,
    onEscapeDetail,
    onSwitchViewTab,
  };

  useEffect(() => {
    const clearChord = () => {
      if (chordTimerRef.current !== null) {
        window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = null;
      }
      setPendingChord(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const {
        actions: curActions,
        context: ctx,
        pendingChord: curChord,
        onEscapeOverlay: closeOverlay,
        onEscapeDetail: closeDetail,
        onSwitchViewTab: switchViewTab,
      } = latestRef.current;

      const key = e.key.toLowerCase();
      const hasMeta = e.metaKey || e.ctrlKey;
      const inEditable = isEditableElement(e.target);

      // 1. Cmd/Ctrl + K always toggles Command Palette (even inside inputs)
      if (hasMeta && key === 'k') {
        e.preventDefault();
        clearChord();
        const cmdAction = curActions.find((a) => a.id === 'command:palette');
        cmdAction?.execute(ctx);
        return;
      }

      // 2. Cmd/Ctrl + Z triggers Undo when not editing text
      if (hasMeta && key === 'z' && !e.shiftKey && !inEditable) {
        const undoAction = curActions.find((a) => a.id === 'history:undo');
        if (undoAction && (!undoAction.isAvailable || undoAction.isAvailable(ctx))) {
          e.preventDefault();
          clearChord();
          undoAction.execute(ctx);
          return;
        }
      }

      // 3. Escape handling layered by priority: Overlay -> Editable blur -> Detail -> Clear selection
      if (key === 'escape') {
        clearChord();
        if (ctx.hasOverlayOpen) {
          e.preventDefault();
          closeOverlay();
          return;
        }
        if (inEditable && e.target instanceof HTMLElement) {
          e.preventDefault();
          e.target.blur();
          return;
        }
        if (ctx.openIssueId) {
          e.preventDefault();
          closeDetail();
          return;
        }
        if (ctx.selectedIds.size > 0) {
          e.preventDefault();
          const clearAction = curActions.find((a) => a.id === 'selection:clear');
          clearAction?.execute(ctx);
          return;
        }
        return;
      }

      // 4. Yield to overlays or text inputs
      if (ctx.hasOverlayOpen || inEditable) {
        return;
      }

      // 5. Handle Cmd/Ctrl + key actions (e.g. Cmd+A, Cmd+B, Cmd+Backspace, Cmd+Shift+D, Cmd+., Cmd+Shift+., Cmd+Shift+,)
      if (hasMeta) {
        if (e.altKey) return;
        const normalizedMetaKey =
          e.code === 'Period'
            ? '.'
            : e.code === 'Comma'
              ? ','
              : e.code === 'Backslash'
                ? '\\'
                : key;
        const matchedMeta = curActions.find(
          (a) =>
            !a.altKey &&
            a.metaKey &&
            Boolean(a.shiftKey) === e.shiftKey &&
            a.singleKey === normalizedMetaKey &&
            (!a.isAvailable || a.isAvailable(ctx))
        );
        if (matchedMeta) {
          e.preventDefault();
          clearChord();
          matchedMeta.execute(ctx);
        }
        return;
      }

      // 5b. Handle Alt + ArrowUp/ArrowDown for manual sortOrder reordering and Alt + 1..9 for view tabs
      if (e.altKey) {
        if (key === 'arrowup' || key === 'arrowdown') {
          const actionId =
            key === 'arrowup'
              ? e.shiftKey
                ? 'reorder:top'
                : 'reorder:up'
              : e.shiftKey
                ? 'reorder:bottom'
                : 'reorder:down';
          const matchedAlt = curActions.find(
            (a) => a.id === actionId && (!a.isAvailable || a.isAvailable(ctx))
          );
          if (matchedAlt) {
            e.preventDefault();
            clearChord();
            matchedAlt.execute(ctx);
          }
          return;
        }
        if (!e.shiftKey && switchViewTab) {
          const digitMatch = /^Digit([1-9])$/.exec(e.code);
          if (digitMatch) {
            const tabIndex = Number(digitMatch[1]) - 1;
            e.preventDefault();
            clearChord();
            switchViewTab(tabIndex);
          }
        }
        return;
      }

      // 6. Handle active chord completion (e.g. G -> I / F / A / B / P / E or P -> P)
      if (curChord) {
        const matchedChord = curActions.find(
          (a) =>
            a.chord &&
            a.chord[0] === curChord &&
            a.chord[1] === key &&
            (!a.isAvailable || a.isAvailable(ctx))
        );
        clearChord();
        e.preventDefault();
        matchedChord?.execute(ctx);
        return;
      }

      // 7. Start a chord prefix only if at least one matching chord action is currently available
      const isChordPrefix = curActions.some(
        (a) =>
          a.chord &&
          a.chord[0] === key &&
          (!a.isAvailable || a.isAvailable(ctx))
      );
      if (isChordPrefix && !e.shiftKey) {
        e.preventDefault();
        setPendingChord(key);
        if (chordTimerRef.current !== null) {
          window.clearTimeout(chordTimerRef.current);
        }
        chordTimerRef.current = window.setTimeout(() => {
          chordTimerRef.current = null;
          setPendingChord(null);
        }, 900);
        return;
      }

      // 8. ArrowUp/ArrowDown mirror K/J (and Shift+Arrow mirrors Shift+J/K range selection)
      if (key === 'arrowdown') {
        const targetId = e.shiftKey ? 'selection:extend_next' : 'cursor:next';
        const action = curActions.find(
          (a) => a.id === targetId && (!a.isAvailable || a.isAvailable(ctx))
        );
        if (action) {
          e.preventDefault();
          action.execute(ctx);
        }
        return;
      }
      if (key === 'arrowup') {
        const targetId = e.shiftKey ? 'selection:extend_prev' : 'cursor:prev';
        const action = curActions.find(
          (a) => a.id === targetId && (!a.isAvailable || a.isAvailable(ctx))
        );
        if (action) {
          e.preventDefault();
          action.execute(ctx);
        }
        return;
      }
      if (!e.shiftKey && (key === 'arrowright' || key === 'arrowleft')) {
        const targetId =
          key === 'arrowright' ? 'subissue:expand' : 'subissue:collapse';
        const action = curActions.find(
          (a) => a.id === targetId && (!a.isAvailable || a.isAvailable(ctx))
        );
        if (action) {
          e.preventDefault();
          action.execute(ctx);
        }
        return;
      }

      // 9. '/' focuses quick search
      if (e.key === '/' && !e.shiftKey) {
        const searchAction = curActions.find((a) => a.id === 'search:focus');
        if (searchAction && (!searchAction.isAvailable || searchAction.isAvailable(ctx))) {
          e.preventDefault();
          searchAction.execute(ctx);
        }
        return;
      }

      // 10. Match single-key actions (respecting shiftKey and '?' symbol)
      const matched = curActions.find((a) => {
        if (!a.singleKey || a.metaKey || a.altKey) return false;
        if (a.singleKey === '?') {
          return e.key === '?' && (!a.isAvailable || a.isAvailable(ctx));
        }
        return (
          Boolean(a.shiftKey) === e.shiftKey &&
          a.singleKey === key &&
          (!a.isAvailable || a.isAvailable(ctx))
        );
      });

      if (matched) {
        e.preventDefault();
        matched.execute(ctx);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (chordTimerRef.current !== null) {
        window.clearTimeout(chordTimerRef.current);
      }
    };
  }, []);

  return { pendingChord };
}
