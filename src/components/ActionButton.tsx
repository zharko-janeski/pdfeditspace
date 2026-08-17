import React from 'react';

export function ActionButton({
  icon,
  label,
  onClick,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  badge?: string;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3 w-full p-3 rounded-xl hover:bg-[#F5F5F7] transition-all text-sm font-medium text-[#424245]"
    >
      <div className="text-blue-600">{icon}</div>
      <span className="flex items-baseline gap-1.5">
        {label}
        {badge && (
          <span className="text-[10px] font-normal text-[#86868B] lowercase tracking-wide">
            {badge}
          </span>
        )}
      </span>
    </button>
  );
}
