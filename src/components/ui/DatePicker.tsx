import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  dateFromLocalStr,
  formatDateWithWeekday,
  getMonthCalendarDays,
  getMonthLabel,
  parseNaturalDate,
  toLocalDateStr,
} from '../../utils/dateParser';

const WEEKDAY_HEADERS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

interface CalendarMonthGridProps {
  selectedDateStr?: string;
  onSelectDate: (timestamp: number, dateStr: string) => void;
  onClear?: () => void;
}

export function CalendarMonthGrid({
  selectedDateStr,
  onSelectDate,
  onClear,
}: CalendarMonthGridProps) {
  const initialDate = useMemo(() => {
    const parsed = selectedDateStr ? dateFromLocalStr(selectedDateStr) : null;
    return parsed ?? new Date();
  }, [selectedDateStr]);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    const parsed = selectedDateStr ? dateFromLocalStr(selectedDateStr) : null;
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
  }, [selectedDateStr]);

  const todayStr = toLocalDateStr(new Date());
  const cells = useMemo(
    () => getMonthCalendarDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-2 select-none">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[12px] font-medium text-zinc-100">
          {getMonthLabel(viewYear, viewMonth)}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Previous month"
            onClick={goPrevMonth}
            className="w-6 h-6 rounded-[5px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={goNextMonth}
            className="w-6 h-6 rounded-[5px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAY_HEADERS.map((lbl) => (
          <div key={lbl} className="h-6 flex items-center justify-center text-[10px] font-medium text-muted">
            {lbl}
          </div>
        ))}
        {cells.map((cell) => {
          const isSelected = Boolean(selectedDateStr && cell.dateStr === selectedDateStr);
          const isToday = cell.dateStr === todayStr;
          return (
            <button
              key={cell.dateStr}
              type="button"
              aria-label={formatDateWithWeekday(cell.date.getTime())}
              onClick={() => {
                const ts = new Date(
                  cell.date.getFullYear(),
                  cell.date.getMonth(),
                  cell.date.getDate(),
                  23,
                  59,
                  59,
                  0
                ).getTime();
                onSelectDate(ts, cell.dateStr);
              }}
              className={`h-7 rounded-[5px] text-[11px] font-mono tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#5E6AD2] text-white font-semibold'
                  : isToday
                    ? 'ring-1 ring-[#7C86E8]/70 text-zinc-100 hover:bg-white/[0.08]'
                    : cell.inMonth
                      ? 'text-zinc-200 hover:bg-white/[0.08]'
                      : 'text-muted opacity-55 hover:bg-white/[0.05] hover:opacity-100'
              }`}
            >
              {cell.date.getDate()}
            </button>
          );
        })}
      </div>

      {onClear && selectedDateStr && (
        <div className="pt-1 border-t border-white/[0.06] flex justify-end">
          <button
            type="button"
            onClick={onClear}
            className="h-6 px-2 rounded-[4px] text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
          >
            Clear date
          </button>
        </div>
      )}
    </div>
  );
}

interface DatePickerPopoverProps {
  valueStr?: string;
  onSelect: (timestamp: number | null, dateStr: string) => void;
  onClose: () => void;
  ariaLabel?: string;
  shortcutBadge?: string;
  placeholder?: string;
}

export function DatePickerPopover({
  valueStr = '',
  onSelect,
  onClose,
  ariaLabel = 'Choose date',
  shortcutBadge = 'D',
  placeholder = 'Try "next mon", "tomorrow", "Jan 15"...',
}: DatePickerPopoverProps) {
  const [query, setQuery] = useState('');
  const [showCalendar, setShowCalendar] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  const parsed = useMemo(() => parseNaturalDate(query), [query]);

  const presets = useMemo(
    () => [
      { key: 'Today', res: parseNaturalDate('today')! },
      { key: 'Tomorrow', res: parseNaturalDate('tomorrow')! },
      { key: 'Next Monday', res: parseNaturalDate('next mon')! },
      { key: 'In 1 week', res: parseNaturalDate('in 7 days')! },
    ],
    []
  );

  return (
    <div
      ref={wrapRef}
      role="dialog"
      aria-label={ariaLabel}
      onClick={(e) => e.stopPropagation()}
      className="w-[276px] rounded-[10px] bg-[#1C1C21] border border-white/[0.12] cadence-overlay cadence-overlay-in overflow-hidden"
    >
      <div className="p-2.5 border-b border-white/[0.06] space-y-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-[4px] bg-white/[0.07] border border-white/[0.09] font-mono text-[10px] text-zinc-300 shrink-0">
            {shortcutBadge}
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            aria-label={`${ariaLabel} text`}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && parsed) {
                e.preventDefault();
                e.stopPropagation();
                onSelect(parsed.timestamp, parsed.dateStr);
                onClose();
              }
            }}
            placeholder={placeholder}
            className="flex-1 bg-transparent text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none min-w-0"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear text"
              className="p-0.5 rounded text-muted hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {parsed && (
          <button
            type="button"
            onClick={() => {
              onSelect(parsed.timestamp, parsed.dateStr);
              onClose();
            }}
            className="w-full h-9 px-2.5 rounded-[7px] bg-white/[0.07] hover:bg-white/[0.11] flex items-center justify-between gap-2 text-[12px] cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2 text-zinc-100 font-medium truncate">
              <Calendar className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
              <span className="truncate">{parsed.formatted}</span>
            </span>
            <span className="text-[11px] text-muted shrink-0">{parsed.relative}</span>
          </button>
        )}
      </div>

      {!parsed && query.trim() === '' && (
        <div className="px-2 py-1.5 border-b border-white/[0.06] grid grid-cols-2 gap-1">
          {presets.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                onSelect(p.res.timestamp, p.res.dateStr);
                onClose();
              }}
              className="h-7 px-2 rounded-[5px] bg-white/[0.03] hover:bg-white/[0.08] text-[11px] text-zinc-300 hover:text-zinc-100 flex items-center justify-between gap-1 cursor-pointer"
            >
              <span className="truncate">{p.key}</span>
            </button>
          ))}
        </div>
      )}

      {showCalendar ? (
        <div className="p-2.5">
          <CalendarMonthGrid
            selectedDateStr={valueStr}
            onSelectDate={(ts, ds) => {
              onSelect(ts, ds);
              onClose();
            }}
            onClear={
              valueStr
                ? () => {
                    onSelect(null, '');
                    onClose();
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowCalendar(true)}
          className="w-full h-8 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
        >
          Show calendar
        </button>
      )}
    </div>
  );
}

interface DatePickerFieldProps {
  valueStr: string;
  onChange: (timestamp: number | null, dateStr: string) => void;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  align?: 'left' | 'right';
  placement?: 'bottom' | 'top';
}

export function DatePickerField({
  valueStr,
  onChange,
  ariaLabel,
  placeholder = 'Set date',
  className = '',
  align = 'left',
  placement = 'bottom',
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);

  const label = useMemo(() => {
    const parsed = valueStr ? dateFromLocalStr(valueStr) : null;
    return parsed ? formatDateWithWeekday(parsed.getTime()) : placeholder;
  }, [valueStr, placeholder]);

  return (
    <div className={`relative inline-flex items-center gap-1 ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex-1 min-w-0 h-7 px-2 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer transition-colors"
      >
        <Calendar className="w-3.5 h-3.5 text-muted shrink-0" />
        <span className={`truncate ${valueStr ? 'text-zinc-200' : 'text-muted'}`}>
          {label}
        </span>
      </button>
      {open && (
        <div
          className={`absolute z-50 ${align === 'right' ? 'right-0' : 'left-0'} ${
            placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <DatePickerPopover
            valueStr={valueStr}
            ariaLabel={ariaLabel}
            onSelect={onChange}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
