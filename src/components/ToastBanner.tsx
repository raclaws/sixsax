import { X } from 'lucide-react';
import { ToastNotice } from '../types/issue';
import { KbdTokens } from './Icons';

interface ToastBannerProps {
  toast: ToastNotice | null;
  onUndo: () => void;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onUndo, onDismiss }: ToastBannerProps) {
  if (!toast) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-3 h-9 px-3.5 rounded-[8px] bg-[#181B24] border border-white/[0.11] cadence-overlay cadence-overlay-in text-[12px] text-zinc-200">
      <span>{toast.message}</span>
      {toast.canUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex items-center gap-1.5 text-[#8A94F0] hover:text-white font-medium cursor-pointer"
        >
          <span>Undo</span>
          <KbdTokens tokens={['Z']} />
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-muted hover:text-zinc-200 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
