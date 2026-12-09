import React from 'react';
import { X } from 'lucide-react';
import { PDF_TO_WORD_MAX_PAGES } from '../lib/pdfToWordLimits';

export type InfoPageId = 'usage' | 'terms' | 'privacy';

export const INFO_PAGES: { id: InfoPageId; path: string; label: string; title: string }[] = [
  { id: 'usage', path: '/usage', label: 'How to use', title: 'How to use PDF EditSpace' },
  { id: 'terms', path: '/terms', label: 'Terms', title: 'Terms of Use' },
  { id: 'privacy', path: '/privacy', label: 'Privacy', title: 'Privacy Policy' },
];

export function pathToInfoPage(pathname: string): InfoPageId | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const match = INFO_PAGES.find(p => p.path === clean);
  return match?.id ?? null;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-base font-semibold text-[#1D1D1F] mb-2">{title}</h2>
      <div className="text-sm text-[#424245] leading-relaxed space-y-2">{children}</div>
    </section>
  );
}

function UsageContent() {
  return (
    <>
      <p className="text-sm text-[#86868B] mb-6">
        Quick guide to editing PDFs and converting files in your browser.
      </p>
      <Section title="Open a PDF">
        <p>Drop a PDF on the upload area or click to browse. Use the tools on the left to edit the page.</p>
      </Section>
      <Section title="Editing tools">
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Text</strong> - click to place text; use Bold, Italic, Size, and Font in the sidebar.</li>
          <li><strong>Erase</strong> - brush or square cover (hides content; does not permanently delete PDF text).</li>
          <li><strong>Draw</strong> - arrows and shapes.</li>
          <li><strong>Marker</strong> - highlighter for emphasis.</li>
          <li><strong>Image</strong> - insert a picture onto the page.</li>
        </ul>
      </Section>
      <Section title="Quick actions">
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Download</strong> - save your edited PDF.</li>
          <li><strong>Merge / Split / Rotate</strong> - rearrange pages.</li>
          <li><strong>PDF to Word</strong> (beta) - convert to an editable .docx (up to {PDF_TO_WORD_MAX_PAGES} pages, 20 MB).</li>
          <li><strong>Word to PDF</strong> (beta) - convert a .docx back to PDF.</li>
        </ul>
      </Section>
      <Section title="Tip">
        <p>
          PDF ↔ Word conversion is automatic and may need a quick edit afterward.
          Always review tables, headers, and numbers in Word or PDF before sending important documents.
        </p>
      </Section>
    </>
  );
}

function TermsContent() {
  return (
    <>
      <p className="text-sm text-[#86868B] mb-6">Last updated: May 8, 2026</p>
      <Section title="1. Acceptance">
        <p>
          &quot;PDF EditSpace&quot; and &quot;this website&quot; mean the PDF EditSpace website and the tools provided on it.
          By using this website, you agree to these Terms of Use. If you do not agree, do not use this website.
        </p>
      </Section>
      <Section title="2. The website">
        <p>
          PDF EditSpace provides browser-based tools on this website to view, edit, merge, split, rotate, and convert PDF and Word documents.
          Features may change, and some capabilities are offered as beta.
        </p>
      </Section>
      <Section title="3. As-is / no warranty">
        <p>
          This website is provided “as is” and “as available” without warranties of any kind, express or implied,
          including accuracy of conversions, fitness for a particular purpose, or uninterrupted availability.
        </p>
      </Section>
      <Section title="4. Your responsibility">
        <p>
          You are solely responsible for reviewing all output before relying on it. Conversion and editing may introduce
          errors (layout, tables, characters, missing content). Do not use this website as the only check for legal,
          financial, medical, or other critical documents.
        </p>
      </Section>
      <Section title="5. Limitation of liability">
        <p>
          To the maximum extent permitted by law, PDF EditSpace and its operators are not responsible for anything arising
          from your use of this website - including conversion mistakes, data loss, errors, downtime, or loss of data,
          profits, or business. Use is at your own risk. If you do not accept this, do not use this website.
        </p>
      </Section>
      <Section title="6. Acceptable use">
        <p>
          You may not use this website for unlawful content, to infringe others’ rights, to attack or overload the website,
          or to attempt unauthorized access to systems or data.
        </p>
      </Section>
      <Section title="7. Limits">
        <p>
          PDF to Word conversion on this website is limited (currently {PDF_TO_WORD_MAX_PAGES} pages and 20 MB per file).
          We may change these limits in the future. If we do, updated Terms will apply and you will need to accept them.
        </p>
      </Section>
      <Section title="8. Changes">
        <p>
          We may update these Terms. Continued use after changes means you accept the updated Terms.
          If you have questions, use the Contact page on this website.
        </p>
      </Section>
    </>
  );
}

function PrivacyContent() {
  return (
    <>
      <p className="text-sm text-[#86868B] mb-6">Last updated: May 8, 2026</p>
      <Section title="1. Document processing">
        <p>
          Editing, merge, split, rotate, and most conversions on this website are designed to run in your browser.
          Your files are not uploaded to our servers for those local operations, except where a feature
          explicitly requires a network request.
        </p>
      </Section>
      <Section title="2. Cookies, analytics, and ads">
        <p>
          This website uses essential storage to remember cookie choices. With your consent, we may use Google
          Analytics to understand traffic and tool usage, and Google AdSense to show ads (for example one sidebar unit).
          We do not analyze your document contents for advertising. You can accept or reject non-essential cookies
          using the banner when you first visit.
        </p>
        <p>
          Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s prior visits to
          this website or other websites. Google&apos;s use of advertising cookies enables it and its partners to
          serve ads based on visits to this and/or other sites. You may opt out of personalized advertising by
          visiting{' '}
          <a
            className="text-blue-600 hover:underline"
            href="https://adssettings.google.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google Ads Settings
          </a>
          {' '}or{' '}
          <a
            className="text-blue-600 hover:underline"
            href="https://www.aboutads.info"
            target="_blank"
            rel="noopener noreferrer"
          >
            aboutads.info
          </a>
          . Learn more about{' '}
          <a
            className="text-blue-600 hover:underline"
            href="https://policies.google.com/technologies/partner-sites"
            target="_blank"
            rel="noopener noreferrer"
          >
            how Google uses data when you use our partners&apos; sites or apps
          </a>
          .
        </p>
      </Section>
      <Section title="3. What we do not do">
        <p>
          We do not sell your documents. We do not use your PDF/Word contents for advertising profiles.
        </p>
      </Section>
      <Section title="4. Technical data">
        <p>
          Standard web logs (IP address, time, requested URL) may be collected by the hosting provider for security
          and reliability on this website.
        </p>
      </Section>
      <Section title="5. Your choices">
        <p>
          Use the cookie banner to accept or reject analytics and ads. Avoid uploading sensitive documents if you are
          unsure about any future online features. If we add paid plans or other online features later, updated Terms
          and Privacy information will apply and you will need to accept them to use those features.
        </p>
      </Section>
      <Section title="6. Changes">
        <p>
          We may update this Privacy Policy. Continued use of this website after changes means you accept the updated policy.
        </p>
      </Section>
    </>
  );
}

export function InfoPageView({
  pageId,
  onClose,
}: {
  pageId: InfoPageId;
  onClose: () => void;
}) {
  const meta = INFO_PAGES.find(p => p.id === pageId)!;

  return (
    <div className="fixed inset-0 z-[9000] bg-[#F5F5F7] overflow-y-auto">
      <div className="min-h-full max-w-2xl mx-auto px-6 py-10">
        <div className="flex items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#86868B] mb-1">PDF EditSpace</p>
            <h1 className="text-2xl font-bold text-[#1D1D1F]">{meta.title}</h1>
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
          {pageId === 'usage' && <UsageContent />}
          {pageId === 'terms' && <TermsContent />}
          {pageId === 'privacy' && <PrivacyContent />}
        </div>

        <div className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-[#86868B]">
          {INFO_PAGES.map(p => (
            <a
              key={p.id}
              href={p.path}
              className={p.id === pageId ? 'text-blue-600 font-medium' : 'hover:text-[#1D1D1F]'}
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', p.path);
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
            >
              {p.label}
            </a>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="hover:text-[#1D1D1F] ml-auto"
          >
            Back to website
          </button>
        </div>
      </div>
    </div>
  );
}

const MORE_LINKS = [
  { path: '/terms', label: 'Terms', infoId: 'terms' as InfoPageId },
  { path: '/privacy', label: 'Privacy', infoId: 'privacy' as InfoPageId },
  { path: '/about', label: 'About' },
  { path: '/contact', label: 'Contact' },
  { path: '/why', label: 'Why PDF EditSpace' },
];

/** Header/footer nav: How to use · Blog · More (dropdown). */
export function InfoFooterLinks({
  className,
  onNavigate,
  onNavigatePath,
}: {
  className?: string;
  onNavigate: (id: InfoPageId) => void;
  onNavigatePath?: (path: string) => void;
}) {
  const [moreOpen, setMoreOpen] = React.useState(false);
  const moreRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!moreOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [moreOpen]);

  const goPath = (path: string) => {
    if (onNavigatePath) onNavigatePath(path);
    else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <nav className={className} aria-label="Legal and help">
      <a
        href="/usage"
        className="hover:text-[#1D1D1F] transition-colors"
        onClick={(e) => {
          e.preventDefault();
          onNavigate('usage');
        }}
      >
        How to use
      </a>
      <span className="text-[#D2D2D7] mx-1.5">·</span>
      <a
        href="/blog"
        className="hover:text-[#1D1D1F] transition-colors"
        onClick={(e) => {
          e.preventDefault();
          goPath('/blog');
        }}
      >
        Blog
      </a>
      <span className="text-[#D2D2D7] mx-1.5">·</span>
      <div className="relative inline-block" ref={moreRef}>
        <button
          type="button"
          className="hover:text-[#1D1D1F] transition-colors"
          aria-expanded={moreOpen}
          aria-haspopup="menu"
          onClick={() => setMoreOpen((o) => !o)}
        >
          More
        </button>
        {moreOpen && (
          <div
            role="menu"
            className="absolute right-0 bottom-full mb-2 sm:bottom-auto sm:top-full sm:mt-2 sm:mb-0 z-50 min-w-[180px] rounded-2xl border border-[#D2D2D7] bg-white shadow-lg py-2 text-[#424245]"
          >
            {MORE_LINKS.map((item) => (
              <a
                key={item.path}
                role="menuitem"
                href={item.path}
                className="block px-4 py-2.5 text-[11px] hover:bg-[#F5F5F7] hover:text-blue-600"
                onClick={(e) => {
                  e.preventDefault();
                  setMoreOpen(false);
                  if (item.infoId) onNavigate(item.infoId);
                  else goPath(item.path);
                }}
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}
