import React from 'react';
import { X } from 'lucide-react';
import { BLOG_POSTS, listToolPages, type SeoPageDefinition } from '../content/seoPages';

export function BlogIndex({
  posts = BLOG_POSTS,
  className,
  onOpenPost,
  onNavigate,
}: {
  posts?: SeoPageDefinition[];
  className?: string;
  /** Prefer this when the parent passes a post-path handler. */
  onOpenPost?: (path: string) => void;
  /** Alias for onOpenPost (same signature). */
  onNavigate?: (path: string) => void;
}) {
  const open = onOpenPost ?? onNavigate;
  const sorted = [...posts].sort((a, b) =>
    (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''),
  );

  return (
    <nav className={className} aria-label="Blog posts">
      <ul className="space-y-4">
        {sorted.map((post) => (
          <li key={post.path}>
            <a
              href={post.path}
              className="block group rounded-2xl border border-[#D2D2D7] bg-[#F5F5F7]/px-5 py-5 sm:px-6 sm:py-6 hover:bg-white transition-colors"
              onClick={(e) => {
                e.preventDefault();
                if (open) open(post.path);
                else {
                  window.history.pushState({}, '', post.path);
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
            >
              <span className="block text-sm font-medium text-[#1D1D1F] group-hover:text-blue-600">
                {post.h1}
              </span>
              <span className="block text-sm text-[#424245] mt-1 leading-relaxed line-clamp-2">
                {post.intro}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Full-page blog index overlay (wired by App as route.kind === 'blog-index'). */
export function BlogIndexPage({
  onClose,
  onOpenPost,
  onNavigate,
}: {
  onClose?: () => void;
  onOpenPost?: (path: string) => void;
  onNavigate?: (path: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-[9000] bg-[#F5F5F7] overflow-y-auto">
      <div className="min-h-full max-w-2xl mx-auto px-6 py-10">
        <div className="flex items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#86868B] mb-1">
              PDF EditSpace
            </p>
            <h1 className="text-2xl font-bold text-[#1D1D1F]">Blog</h1>
            <p className="text-sm text-[#86868B] mt-2 leading-relaxed">
              How-to guides for annotating, merging, splitting, and converting PDFs in your browser.
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full hover:bg-white text-[#86868B] hover:text-[#1D1D1F] transition-colors shrink-0"
              aria-label="Close"
            >
              <X size={22} />
            </button>
          )}
        </div>

        <section className="mb-6" aria-label="PDF tools">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#86868B] mb-2">
            Tools
          </p>
          <div className="flex flex-wrap gap-2">
            {listToolPages().map((tool) => (
              <a
                key={tool.path}
                href={tool.path}
                className="text-xs px-4 py-2 rounded-full border border-[#D2D2D7] bg-white text-[#424245] hover:border-blue-500 hover:text-blue-600 transition-colors"
                onClick={(e) => {
                  e.preventDefault();
                  const open = onOpenPost ?? onNavigate;
                  if (open) open(tool.path);
                  else {
                    window.history.pushState({}, '', tool.path);
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }
                }}
              >
                {tool.label || tool.h1}
              </a>
            ))}
          </div>
        </section>

        <div className="bg-white rounded-3xl border border-[#D2D2D7] shadow-sm p-6 sm:p-8">
          <BlogIndex
            posts={BLOG_POSTS}
            onOpenPost={onOpenPost}
            onNavigate={onNavigate}
          />
        </div>

        {onClose && (
          <div className="mt-6 flex text-[11px] text-[#86868B]">
            <button
              type="button"
              onClick={onClose}
              className="hover:text-[#1D1D1F] ml-auto"
            >
              Back to website
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
