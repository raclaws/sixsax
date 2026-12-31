import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { X } from 'lucide-react';
import { workspaceStore } from '../store/workspaceStore';

export const DeclineTriageModal = observer(function DeclineTriageModal() {
  const ids = workspaceStore.pendingDeclineIds;
  const [reason, setReason] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setReason('');
    inputRef.current?.focus();
  }, [ids.length]);

  if (ids.length === 0) return null;

  const isSingle = ids.length === 1;
  const issue = isSingle ? workspaceStore.issuesById.get(ids[0]) ?? null : null;
  const cancelState = workspaceStore.getStatusDef(
    workspaceStore.getCategoryDefaultStatusId('canceled')
  );

  const handleClose = () => workspaceStore.clearPendingDecline();
  const handleConfirm = () => {
    workspaceStore.confirmDeclineTriage(reason);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[18vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Decline from triage"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            handleClose();
          } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            handleConfirm();
          }
        }}
        className="w-full max-w-[440px] mx-4 rounded-[10px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden"
      >
        <div className="px-4 h-11 flex items-center justify-between border-b border-white/[0.06]">
          <span className="text-[13px] font-semibold text-zinc-100">
            {isSingle ? 'Decline issue' : `Decline ${ids.length} issues`}
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close decline dialog"
            className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-[12px] text-zinc-300 leading-relaxed">
            {isSingle && issue ? (
              <>
                Move <span className="font-mono text-zinc-100">{issue.id}</span>{' '}
                (<span className="text-zinc-100">{issue.title}</span>) out of Triage to{' '}
                <span className="text-zinc-100 font-medium">{cancelState.name}</span>?
                The issue is kept and not deleted.
              </>
            ) : (
              <>
                Move <span className="text-zinc-100 font-medium">{ids.length} issues</span>{' '}
                out of Triage to{' '}
                <span className="text-zinc-100 font-medium">{cancelState.name}</span>?
                Issues are kept and not deleted.
              </>
            )}
          </p>

          <textarea
            ref={inputRef}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Optional note or reason for declining..."
            rows={2}
            className="w-full p-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-100 placeholder:text-muted resize-none focus:outline-none"
          />
        </div>

        <div className="px-4 h-12 flex items-center justify-between border-t border-white/[0.06] bg-[#16161A]">
          <span className="text-[11px] text-muted">Undo anytime with Z</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="h-7 px-3 rounded-[6px] text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="h-7 px-3.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[12px] font-medium text-white cursor-pointer"
            >
              Decline
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
