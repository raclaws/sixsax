import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Anchor,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Box,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Code2,
  Compass,
  Cpu,
  CreditCard,
  Database,
  FileText,
  Flag,
  Flame,
  FolderKanban,
  Gamepad2,
  Globe,
  GraduationCap,
  Hammer,
  Headphones,
  Heart,
  Home,
  KeyRound,
  Layers,
  Leaf,
  Lightbulb,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Moon,
  Music,
  Package,
  Palette,
  PieChart,
  Puzzle,
  Rocket,
  Search,
  Shield,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
  Target,
  TrendingUp,
  Trophy,
  Truck,
  Users,
  Video,
  Wallet,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { CURATED_COLORS } from '../../data/seed';
import { getFallbackProjectIcon } from '../../utils/projectIcons';

export const PROJECT_ICON_LIST: { id: string; label: string; Icon: LucideIcon }[] = [
  { id: 'box', label: 'Box', Icon: Box },
  { id: 'folder', label: 'Folder', Icon: FolderKanban },
  { id: 'rocket', label: 'Rocket', Icon: Rocket },
  { id: 'target', label: 'Target', Icon: Target },
  { id: 'layers', label: 'Layers', Icon: Layers },
  { id: 'zap', label: 'Zap', Icon: Zap },
  { id: 'users', label: 'Users', Icon: Users },
  { id: 'graduation-cap', label: 'Education', Icon: GraduationCap },
  { id: 'briefcase', label: 'Work', Icon: Briefcase },
  { id: 'shield', label: 'Shield', Icon: Shield },
  { id: 'database', label: 'Database', Icon: Database },
  { id: 'code', label: 'Code', Icon: Code2 },
  { id: 'cpu', label: 'System', Icon: Cpu },
  { id: 'globe', label: 'Globe', Icon: Globe },
  { id: 'compass', label: 'Compass', Icon: Compass },
  { id: 'sparkles', label: 'Sparkles', Icon: Sparkles },
  { id: 'star', label: 'Star', Icon: Star },
  { id: 'heart', label: 'Heart', Icon: Heart },
  { id: 'flag', label: 'Flag', Icon: Flag },
  { id: 'calendar', label: 'Calendar', Icon: Calendar },
  { id: 'clock', label: 'Clock', Icon: Clock },
  { id: 'book', label: 'Book', Icon: BookOpen },
  { id: 'file-text', label: 'Document', Icon: FileText },
  { id: 'wrench', label: 'Wrench', Icon: Wrench },
  { id: 'hammer', label: 'Build', Icon: Hammer },
  { id: 'megaphone', label: 'Campaign', Icon: Megaphone },
  { id: 'trending-up', label: 'Growth', Icon: TrendingUp },
  { id: 'bar-chart', label: 'Metrics', Icon: BarChart3 },
  { id: 'pie-chart', label: 'Analytics', Icon: PieChart },
  { id: 'wallet', label: 'Finance', Icon: Wallet },
  { id: 'credit-card', label: 'Billing', Icon: CreditCard },
  { id: 'shopping-bag', label: 'Commerce', Icon: ShoppingBag },
  { id: 'truck', label: 'Logistics', Icon: Truck },
  { id: 'package', label: 'Package', Icon: Package },
  { id: 'lock', label: 'Security', Icon: Lock },
  { id: 'key', label: 'Access', Icon: KeyRound },
  { id: 'lightbulb', label: 'Idea', Icon: Lightbulb },
  { id: 'palette', label: 'Design', Icon: Palette },
  { id: 'music', label: 'Audio', Icon: Music },
  { id: 'camera', label: 'Photo', Icon: Camera },
  { id: 'video', label: 'Video', Icon: Video },
  { id: 'headphones', label: 'Support', Icon: Headphones },
  { id: 'message', label: 'Chat', Icon: MessageSquare },
  { id: 'mail', label: 'Mail', Icon: Mail },
  { id: 'bell', label: 'Alerts', Icon: Bell },
  { id: 'award', label: 'Award', Icon: Award },
  { id: 'trophy', label: 'Trophy', Icon: Trophy },
  { id: 'flame', label: 'Flame', Icon: Flame },
  { id: 'sun', label: 'Sun', Icon: Sun },
  { id: 'moon', label: 'Moon', Icon: Moon },
  { id: 'leaf', label: 'Leaf', Icon: Leaf },
  { id: 'anchor', label: 'Anchor', Icon: Anchor },
  { id: 'puzzle', label: 'Puzzle', Icon: Puzzle },
  { id: 'gamepad', label: 'Game', Icon: Gamepad2 },
  { id: 'building', label: 'Org', Icon: Building2 },
  { id: 'map-pin', label: 'Location', Icon: MapPin },
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'check-circle', label: 'Check', Icon: CheckCircle2 },
  { id: 'activity', label: 'Activity', Icon: Activity },
];

const ICON_MAP = new Map<string, LucideIcon>(
  PROJECT_ICON_LIST.map((entry) => [entry.id, entry.Icon])
);

const PROJECT_EMOJIS = [
  '🚀', '🎯', '👥', '📦', '⚡', '🛠️', '📊', '💡', '🎨',
  '🎓', '💼', '🔒', '🌐', '📈', '🔥', '✨', '🏗️', '📝',
  '💰', '🤝', '🧪', '🧭', '📣', '🎉', '⚙️', '📚', '🗂️',
  '🛡️', '🧩', '🏆', '🌟', '💎', '🤖', '📱', '🖥️', '🎧',
];

function isEmojiValue(val: string): boolean {
  return !ICON_MAP.has(val) && /[^\x00-\x7F]/.test(val);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [94, 106, 210];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
      .toUpperCase()
  );
}

function hexToHsv(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return [h * 360, s, max];
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function normalizeHex(input: string): string | null {
  const clean = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return (
      '#' +
      clean
        .split('')
        .map((c) => c + c)
        .join('')
        .toUpperCase()
    );
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return '#' + clean.toUpperCase();
  }
  return null;
}

export function ProjectBadge({
  color,
  icon,
  fallbackKey,
  size = 'sm',
  variant = 'badge',
  className = '',
}: {
  color: string;
  icon?: string | null;
  fallbackKey?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'badge' | 'bare';
  className?: string;
}) {
  const resolvedIcon =
    icon && icon.trim() ? icon.trim() : getFallbackProjectIcon(fallbackKey);

  const IconComp = ICON_MAP.get(resolvedIcon);

  if (variant === 'bare') {
    const bareGlyphSize =
      size === 'xs'
        ? 'w-3 h-3'
        : size === 'sm'
          ? 'w-3.5 h-3.5'
          : size === 'md'
            ? 'w-4 h-4'
            : 'w-5 h-5';
    const bareEmojiSize =
      size === 'xs'
        ? 'text-[11px]'
        : size === 'sm'
          ? 'text-[12px]'
          : size === 'md'
            ? 'text-[14px]'
            : 'text-[18px]';
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
        style={{ color }}
        aria-hidden="true"
      >
        {IconComp ? (
          <IconComp className={bareGlyphSize} strokeWidth={1.9} />
        ) : isEmojiValue(resolvedIcon) ? (
          <span className={`${bareEmojiSize} leading-none`}>{resolvedIcon}</span>
        ) : (
          <Box className={bareGlyphSize} strokeWidth={1.9} />
        )}
      </span>
    );
  }

  const boxSize =
    size === 'xs'
      ? 'w-4 h-4 rounded-[4px]'
      : size === 'sm'
        ? 'w-5 h-5 rounded-[5px]'
        : size === 'md'
          ? 'w-6 h-6 rounded-[6px]'
          : 'w-8 h-8 rounded-[7px]';
  const glyphSize =
    size === 'xs'
      ? 'w-2.5 h-2.5'
      : size === 'sm'
        ? 'w-3 h-3'
        : size === 'md'
          ? 'w-3.5 h-3.5'
          : 'w-[18px] h-[18px]';
  const emojiSize =
    size === 'xs'
      ? 'text-[10px]'
      : size === 'sm'
        ? 'text-[11px]'
        : size === 'md'
          ? 'text-[13px]'
          : 'text-[16px]';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${boxSize} ${className}`}
      style={{
        backgroundColor: `${color}24`,
        color,
      }}
      aria-hidden="true"
    >
      {IconComp ? (
        <IconComp className={glyphSize} strokeWidth={1.8} />
      ) : isEmojiValue(resolvedIcon) ? (
        <span className={`${emojiSize} leading-none`}>{resolvedIcon}</span>
      ) : (
        <Box className={glyphSize} strokeWidth={1.8} />
      )}
    </span>
  );
}

interface ProjectIconColorPopoverProps {
  color: string;
  icon?: string | null;
  onChangeColor: (color: string) => void;
  onChangeIcon: (icon: string | null) => void;
  onClose: () => void;
}

export function ProjectIconColorPopover({
  color,
  icon,
  onChangeColor,
  onChangeIcon,
  onClose,
}: ProjectIconColorPopoverProps) {
  const [tab, setTab] = useState<'icons' | 'emojis'>(
    icon && isEmojiValue(icon) ? 'emojis' : 'icons'
  );
  const [search, setSearch] = useState('');
  const [hexDraft, setHexDraft] = useState(color.toUpperCase());
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(color));
  const fieldRef = useRef<HTMLDivElement>(null);
  const draggingFieldRef = useRef(false);

  useEffect(() => {
    setHexDraft(color.toUpperCase());
    setHsv((prev) => {
      const next = hexToHsv(color);
      // Preserve hue when saturation/value collapses to monochrome
      if (next[1] === 0 || next[2] === 0) return [prev[0], next[1], next[2]];
      return next;
    });
  }, [color]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const filteredIcons = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return PROJECT_ICON_LIST;
    return PROJECT_ICON_LIST.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)
    );
  }, [search]);

  const applyFieldPoint = (clientX: number, clientY: number) => {
    const el = fieldRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const nextHex = hsvToHex(hsv[0], s, v);
    setHsv([hsv[0], s, v]);
    setHexDraft(nextHex);
    onChangeColor(nextHex);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40"
        onMouseDown={(e) => {
          e.stopPropagation();
          onClose();
        }}
      />
      <div
        role="dialog"
        aria-label="Project icon and color"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="absolute left-0 top-full mt-2 z-50 w-[296px] rounded-[10px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden"
      >
        {/* Tabs: Icons | Emojis */}
        <div className="px-3 flex items-center justify-between border-b border-white/[0.06]">
          <div className="flex items-center gap-3">
            {(['icons', 'emojis'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`py-2.5 text-[12px] font-medium border-b-2 transition-colors cursor-pointer ${
                  tab === t
                    ? 'border-[#7C86E8] text-zinc-100'
                    : 'border-transparent text-muted hover:text-zinc-200'
                }`}
              >
                {t === 'icons' ? 'Icons' : 'Emojis'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close icon picker"
            className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Color controls */}
        <div className="p-3 space-y-2.5 border-b border-white/[0.06]">
          <div className="flex items-center gap-2">
            <span
              className="w-5 h-5 rounded-full border border-white/[0.15] shrink-0"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
            <span className="text-[11px] font-mono text-muted">HEX</span>
            <input
              type="text"
              value={hexDraft}
              aria-label="Hex color"
              onChange={(e) => {
                const raw = e.target.value;
                setHexDraft(raw);
                const valid = normalizeHex(raw);
                if (valid) onChangeColor(valid);
              }}
              onBlur={() => {
                const valid = normalizeHex(hexDraft);
                setHexDraft(valid ?? color.toUpperCase());
              }}
              className="w-24 h-6 px-1.5 rounded-[5px] bg-white/[0.04] border border-white/[0.08] font-mono text-[12px] text-zinc-100 focus:outline-none focus:border-[#7C86E8]/70"
            />
            {icon && (
              <button
                type="button"
                onClick={() => onChangeIcon(null)}
                className="ml-auto text-[11px] text-muted hover:text-zinc-200 cursor-pointer"
              >
                Clear icon
              </button>
            )}
          </div>

          {/* Saturation/Value field + Hue slider */}
          <div className="flex items-stretch gap-2">
            <div
              ref={fieldRef}
              onPointerDown={(e) => {
                draggingFieldRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                applyFieldPoint(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!draggingFieldRef.current) return;
                applyFieldPoint(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                draggingFieldRef.current = false;
              }}
              className="relative flex-1 h-[108px] rounded-[6px] overflow-hidden cursor-crosshair select-none"
              style={{
                backgroundColor: `hsl(${hsv[0]}, 100%, 50%)`,
                backgroundImage:
                  'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
              }}
            >
              <span
                className="pointer-events-none absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${hsv[1] * 100}%`,
                  top: `${(1 - hsv[2]) * 100}%`,
                  backgroundColor: color,
                }}
              />
            </div>

            <input
              type="range"
              min={0}
              max={360}
              value={Math.round(hsv[0])}
              aria-label="Hue"
              onChange={(e) => {
                const h = Number(e.target.value);
                const nextHex = hsvToHex(h, hsv[1], hsv[2]);
                setHsv([h, hsv[1], hsv[2]]);
                setHexDraft(nextHex);
                onChangeColor(nextHex);
              }}
              className="w-4 h-[108px] cursor-pointer appearance-none rounded-full"
              style={{
                writingMode: 'vertical-lr',
                direction: 'rtl',
                background:
                  'linear-gradient(to top, #ff0000, #ff00ff, #0000ff, #00ffff, #00ff00, #ffff00, #ff0000)',
              }}
            />
          </div>

          {/* Preset swatches */}
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            {CURATED_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Preset color ${c}`}
                onClick={() => onChangeColor(c)}
                className={`w-4 h-4 rounded-full cursor-pointer transition-transform hover:scale-110 ${
                  color.toUpperCase() === c.toUpperCase()
                    ? 'ring-2 ring-white ring-offset-1 ring-offset-[#1C1C21]'
                    : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        {/* Icon / Emoji grid */}
        {tab === 'icons' ? (
          <div className="p-2.5 space-y-2">
            <div className="relative flex items-center h-7 px-2 rounded-[6px] bg-white/[0.04] border border-white/[0.07]">
              <Search className="w-3.5 h-3.5 text-muted mr-1.5 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search icons..."
                aria-label="Search icons"
                className="w-full bg-transparent text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-8 gap-1 max-h-[168px] overflow-y-auto pr-0.5">
              {filteredIcons.map(({ id, label, Icon }) => {
                const active = icon === id;
                return (
                  <button
                    key={id}
                    type="button"
                    title={label}
                    aria-label={label}
                    onClick={() => onChangeIcon(id)}
                    className={`w-8 h-8 rounded-[6px] flex items-center justify-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/[0.14] text-white'
                        : 'text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                    }`}
                    style={active ? { color } : undefined}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-2.5 grid grid-cols-9 gap-1 max-h-[200px] overflow-y-auto">
            {PROJECT_EMOJIS.map((em) => {
              const active = icon === em;
              return (
                <button
                  key={em}
                  type="button"
                  aria-label={`Emoji ${em}`}
                  onClick={() => onChangeIcon(em)}
                  className={`w-7 h-7 rounded-[6px] flex items-center justify-center text-[15px] transition-colors cursor-pointer ${
                    active ? 'bg-white/[0.14]' : 'hover:bg-white/[0.08]'
                  }`}
                >
                  {em}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
