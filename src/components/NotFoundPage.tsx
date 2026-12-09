import React from 'react';
import { X } from 'lucide-react';

export function NotFoundPage({
  onClose,
  onNavigate,
}: {
  onClose: () => void;
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-[9000] bg-[#F5F5F7] overflow-y-auto">
      <div className="min-h-full max-w-2xl mx-auto px-6 py-10">
        <div className="flex items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#86868B] mb-1">
              PDF EditSpace
            </p>
            <h1 className="text-2xl font-bold text-[#1D1D1F]">Page not found</h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-white text-[#86868B] hover:text-[#1D1D1F] transition-colors shrink-0"
            aria-label="Close"
          >
            <X size={22} />
          </button>
        </div>

        <div className="bg-white rounded-3xl border border-[#D2D2D7] shadow-sm p-6 sm:p-8">
          <p className="text-sm text-[#424245] leading-relaxed mb-6">
            This URL is not a page on PDF EditSpace. Try the editor, tools, or blog instead.
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { path: '/', label: 'Editor' },
              { path: '/edit-pdf', label: 'Edit PDF' },
              { path: '/merge-pdf', label: 'Merge PDF' },
              { path: '/blog', label: 'Blog' },
            ].map((item) => (
              <a
                key={item.path}
                href={item.path}
                className="text-xs px-3 py-1.5 rounded-full border border-[#D2D2D7] bg-[#F5F5F7] hover:border-blue-500 hover:text-blue-600 transition-colors"
                onClick={(e) => {
                  e.preventDefault();
                  if (item.path === '/') onClose();
                  else onNavigate(item.path);
                }}
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
