import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CURATED_COLORS } from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';

interface SaveViewModalProps {
  onClose: () => void;
}

export function SaveViewModal({ onClose }: SaveViewModalProps) {
  const isProjects = workspaceStore.activeView === 'projects';
  const [name, setName] = useState('');
  const [color, setColor] = useState(CURATED_COLORS[0]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const ruleCount = isProjects
    ? workspaceStore.activeProjectFilters.length
    : workspaceStore.activeFilters.length;

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    if (isProjects) {
      workspaceStore.saveProjectView(name, color);
    } else {
      workspaceStore.saveCurrentAsCustomView(name, color);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[18vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={submit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        }}
        role="dialog"
        aria-label={isProjects ? 'Save project view' : 'Save custom view'}
        className="w-full max-w-[400px] mx-4 rounded-[10px] bg-[#151821] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden"
      >
        <div className="px-4 h-10 flex items-center justify-between border-b border-white/[0.06]">
          <span className="text-[12px] font-medium text-zinc-300">
            {isProjects ? 'Save project view' : 'Save custom view'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="View name (e.g. Urgent Bugs Due Soon)..."
            className="w-full h-9 px-3 rounded-[6px] bg-[#0B0C0F] border border-white/[0.09] focus:border-[#5E6AD2]/70 text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none"
          />

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted">Color</span>
            <div className="flex items-center gap-1.5">
              {CURATED_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-4 h-4 rounded-[4px] cursor-pointer ${
                    color === c
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#151821]'
                      : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="text-[11px] text-muted">
            Captures {ruleCount} filter {ruleCount === 1 ? 'rule' : 'rules'} and
            current display options.
          </div>
        </div>

        <div className="px-4 h-11 flex items-center justify-end gap-2 border-t border-white/[0.06] bg-[#111318]">
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-3 rounded-[6px] text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="h-7 px-3.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-40 disabled:pointer-events-none text-[12px] font-medium text-white cursor-pointer"
          >
            Save view
          </button>
        </div>
      </form>
    </div>
  );
}
