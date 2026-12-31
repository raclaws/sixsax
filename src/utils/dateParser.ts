export interface ParsedDateResult {
  /** End-of-day local timestamp (23:59:59.000) for due/target dates. */
  timestamp: number;
  /** Local YYYY-MM-DD string. */
  dateStr: string;
  /** e.g. "Mon, 4 Jan, 2027" */
  formatted: string;
  /** e.g. "today", "tomorrow", "in 5 days", "2 days ago" */
  relative: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAY_NAMES: { names: string[]; index: number }[] = [
  { names: ['sunday', 'sun', 'su'], index: 0 },
  { names: ['monday', 'mon', 'mo'], index: 1 },
  { names: ['tuesday', 'tues', 'tue', 'tu'], index: 2 },
  { names: ['wednesday', 'wed', 'we'], index: 3 },
  { names: ['thursday', 'thurs', 'thur', 'thu', 'th'], index: 4 },
  { names: ['friday', 'fri', 'fr'], index: 5 },
  { names: ['saturday', 'sat', 'sa'], index: 6 },
];

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function startOfLocalDay(ts: number): Date {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dateFromLocalStr(dateStr: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(year, month, day, 23, 59, 59, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

export function formatDateWithWeekday(ts: number): string {
  const d = new Date(ts);
  return `${SHORT_WEEKDAYS[d.getDay()]}, ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
}

export function formatRelativeDays(ts: number, now = Date.now()): string {
  const today = startOfLocalDay(now).getTime();
  const target = startOfLocalDay(ts).getTime();
  const diff = Math.round((target - today) / DAY_MS);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  if (diff > 1) return `in ${diff} days`;
  return `${Math.abs(diff)} days ago`;
}

function buildResult(date: Date, now: number): ParsedDateResult {
  const endOfDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    0
  );
  const ts = endOfDay.getTime();
  return {
    timestamp: ts,
    dateStr: toLocalDateStr(endOfDay),
    formatted: formatDateWithWeekday(ts),
    relative: formatRelativeDays(ts, now),
  };
}

function matchWeekday(token: string): number | null {
  const clean = token.toLowerCase();
  if (clean.length < 2) return null;
  for (const entry of WEEKDAY_NAMES) {
    if (entry.names.some((n) => n === clean || (clean.length >= 2 && n.startsWith(clean)))) {
      return entry.index;
    }
  }
  return null;
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

function addMonths(base: Date, months: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, maxDay));
  return d;
}

export function parseNaturalDate(
  raw: string,
  now = Date.now()
): ParsedDateResult | null {
  const input = raw.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!input) return null;

  const today = startOfLocalDay(now);

  // Common single keywords
  if (input === 'today' || input === 'tod' || input === 'now') {
    return buildResult(today, now);
  }
  if (input === 'tomorrow' || input === 'tom' || input === 'tmr' || input === 'tmrw') {
    return buildResult(addDays(today, 1), now);
  }
  if (input === 'yesterday' || input === 'yest') {
    return buildResult(addDays(today, -1), now);
  }
  if (input === 'next week' || input === '1 week') {
    return buildResult(addDays(today, 7), now);
  }
  if (input === 'next month' || input === '1 month') {
    return buildResult(addMonths(today, 1), now);
  }
  if (input === 'eow' || input === 'end of week' || input === 'end of the week') {
    const dow = today.getDay();
    const daysToFri = dow <= 5 ? Math.max(0, 5 - dow) : 6;
    return buildResult(addDays(today, daysToFri), now);
  }
  if (input === 'eom' || input === 'end of month' || input === 'end of the month') {
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return buildResult(lastDay, now);
  }

  // Relative durations: "24h", "in 5 days", "in 2w", "+3d", "3 days", "2 weeks"
  const relMatch =
    /^(?:in\s+|\+)?(\d+)\s*(h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks|mo|mon|month|months)$/.exec(
      input
    );
  if (relMatch) {
    const qty = Number(relMatch[1]);
    const unit = relMatch[2];
    if (unit.startsWith('h')) {
      const target = new Date(now + qty * 60 * 60 * 1000);
      return buildResult(target, now);
    }
    if (unit.startsWith('d')) return buildResult(addDays(today, qty), now);
    if (unit.startsWith('w')) return buildResult(addDays(today, qty * 7), now);
    if (unit.startsWith('m')) return buildResult(addMonths(today, qty), now);
  }

  // "next <weekday>" / "this <weekday>" / bare "<weekday>"
  const nextWdMatch = /^(next|this)\s+([a-z]+)$/.exec(input);
  if (nextWdMatch) {
    const qualifier = nextWdMatch[1];
    const targetDow = matchWeekday(nextWdMatch[2]);
    if (targetDow !== null) {
      const currentDow = today.getDay();
      let delta = (targetDow - currentDow + 7) % 7;
      if (qualifier === 'next' && delta === 0) delta = 7;
      if (qualifier === 'this' && delta === 0) delta = 0;
      return buildResult(addDays(today, delta), now);
    }
  }

  const bareDow = matchWeekday(input);
  if (bareDow !== null && !MONTH_MAP[input]) {
    const currentDow = today.getDay();
    let delta = (bareDow - currentDow + 7) % 7;
    if (delta === 0) delta = 7;
    return buildResult(addDays(today, delta), now);
  }

  // ISO date YYYY-MM-DD
  const isoDate = dateFromLocalStr(input);
  if (isoDate) return buildResult(isoDate, now);

  // Slash date M/D or M/D/YYYY
  const slashMatch = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(input);
  if (slashMatch) {
    const month = Number(slashMatch[1]) - 1;
    const day = Number(slashMatch[2]);
    let year = slashMatch[3] ? Number(slashMatch[3]) : today.getFullYear();
    if (year < 100) year += 2000;
    const d = new Date(year, month, day);
    if (d.getMonth() === month && d.getDate() === day) {
      if (!slashMatch[3] && d.getTime() < today.getTime()) {
        d.setFullYear(year + 1);
      }
      return buildResult(d, now);
    }
  }

  // "Jan 4", "Jan 4 2027", "January 4th"
  const mdyMatch = /^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?$/.exec(input);
  if (mdyMatch && MONTH_MAP[mdyMatch[1]] !== undefined) {
    const month = MONTH_MAP[mdyMatch[1]];
    const day = Number(mdyMatch[2]);
    const year = mdyMatch[3] ? Number(mdyMatch[3]) : today.getFullYear();
    const d = new Date(year, month, day);
    if (d.getMonth() === month && d.getDate() === day) {
      if (!mdyMatch[3] && d.getTime() < today.getTime()) {
        d.setFullYear(year + 1);
      }
      return buildResult(d, now);
    }
  }

  // "4 Jan", "4 Jan 2027", "4th January"
  const dmyMatch = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{4}))?$/.exec(input);
  if (dmyMatch && MONTH_MAP[dmyMatch[2]] !== undefined) {
    const day = Number(dmyMatch[1]);
    const month = MONTH_MAP[dmyMatch[2]];
    const year = dmyMatch[3] ? Number(dmyMatch[3]) : today.getFullYear();
    const d = new Date(year, month, day);
    if (d.getMonth() === month && d.getDate() === day) {
      if (!dmyMatch[3] && d.getTime() < today.getTime()) {
        d.setFullYear(year + 1);
      }
      return buildResult(d, now);
    }
  }

  return null;
}

export function getMonthCalendarDays(year: number, month: number): {
  date: Date;
  dateStr: string;
  inMonth: boolean;
}[] {
  const firstOfMonth = new Date(year, month, 1);
  // Monday-first grid (0 = Mon .. 6 = Sun)
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  const cells: { date: Date; dateStr: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      date: d,
      dateStr: toLocalDateStr(d),
      inMonth: d.getMonth() === month,
    });
  }
  return cells;
}

export function getMonthLabel(year: number, month: number): string {
  return `${SHORT_MONTHS[month]} ${year}`;
}
