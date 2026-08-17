import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/utils';

const TIP_MS = 1000;
const mainTipShownThisVisit = new Set<string>();

export function ToolButton({
  active,
  onClick,
  icon,
  label,
  title,
  hint,
  tipOnceOnMainClick,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  title?: string;
  /** Shorter copy shown next to the (i) icon */
  hint?: string;
  /** Main-button click shows the tip only once per page visit */
  tipOnceOnMainClick?: boolean;
}) {
  const [showTip, setShowTip] = useState(false);
  const [tipPosition, setTipPosition] = useState({ top: 0, left: 0 });
  const tipTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const infoRef = useRef<HTMLButtonElement>(null);

  const tipText = hint ?? title;
  const visitKey = tipOnceOnMainClick ? `tool-tip:${label}` : undefined;

  useEffect(() => {
    return () => {
      if (tipTimerRef.current) clearTimeout(tipTimerRef.current);
    };
  }, []);

  const flashTip = () => {
    if (!tipText || !infoRef.current) return;
    const rect = infoRef.current.getBoundingClientRect();
    setTipPosition({
      top: rect.top + rect.height / 2,
      left: rect.right + 6,
    });
    setShowTip(true);
    if (tipTimerRef.current) clearTimeout(tipTimerRef.current);
    tipTimerRef.current = setTimeout(() => setShowTip(false), TIP_MS);
  };

  const flashTipFromMainClick = () => {
    if (!tipText) return;
    if (visitKey) {
      if (mainTipShownThisVisit.has(visitKey)) return;
      mainTipShownThisVisit.add(visitKey);
    }
    flashTip();
  };

  return (
    <div className="relative flex flex-col items-center w-full">
      <button
        onClick={() => {
          onClick();
          flashTipFromMainClick();
        }}
        onMouseDown={(e) => e.preventDefault()}
        className={cn(
          'flex flex-col items-center gap-1 transition-all w-full',
          active ? 'text-blue-600' : 'text-[#86868B] hover:text-[#1D1D1F]',
        )}
      >
        <div
          className={cn(
            'w-12 h-12 rounded-xl flex items-center justify-center transition-all',
            active ? 'bg-blue-50 shadow-inner' : 'bg-transparent hover:bg-[#F5F5F7]',
          )}
        >
          {icon}
        </div>
        <span className="text-[10px] font-medium">{label}</span>
      </button>

      {tipText && (
        <button
          ref={infoRef}
          type="button"
          aria-label={`About ${label}`}
          className="absolute top-6 left-1/2 z-10 ml-[22px] flex h-3.5 w-3.5 -translate-y-1/2 items-center justify-center rounded-full bg-[#E8E8ED] text-[8px] font-bold leading-none text-[#424245] shadow-sm hover:bg-[#D2D2D7]"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            flashTip();
          }}
        >
          i
        </button>
      )}

      {showTip && tipText && createPortal(
        <div
          role="tooltip"
          style={{
            position: 'fixed',
            top: tipPosition.top,
            left: tipPosition.left,
            transform: 'translateY(-50%)',
            zIndex: 9999,
          }}
          className="max-w-[9.5rem] rounded border border-gray-300 bg-white px-2 py-1.5 text-[10px] leading-snug text-gray-800 shadow-md pointer-events-none"
        >
          {tipText}
        </div>,
        document.body,
      )}
    </div>
  );
}
