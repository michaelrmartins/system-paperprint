import { KeyboardEvent as ReactKeyboardEvent, ReactNode, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const sizeClasses = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
};

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, children, size = 'md' }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Remember who had focus when the dialog starts opening. This must happen
  // during render: a child with autoFocus grabs focus before any effect runs.
  const wasOpenRef = useRef(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  if (open && !wasOpenRef.current) {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
  }
  wasOpenRef.current = open;

  // Move focus into the dialog on open (unless a child used autoFocus) and
  // give it back to the element that had it when the dialog closes.
  useEffect(() => {
    if (!open) return;
    const previous = previousFocusRef.current;
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      const first = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).find((el) => !el.dataset.modalClose);
      (first ?? dialog).focus();
    }
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  // Keep Tab inside the dialog; arrow keys move between its buttons.
  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (e.key === 'Tab') {
      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }

    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    const active = document.activeElement;
    if (step === 0 || !(active instanceof HTMLButtonElement) || !dialog.contains(active)) return;
    const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:not([disabled])')).filter((b) => !b.dataset.modalClose);
    const index = buttons.indexOf(active);
    if (index === -1) return;
    e.preventDefault();
    buttons[(index + step + buttons.length) % buttons.length].focus();
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/20 dark:bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`relative w-full ${sizeClasses[size]} animate-scaleIn focus:outline-none`}
      >
        <div className="bg-white/95 dark:bg-gray-900/95 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-2xl shadow-glass dark:shadow-glass-dark overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-black/6 dark:border-white/8">
            <h2 id={titleId} className="text-[16px] font-semibold text-gray-900 dark:text-white tracking-tight">{title}</h2>
            {onClose && (
              <button
                data-modal-close="true"
                aria-label="Fechar"
                onClick={onClose}
                className="p-1.5 rounded-lg text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 transition-colors"
              >
                <X size={18} />
              </button>
            )}
          </div>
          <div className="px-6 py-5">{children}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}
