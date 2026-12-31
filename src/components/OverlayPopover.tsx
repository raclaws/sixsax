import { useEffect } from 'react';
import { X } from 'lucide-react';
import { KbdTokens } from './Icons';

interface OverlayPopoverProps {
  ariaLabel: string;
  title?: string;
  shortcutTokens?: string[];
  onClose: () => void;
  closeLabel?: string;
  widthClass?: string;
  hideHeader?: boolean;
  handleEscape?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function OverlayPopover({
  ariaLabel,
  title,
  shortcutTokens,
  onClose,
  closeLabel,
  widthClass = 'w-[376px]',
  hideHeader = false,
  handleEscape = true,
  footer,
  children,
}: OverlayPopoverProps) {
  useEffect(() => {
    if (!handleEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEscape, onClose]);

  return (
    <div
      className="fixed inset-0 z-50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={ariaLabel}
        className={`fixed top-[88px] right-5 max-w-[calc(100vw-24px)] ${widthClass} max-h-[calc(100vh-108px)] flex flex-col rounded-[10px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden`}
      >
        {!hideHeader && (
          <div className="px-4 h-10 flex items-center justify-between border-b border-white/[0.06] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[13px] font-semibold text-zinc-100 truncate">
                {title ?? ariaLabel}
              </span>
              {shortcutTokens && <KbdTokens tokens={shortcutTokens} />}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel ?? `Close ${ariaLabel.toLowerCase()}`}
              className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="overflow-y-auto min-h-0 flex-1">{children}</div>

        {footer && (
          <div className="px-4 h-10 border-t border-white/[0.06] bg-[#16161A] flex items-center justify-between gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
