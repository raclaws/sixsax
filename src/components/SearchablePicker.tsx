import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Search } from 'lucide-react';

export interface SearchablePickerItem {
  id: string;
  label: string;
  sublabel?: string;
  groupName?: string;
  groupExclusive?: boolean;
  hotkey?: string;
  icon?: React.ReactNode;
  isSelected?: boolean;
  disabled?: boolean;
}

interface SearchablePickerProps {
  ariaLabel: string;
  items: SearchablePickerItem[];
  onSelect: (item: SearchablePickerItem) => void;
  onClose: () => void;
  placeholder?: string;
  emptyMessage?: string;
  multiSelect?: boolean;
  showGroupHeaders?: boolean;
  variant?: 'popover' | 'dialog';
  align?: 'left' | 'right';
  direction?: 'up' | 'down';
  widthClassName?: string;
  headerChip?: string;
  renderPreview?: (item: SearchablePickerItem) => React.ReactNode;
  actionLabel?: string;
  secondaryAction?: {
    label: string;
    onAction: (item: SearchablePickerItem) => void;
  };
  footer?: React.ReactNode;
}

export function SearchablePicker({
  ariaLabel,
  items,
  onSelect,
  onClose,
  placeholder = 'Search...',
  emptyMessage = 'No matching options',
  multiSelect = false,
  showGroupHeaders = false,
  variant = 'popover',
  align = 'left',
  direction = 'up',
  widthClassName = 'w-60',
  headerChip,
  renderPreview,
  actionLabel = 'Apply',
  secondaryAction,
  footer,
}: SearchablePickerProps) {
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel?.toLowerCase().includes(q) ?? false) ||
        (item.groupName?.toLowerCase().includes(q) ?? false)
    );
  }, [items, query]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, items.length]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-picker-index="${highlightIndex}"]`
    );
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [highlightIndex]);

  const highlightedItem = filtered[highlightIndex] ?? null;
  const hasSplitPreview = Boolean(renderPreview) && variant === 'dialog';

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) {
      e.preventDefault();
      e.stopPropagation();
      if (filtered.length > 0) {
        setHighlightIndex((prev) => (prev + 1) % filtered.length);
      }
      return;
    }

    if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
      e.preventDefault();
      e.stopPropagation();
      if (filtered.length > 0) {
        setHighlightIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
      return;
    }

    if (e.key === 'Enter' && e.altKey && secondaryAction) {
      e.preventDefault();
      e.stopPropagation();
      const picked = filtered[highlightIndex];
      if (picked && !picked.disabled) {
        secondaryAction.onAction(picked);
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const picked = filtered[highlightIndex];
      if (picked && !picked.disabled) {
        onSelect(picked);
        if (!multiSelect) onClose();
      }
      return;
    }

    if (query === '' && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1) {
      const hotkeyMatch = items.find(
        (item) => !item.disabled && item.hotkey && item.hotkey === e.key
      );
      if (hotkeyMatch) {
        e.preventDefault();
        e.stopPropagation();
        onSelect(hotkeyMatch);
        if (!multiSelect) onClose();
      }
    }
  };

  const panel = (
    <div
      role={multiSelect ? 'dialog' : 'listbox'}
      aria-label={ariaLabel}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
      className={`${
        variant === 'dialog'
          ? hasSplitPreview
            ? 'w-full max-w-[680px] mx-4'
            : 'w-full max-w-[420px] mx-4'
          : `absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
              direction === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
            } z-40 ${widthClassName}`
      } rounded-[10px] bg-[#151821] border border-white/[0.12] cadence-overlay cadence-overlay-in overflow-hidden`}
    >
      {headerChip && (
        <div className="px-3 pt-2.5 pb-1 flex items-center">
          <span className="inline-flex items-center max-w-full px-2 py-0.5 rounded-[5px] bg-white/[0.06] text-[11px] font-medium text-zinc-300 truncate">
            {headerChip}
          </span>
        </div>
      )}

      <div className="px-3 py-2 border-b border-white/[0.07] flex items-center gap-2">
        <Search className="w-3.5 h-3.5 text-muted shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full bg-transparent text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none"
        />
        {multiSelect && !hasSplitPreview && (
          <span className="text-[10px] text-muted shrink-0">Esc</span>
        )}
      </div>

      <div className={hasSplitPreview ? 'flex min-h-[240px] max-h-[340px]' : ''}>
        <div
          ref={listRef}
          className={`${
            hasSplitPreview
              ? 'w-full sm:w-[290px] shrink-0 sm:border-r border-white/[0.07] py-1.5'
              : 'max-h-60 py-1'
          } overflow-y-auto`}
        >
          {filtered.length === 0 ? (
            <div className="px-3 py-5 text-[12px] text-muted text-center">
              {emptyMessage}
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isHighlighted = idx === highlightIndex;
              const prevGroup = idx > 0 ? filtered[idx - 1].groupName : undefined;
              const showGroupHeader =
                showGroupHeaders && item.groupName && item.groupName !== prevGroup;
              const showUngroupedHeader =
                showGroupHeaders && !item.groupName && idx > 0 && Boolean(prevGroup);

              return (
                <div key={item.id}>
                  {showGroupHeader && (
                    <div className="px-2.5 pt-2 pb-1 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-muted">
                      <span>{item.groupName}</span>
                      {item.groupExclusive && (
                        <span className="normal-case tracking-normal text-muted">
                          Single
                        </span>
                      )}
                    </div>
                  )}
                  {showUngroupedHeader && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted border-t border-white/[0.05] mt-1">
                      Other
                    </div>
                  )}
                  <button
                    type="button"
                    data-picker-index={idx}
                    role={multiSelect ? undefined : 'option'}
                    aria-selected={multiSelect ? undefined : Boolean(item.isSelected)}
                    aria-pressed={multiSelect ? Boolean(item.isSelected) : undefined}
                    disabled={item.disabled}
                    onMouseEnter={() => setHighlightIndex(idx)}
                    onClick={() => {
                      if (item.disabled) return;
                      onSelect(item);
                      if (!multiSelect) onClose();
                    }}
                    className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-[12px] transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none ${
                      isHighlighted
                        ? 'bg-white/[0.08] text-zinc-100'
                        : item.isSelected
                          ? 'bg-[#5E6AD2]/15 text-zinc-100'
                          : 'text-zinc-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {item.sublabel && (
                        <span className="text-[11px] text-muted truncate max-w-[110px]">
                          {item.sublabel}
                        </span>
                      )}
                      {item.isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#8A94F0] shrink-0" />
                      )}
                      {item.hotkey && !multiSelect && (
                        <kbd className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 text-[10px] font-mono text-muted bg-white/[0.04] border border-white/[0.08] rounded-[3px]">
                          {item.hotkey}
                        </kbd>
                      )}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        {hasSplitPreview && renderPreview && (
          <div className="hidden sm:flex flex-1 min-w-0 flex-col p-4 bg-[#12151C] overflow-y-auto">
            {highlightedItem ? (
              renderPreview(highlightedItem)
            ) : (
              <div className="flex-1 flex items-center justify-center text-[12px] text-muted">
                No preview available
              </div>
            )}
          </div>
        )}
      </div>

      {footer ? (
        <div className="px-3 py-2 border-t border-white/[0.06] bg-[#111318]">
          {footer}
        </div>
      ) : hasSplitPreview ? (
        <div className="px-3 py-1.5 border-t border-white/[0.06] bg-[#111318] flex items-center justify-between gap-2 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="px-1 h-4 inline-flex items-center rounded-[3px] bg-white/[0.05] border border-white/[0.09] font-mono text-[10px] text-zinc-300">
              ↵
            </kbd>
            <span>{actionLabel}</span>
          </span>
          <div className="flex items-center gap-3">
            {secondaryAction && highlightedItem && !highlightedItem.disabled && (
              <button
                type="button"
                onClick={() => secondaryAction.onAction(highlightedItem)}
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <kbd className="px-1 h-4 inline-flex items-center rounded-[3px] bg-white/[0.05] border border-white/[0.09] font-mono text-[10px] text-zinc-300">
                  ⌥↵
                </kbd>
                <span>{secondaryAction.label}</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1 h-4 inline-flex items-center rounded-[3px] bg-white/[0.05] border border-white/[0.09] font-mono text-[10px] text-zinc-300">
                Esc
              </kbd>
              <span>Close</span>
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );

  if (variant === 'dialog') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/55"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {panel}
      </div>
    );
  }

  return panel;
}
