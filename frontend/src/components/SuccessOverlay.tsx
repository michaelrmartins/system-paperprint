import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SuccessInfo {
  operationId: number;
  sheets: number;
  name: string;
}

interface SuccessOverlayProps {
  info: SuccessInfo | null;
  onDone: () => void;
}

const VISIBLE_MS = 2800;
const EXIT_MS = 500;

// Compact pill centered inside the top bar (h-14). Non-blocking: pointer-events
// are disabled so the operator can start the next identification right away.
export function SuccessOverlay({ info, onDone }: SuccessOverlayProps) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!info) return;
    setLeaving(false);
    const exitTimer = setTimeout(() => setLeaving(true), VISIBLE_MS);
    const doneTimer = setTimeout(onDone, VISIBLE_MS + EXIT_MS);
    return () => { clearTimeout(exitTimer); clearTimeout(doneTimer); };
  }, [info, onDone]);

  if (!info) return null;

  return createPortal(
    <div className="fixed inset-x-0 top-0 h-14 z-50 flex items-center justify-center px-40 pointer-events-none" role="status" aria-live="polite">
      <div
        key={info.operationId}
        className={`flex items-center gap-2 h-9 pl-1.5 pr-4 max-w-full rounded-full bg-gradient-to-b from-emerald-600/95 to-emerald-700/95 backdrop-blur-xl border border-white/25 shadow-[0_6px_20px_rgba(5,150,105,0.35)] transition-[opacity,transform] ease-out ${
          leaving ? 'opacity-0 -translate-y-2 duration-500' : 'opacity-100 translate-y-0 motion-safe:animate-dropIn'
        }`}
      >
        <span className="shrink-0 w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
          <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={3}
              d="M5 13l4 4L19 7"
              strokeDasharray={24}
              className="motion-safe:animate-drawCheck"
            />
          </svg>
        </span>
        <span className="shrink-0 text-[13px] font-semibold text-white">Impressão registrada</span>
        <span className="min-w-0 truncate text-[12px] text-white/90">
          · {info.sheets} {info.sheets === 1 ? 'folha' : 'folhas'} · {info.name} · #{info.operationId}
        </span>
      </div>
    </div>,
    document.body,
  );
}
