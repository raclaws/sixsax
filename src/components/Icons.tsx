import {
  IssuePriority,
  IssueStatus,
  ProjectHealth,
  ProjectStatus,
  ProjectStatusCategory,
  StatusCategory,
} from '../types/issue';

const DEFAULT_CATEGORY_BY_STATUS: Record<string, StatusCategory> = {
  triage: 'triage',
  backlog: 'backlog',
  todo: 'unstarted',
  in_progress: 'started',
  done: 'completed',
  canceled: 'canceled',
};

const DEFAULT_COLOR_BY_CATEGORY: Record<StatusCategory, string> = {
  triage: '#F59E0B',
  backlog: '#71717A',
  unstarted: '#A1A1AA',
  started: '#EAB308',
  completed: '#5E6AD2',
  canceled: '#71717A',
};

function renderPieWedgePath(progress: number, r = 4): string {
  const p = Math.max(0.08, Math.min(0.95, progress));
  const angle = p * 2 * Math.PI;
  const cx = 8;
  const cy = 8;
  const x = cx + r * Math.sin(angle);
  const y = cy - r * Math.cos(angle);
  const largeArc = p > 0.5 ? 1 : 0;
  return `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${largeArc} 1 ${x.toFixed(3)} ${y.toFixed(3)} Z`;
}

export function StatusIcon({
  status,
  category,
  color,
  startedProgress,
  className = 'w-4 h-4',
}: {
  status: IssueStatus;
  category?: StatusCategory;
  color?: string;
  startedProgress?: number;
  className?: string;
}) {
  const resolvedCategory: StatusCategory =
    category ?? DEFAULT_CATEGORY_BY_STATUS[status] ?? 'unstarted';
  const resolvedColor = color ?? DEFAULT_COLOR_BY_CATEGORY[resolvedCategory];

  switch (resolvedCategory) {
    case 'triage':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill={resolvedColor} />
          <path
            d="M4.8 8h6.4M6.6 6.2 4.8 8l1.8 1.8M9.4 6.2 11.2 8l-1.8 1.8"
            stroke="#0E0E10"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'backlog':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle
            cx="8"
            cy="8"
            r="6"
            stroke={resolvedColor}
            strokeWidth="1.5"
            strokeDasharray="1.8 2.2"
          />
        </svg>
      );
    case 'unstarted':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke={resolvedColor} strokeWidth="1.5" />
        </svg>
      );
    case 'started':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke={resolvedColor} strokeWidth="1.5" />
          <path d={renderPieWedgePath(startedProgress ?? 0.5, 4)} fill={resolvedColor} />
        </svg>
      );
    case 'completed':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill={resolvedColor} />
          <path
            d="M5.2 8.2 7.1 10.1 11 6.1"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'canceled':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle
            cx="8"
            cy="8"
            r="6"
            stroke={resolvedColor}
            strokeOpacity="0.85"
            strokeWidth="1.5"
          />
          <path
            d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4"
            stroke={resolvedColor}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

const DEFAULT_PROJECT_CATEGORY_BY_STATUS: Record<string, ProjectStatusCategory> = {
  backlog: 'backlog',
  planned: 'planned',
  in_progress: 'started',
  paused: 'paused',
  completed: 'completed',
  canceled: 'canceled',
};

const DEFAULT_COLOR_BY_PROJECT_CATEGORY: Record<ProjectStatusCategory, string> = {
  backlog: '#71717A',
  planned: '#A1A1AA',
  started: '#F59E0B',
  paused: '#71717A',
  completed: '#5E6AD2',
  canceled: '#52525B',
};

export function ProjectStatusIcon({
  status,
  category,
  color,
  progress,
  className = 'w-4 h-4',
}: {
  status: ProjectStatus;
  category?: ProjectStatusCategory;
  color?: string;
  progress?: number;
  className?: string;
}) {
  const resolvedCategory: ProjectStatusCategory =
    category ?? DEFAULT_PROJECT_CATEGORY_BY_STATUS[status] ?? 'planned';
  const strokeColor = color ?? DEFAULT_COLOR_BY_PROJECT_CATEGORY[resolvedCategory];

  switch (resolvedCategory) {
    case 'backlog':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle
            cx="8"
            cy="8"
            r="6"
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeDasharray="1.8 2.4"
          />
        </svg>
      );
    case 'planned':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle
            cx="8"
            cy="8"
            r="6"
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeDasharray="2 2"
          />
        </svg>
      );
    case 'started': {
      const wedge =
        progress === undefined
          ? 'M8 4a4 4 0 0 1 0 8V4Z'
          : progress <= 0
            ? null
            : progress >= 0.99
              ? null
              : renderPieWedgePath(progress, 4);
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke={strokeColor} strokeWidth="1.5" />
          {progress !== undefined && progress >= 0.99 ? (
            <circle cx="8" cy="8" r="4" fill={strokeColor} />
          ) : wedge ? (
            <path d={wedge} fill={strokeColor} />
          ) : null}
        </svg>
      );
    }
    case 'paused':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke={strokeColor} strokeWidth="1.5" />
          <path
            d="M6.5 5.6v4.8M9.5 5.6v4.8"
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'completed':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill={strokeColor} />
          <path
            d="M5.2 8.2 7.1 10.1 11 6.1"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'canceled':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke={strokeColor} strokeWidth="1.5" />
          <path
            d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4"
            stroke={strokeColor}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

export function ProjectHealthIcon({
  health,
  className = 'w-4 h-4',
}: {
  health: ProjectHealth | null | undefined;
  className?: string;
}) {
  switch (health) {
    case 'on_track':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="#22C55E" fillOpacity="0.16" stroke="#22C55E" strokeWidth="1.4" />
          <path
            d="M5.3 8.1 7.1 9.9 10.8 6.2"
            stroke="#22C55E"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'at_risk':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="#F59E0B" fillOpacity="0.16" stroke="#F59E0B" strokeWidth="1.4" />
          <path
            d="M8 5v3.6M8 10.8v.4"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'off_track':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="#EF4444" fillOpacity="0.16" stroke="#EF4444" strokeWidth="1.4" />
          <path
            d="m5.9 5.9 4.2 4.2m0-4.2-4.2 4.2"
            stroke="#EF4444"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle
            cx="8"
            cy="8"
            r="6"
            stroke="#71717A"
            strokeWidth="1.4"
            strokeDasharray="2.2 2.2"
          />
        </svg>
      );
  }
}

export function MilestoneDiamondIcon({
  state,
  className = 'w-3.5 h-3.5',
}: {
  state: 'completed' | 'active' | 'upcoming';
  className?: string;
}) {
  if (state === 'completed') {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path
          d="M8 1.8 14.2 8 8 14.2 1.8 8 8 1.8Z"
          fill="#5E6AD2"
          stroke="#7C86E8"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (state === 'active') {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path
          d="M8 2.2 13.8 8 8 13.8 2.2 8 8 2.2Z"
          stroke="#F59E0B"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 2.2 13.8 8 8 13.8 2.2 8 8 2.2Z"
        stroke="#8B8E98"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PriorityIcon({
  priority,
  className = 'w-4 h-4',
}: {
  priority: IssuePriority;
  className?: string;
}) {
  if (priority === 'urgent') {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <rect x="2" y="2" width="12" height="12" rx="3" fill="#EF4444" />
        <path
          d="M8 4.6v4.2M8 11.2v.4"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (priority === 'none') {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path
          d="M3 8h2M7 8h2M11 8h2"
          stroke="#52525B"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const level = priority === 'high' ? 3 : priority === 'medium' ? 2 : 1;
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <rect
        x="2.5"
        y="9.5"
        width="2.3"
        height="4"
        rx="0.6"
        fill={level >= 1 ? (level === 3 ? '#E6E8EC' : '#A1A1AA') : '#3F3F46'}
      />
      <rect
        x="6.8"
        y="6.5"
        width="2.3"
        height="7"
        rx="0.6"
        fill={level >= 2 ? (level === 3 ? '#E6E8EC' : '#A1A1AA') : '#3F3F46'}
      />
      <rect
        x="11.1"
        y="3"
        width="2.3"
        height="10.5"
        rx="0.6"
        fill={level >= 3 ? '#E6E8EC' : '#3F3F46'}
      />
    </svg>
  );
}

export function KbdTokens({
  tokens,
  className = '',
}: {
  tokens?: string[];
  className?: string;
}) {
  if (!tokens || tokens.length === 0) return null;
  return (
    <span className={`inline-flex items-center gap-1 shrink-0 ${className}`}>
      {tokens.map((t, idx) => (
        <kbd
          key={`${t}-${idx}`}
          className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono font-medium leading-none text-zinc-400 bg-white/[0.05] border border-white/[0.1] rounded-[4px]"
        >
          {t}
        </kbd>
      ))}
    </span>
  );
}
