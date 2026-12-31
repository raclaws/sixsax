import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { CURATED_COLORS } from '../../data/seed';

export function toDateInputValue(ts: number | null): string {
  if (!ts) return '';
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getNormalizedShortcutKey(
  e: Pick<KeyboardEvent, 'code' | 'key'>
): string {
  if (e.code && e.code.startsWith('Key') && e.code.length === 4) {
    return e.code.slice(3).toLowerCase();
  }
  return e.key.toLowerCase();
}

interface ColorSwatchPickerProps {
  value: string;
  onChange: (color: string) => void;
  ariaLabelPrefix?: string;
  size?: 'sm' | 'md';
  ringOffsetClass?: string;
}

export function ColorSwatchPicker({
  value,
  onChange,
  ariaLabelPrefix = 'Select color',
  size = 'md',
  ringOffsetClass = 'ring-offset-[#151821]',
}: ColorSwatchPickerProps) {
  const dim = size === 'sm' ? 'w-3.5 h-3.5 rounded-[3px]' : 'w-4 h-4 rounded-[4px]';
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {CURATED_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-label={`${ariaLabelPrefix} ${c}`}
          aria-pressed={value === c}
          className={`${dim} cursor-pointer transition-transform hover:scale-110 ${
            value === c ? `ring-2 ring-white ring-offset-2 ${ringOffsetClass}` : ''
          }`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}

export function getStartedPieProgress(index: number, total: number): number {
  if (total <= 1) return 0.5;
  const clampedIdx = Math.max(0, Math.min(total - 1, index));
  return 0.16 + (0.68 * clampedIdx) / (total - 1);
}

export interface CompactSelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface CompactSelectProps<T extends string = string> {
  value: T;
  options: CompactSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  buttonClassName?: string;
}

export function CompactSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  className = '',
  buttonClassName = '',
}: CompactSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const active = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={wrapRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`w-full h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.08] text-[12px] text-zinc-200 inline-flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${buttonClassName}`}
      >
        <span className="truncate">{active?.label ?? ''}</span>
        <ChevronDown className="w-3 h-3 text-muted shrink-0" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute right-0 top-full mt-1 z-50 min-w-[144px] py-1 rounded-[8px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in"
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-1.5 text-[12px] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'bg-white/[0.08] text-zinc-100 font-medium'
                    : 'text-zinc-300 hover:bg-white/[0.05] hover:text-zinc-100'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check className="w-3 h-3 text-[#7C86E8] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface SegmentedProgressBarProps {
  total: number;
  done: number;
  inProgress: number;
  widthClass?: string;
  heightClass?: string;
  title?: string;
}

export function SegmentedProgressBar({
  total,
  done,
  inProgress,
  widthClass = 'w-16',
  heightClass = 'h-1.5',
  title,
}: SegmentedProgressBarProps) {
  const donePct = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  const startedPct =
    total > 0 ? Math.min(Math.max(0, 100 - donePct), (inProgress / total) * 100) : 0;
  return (
    <div
      className={`${widthClass} ${heightClass} rounded-full bg-white/[0.07] overflow-hidden flex`}
      title={title ?? `${done} done · ${inProgress} started · ${Math.max(0, total - done - inProgress)} open`}
    >
      {total > 0 && (
        <>
          {donePct > 0 && (
            <div
              className="h-full bg-[#5E6AD2] transition-all"
              style={{ width: `${donePct}%` }}
            />
          )}
          {startedPct > 0 && (
            <div
              className="h-full bg-amber-400/85 transition-all"
              style={{ width: `${startedPct}%` }}
            />
          )}
        </>
      )}
    </div>
  );
}
