import React from 'react';
import { X } from 'lucide-react';
import { BLOG_POSTS, type SeoPageDefinition } from '../content/seoPages';

function formatPublishedAt(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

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
              className="block group rounded-2xl border border-[#D2D2D7] bg-[#F5F5F7]/px-4 py-3 hover:bg-white transition-colors"
              onClick={(e) => {
                e.preventDefault();
                if (open) open(post.path);
                else {
                  window.history.pushState({}, '', post.path);
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
            >
              {post.publishedAt && (
                <time
                  dateTime={post.publishedAt}
                  className="text-[11px] text-[#86868B]"
                >
                  {formatPublishedAt(post.publishedAt)}
                </time>
              )}
              <span className="block text-sm font-medium text-[#1D1D1F] group-hover:text-blue-600 mt-0.5">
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
