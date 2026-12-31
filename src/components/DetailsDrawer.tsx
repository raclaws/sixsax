import { X } from 'lucide-react';
import { KbdTokens } from './Icons';

export interface DetailsDrawerTab {
  id: string;
  label: string;
}

interface DetailsDrawerProps {
  title: string;
  ariaLabel: string;
  subtitle?: string;
  onClose: () => void;
  closeLabel?: string;
  tabs?: DetailsDrawerTab[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function DetailsDrawer({
  title,
  ariaLabel,
  subtitle,
  onClose,
  closeLabel,
  tabs,
  activeTab,
  onTabChange,
  footer,
  children,
}: DetailsDrawerProps) {
  return (
    <aside
      aria-label={ariaLabel}
      className="w-[288px] shrink-0 border-l border-white/[0.06] bg-[#131316] flex flex-col min-h-0 overflow-hidden"
    >
      <div className="px-4 h-10 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[12px] font-medium text-zinc-200 truncate">
            {title}
          </span>
          {subtitle && (
            <span className="text-[11px] font-mono tabular-nums text-muted shrink-0">
              {subtitle}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <KbdTokens tokens={['⌘', 'I']} className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel ?? `Hide ${title.toLowerCase()}`}
            title={`Hide ${title.toLowerCase()} (⌘I)`}
            className="p-1 -mr-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {tabs && tabs.length > 0 && onTabChange && (
        <div
          role="tablist"
          aria-label={`${title} tabs`}
          className="px-4 pt-3 pb-2 shrink-0"
        >
          <div className="flex items-center p-0.5 rounded-[6px] bg-white/[0.04] overflow-x-auto gap-0.5">
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex-1 h-6 px-2 rounded-[4px] text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? 'bg-white/[0.1] text-zinc-100'
                      : 'text-muted hover:text-zinc-300'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-3 min-h-0">{children}</div>

      {footer && (
        <div className="px-4 py-3 border-t border-white/[0.06] shrink-0">
          {footer}
        </div>
      )}
    </aside>
  );
}
