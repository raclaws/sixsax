import { useEffect } from 'react';
import { X } from 'lucide-react';
import { ActionDef } from '../types/issue';
import { KbdTokens } from './Icons';

interface ShortcutHelpModalProps {
  actions: ActionDef[];
  onClose: () => void;
}

const CATEGORIES: ActionDef['category'][] = [
  'Navigation',
  'Issue',
  'Project',
  'Selection',
  'Workspace',
];

export function ShortcutHelpModal({ actions, onClose }: ShortcutHelpModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Keyboard shortcuts"
        className="w-full max-w-[640px] mx-4 rounded-[10px] bg-[#151821] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden"
      >
        <div className="px-5 h-12 flex items-center justify-between border-b border-white/[0.07]">
          <h2 className="text-[14px] font-semibold text-zinc-100">
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="p-1.5 rounded-[5px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-6 max-h-[70vh] overflow-y-auto">
          {CATEGORIES.map((category) => {
            const catActions = actions.filter(
              (a) => a.category === category && a.shortcutDisplay
            );
            if (catActions.length === 0) return null;
            return (
              <div key={category} className="space-y-2">
                <h3 className="text-[11px] font-medium text-muted pb-1 border-b border-white/[0.06]">
                  {category}
                </h3>
                <div className="space-y-1.5">
                  {catActions.map((action) => (
                    <div
                      key={action.id}
                      className="flex items-center justify-between gap-3 py-1 text-[12px]"
                    >
                      <span className="text-zinc-300">{action.label}</span>
                      <KbdTokens tokens={action.shortcutDisplay} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-2.5 border-t border-white/[0.06] bg-white/[0.015] flex items-center justify-between gap-3 text-[11px] text-muted">
          <span>Switch Issues view tabs (Active, Backlog, All Issues, saved views)</span>
          <KbdTokens tokens={['Alt', '1–9']} />
        </div>
      </div>
    </div>
  );
}
