import React from 'react';
import { X } from 'lucide-react';
import {
  CtaAction,
  SeoPage,
  ctaActionToHref,
  getSeoPageByPath,
  isBlogPost,
} from '../content/seoPages';

function SectionBody({ body }: { body: string | string[] }) {
  if (Array.isArray(body)) {
    return (
      <ul className="list-disc pl-5 space-y-1">
        {body.map((item) => (
          <li key={item.slice(0, 64)}>{item}</li>
        ))}
      </ul>
    );
  }
  return <p>{body}</p>;
}

function RelatedLinks({
  paths,
  onNavigate,
}: {
  paths: string[];
  onNavigate?: (path: string) => void;
}) {
  const items = paths.map((path) => {
    const page = getSeoPageByPath(path);
    return {
      path,
      label: page?.label || page?.h1 || path,
    };
  });

  if (items.length === 0) return null;

  return (
    <section className="mb-2">
      <h2 className="text-base font-semibold text-[#1D1D1F] mb-3">Related</h2>
      <ul className="flex flex-wrap gap-2">
        {items.map(({ path, label }) => (
          <li key={path}>
            <a
              href={path}
              className="inline-flex items-center px-4 py-2.5 rounded-full border border-[#D2D2D7] bg-[#F5F5F7] text-sm text-[#424245] hover:border-blue-500 hover:text-blue-600 transition-colors"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigate) onNavigate(path);
                else {
                  window.history.pushState({}, '', path);
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SeoPageLayout({
  page,
  onClose,
  onCta,
  onNavigate,
}: {
  page: SeoPage;
  onClose?: () => void;
  onCta?: (action: CtaAction) => void;
  onNavigate?: (path: string) => void;
}) {
  const ctaHref = page.ctaAction ? ctaActionToHref(page.ctaAction) : '/';

  const go = (path: string) => {
    if (onNavigate) onNavigate(path);
    else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleCta = (e: React.MouseEvent) => {
    if (page.ctaAction && onCta) {
      e.preventDefault();
      onCta(page.ctaAction);
      return;
    }
    if (page.ctaAction) {
      e.preventDefault();
      go(ctaHref);
    }
  };

  return (
    <div className="fixed inset-0 z-[9000] bg-[#F5F5F7] overflow-y-auto">
      <div className="min-h-full max-w-2xl mx-auto px-6 py-10">
        <div className="flex items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#86868B] mb-1">
              PDF EditSpace
            </p>
            <p className="text-[11px] text-[#86868B] mb-1">Professional PDF Editor</p>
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

        <article className="bg-white rounded-3xl border border-[#D2D2D7] shadow-sm p-6 sm:p-8">
          <header className="mb-6">
            <h1 className="text-2xl font-bold text-[#1D1D1F]">{page.h1}</h1>
            <p className="text-sm text-[#86868B] mt-3 leading-relaxed">{page.intro}</p>
            {page.ctaLabel && page.ctaAction && (
              <div className="mt-5">
                <a
                  href={ctaHref}
                  onClick={handleCta}
                  className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#0071E3] text-white text-sm font-medium hover:bg-[#0077ED] transition-colors"
                >
                  {page.ctaLabel}
                </a>
              </div>
            )}
          </header>

          <main>
            {page.sections.map((section) => (
              <section key={section.title} className="mb-8">
                <h2 className="text-base font-semibold text-[#1D1D1F] mb-2">
                  {section.title}
                </h2>
                <div className="text-sm text-[#424245] leading-relaxed space-y-2">
                  <SectionBody body={section.body} />
                </div>
              </section>
            ))}

            {!isBlogPost(page) && page.faqs.length > 0 && (
              <section className="mb-8">
                <h2 className="text-base font-semibold text-[#1D1D1F] mb-3">
                  Frequently asked questions
                </h2>
                <div className="space-y-3">
                  {page.faqs.map((faq) => (
                    <details
                      key={faq.q}
                      className="group rounded-2xl border border-[#D2D2D7] bg-[#F5F5F7]/px-5 py-4 sm:px-6 sm:py-5"
                    >
                      <summary className="cursor-pointer text-sm font-medium text-[#1D1D1F] list-none flex items-center justify-between gap-3 leading-snug">
                        <span className="pr-2 py-0.5">{faq.q}</span>
                        <span className="text-[#86868B] group-open:rotate-45 transition-transform text-lg leading-none shrink-0">
                          +
                        </span>
                      </summary>
                      <p className="mt-3 pt-3 border-t border-[#E5E5EA] text-sm text-[#424245] leading-relaxed">
                        {faq.a}
                      </p>
                    </details>
                  ))}
                </div>
              </section>
            )}

            {page.relatedPaths.length > 0 && (
              <RelatedLinks paths={page.relatedPaths} onNavigate={onNavigate} />
            )}
          </main>

          {page.ctaLabel && (
            <div className="mt-8 pt-6 border-t border-[#D2D2D7]">
              <a
                href={ctaHref}
                onClick={handleCta}
                className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#0071E3] text-white text-sm font-medium hover:bg-[#0077ED] transition-colors"
              >
                {page.ctaLabel}
              </a>
            </div>
          )}
        </article>

        <div className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-[#86868B]">
          <a
            href="/about"
            className="hover:text-[#1D1D1F]"
            onClick={(e) => {
              e.preventDefault();
              go('/about');
            }}
          >
            About
          </a>
          <a
            href="/blog"
            className="hover:text-[#1D1D1F]"
            onClick={(e) => {
              e.preventDefault();
              go('/blog');
            }}
          >
            Blog
          </a>
          <a
            href="/contact"
            className="hover:text-[#1D1D1F]"
            onClick={(e) => {
              e.preventDefault();
              go('/contact');
            }}
          >
            Contact
          </a>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="hover:text-[#1D1D1F] ml-auto"
            >
              Back to website
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
