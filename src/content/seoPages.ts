import {
  PDF_TO_WORD_MAX_PAGES,
  PDF_TO_WORD_MAX_BYTES,
} from '../lib/pdfToWordLimits';

const MAX_MB = Math.round(PDF_TO_WORD_MAX_BYTES / (1024 * 1024));

export type CtaAction =
  | 'edit'
  | 'merge'
  | 'split'
  | 'rotate'
  | 'pdf-to-word'
  | 'word-to-pdf';

/** @deprecated Prefer CtaAction - kept for local component imports. */
export type SeoCtaAction = CtaAction;

export type SeoPageKind = 'tool' | 'page' | 'blog';

export interface SeoSection {
  title: string;
  body: string | string[];
}

export interface SeoFaq {
  q: string;
  a: string;
}

export interface SeoPage {
  path: string;
  kind: SeoPageKind;
  title: string;
  description: string;
  h1: string;
  /** Short nav / chip label (tools and site pages). */
  label?: string;
  intro: string;
  sections: SeoSection[];
  faqs: SeoFaq[];
  relatedPaths: string[];
  ctaLabel: string;
  /** Present on tool pages (and some CTAs on about/contact/blog). */
  ctaAction?: CtaAction;
  /** ISO date for blog posts only. */
  publishedAt?: string;
}

/** Alias used by Phase B scaffolding. */
export type SeoPageDefinition = SeoPage;

export const TOOL_PATHS = [
  '/edit-pdf',
  '/merge-pdf',
  '/split-pdf',
  '/rotate-pdf',
  '/pdf-to-word',
  '/word-to-pdf',
] as const;

export const BLOG_INDEX_PATH = '/blog' as const;

export const BLOG_POST_PATHS = [
  '/blog/merge-pdfs-without-uploading',
  '/blog/convert-pdf-to-word-in-browser',
  '/blog/annotate-pdf-online',
  '/blog/split-pdf-into-pages',
  '/blog/word-to-pdf-without-microsoft-word',
] as const;

const editPdf: SeoPage = {
  path: '/edit-pdf',
  kind: 'tool',
  label: 'Edit PDF',
  title: 'Edit PDF Online - Annotate in Your Browser | PDF EditSpace',
  description:
    'Annotate PDFs in your browser with text, draw, marker, erase/cover, and images. Files stay on your device. Download an annotated PDF when you are done.',
  h1: 'Edit PDF online',
  intro:
    'Open a PDF in PDF EditSpace and add annotations in your browser - text boxes, drawings, highlighter, cover/erase, and images. Export bakes your overlays into a downloadable PDF. No account required.',
  sections: [
    {
      title: 'What you can do',
      body: [
        'Add text boxes with color, bold/italic, size, and Helvetica, Times, or Courier.',
        'Draw arrows, freehand lines, rectangles, and circles.',
        'Highlight with the marker tool.',
        'Cover content with erase (brush or square) - this hides areas; it does not permanently delete underlying PDF text.',
        'Insert images onto the page.',
        'Select, move, and resize annotations; zoom 50%–300%; undo/redo up to 50 steps.',
      ],
    },
    {
      title: 'Annotation overlay - not true in-place text rewrite',
      body: 'PDF EditSpace adds an annotation layer on top of the page. It does not rewrite the original PDF text stream the way a desktop “content editor” might. Erase covers content visually. When you download, overlays are baked into a new PDF with pdf-lib.',
    },
    {
      title: 'Privacy: on-device in the browser',
      body: 'Editing runs in your browser. There is no document upload API or account system for this tool. Your file stays on your device for annotation and export.',
    },
    {
      title: 'How to get started',
      body: [
        'Open PDF EditSpace and drop a PDF (or click to browse).',
        'Pick a tool from the sidebar - Text, Erase, Draw, Marker, or Image.',
        'Click or drag on the page to place annotations; select items to move or resize.',
        'Download when finished to save an annotated PDF.',
      ],
    },
  ],
  faqs: [
    {
      q: 'Can I edit existing PDF text like in Word?',
      a: 'No. This is an annotation overlay editor. You can add text boxes, cover areas, draw, highlight, and insert images, then download a new PDF with those overlays baked in. It does not rewrite the original PDF text in place.',
    },
    {
      q: 'Does erase permanently delete PDF text?',
      a: 'No. Erase covers content so it is hidden visually. Underlying text may still exist in the file structure until you use other tools; treat erase as a cover, not a secure redaction workflow.',
    },
    {
      q: 'Are my files uploaded to a server?',
      a: 'Annotation and export are designed to run in your browser on your device. PDF EditSpace does not use an account or document upload API for editing.',
    },
    {
      q: 'What fonts can I use for text boxes?',
      a: 'Helvetica, Times, and Courier, with bold, italic, size, and color controls in the sidebar.',
    },
  ],
  relatedPaths: ['/merge-pdf', '/pdf-to-word', '/blog/annotate-pdf-online', '/about'],
  ctaLabel: 'Use this tool',
  ctaAction: 'edit',
};

const mergePdf: SeoPage = {
  path: '/merge-pdf',
  kind: 'tool',
  label: 'Merge PDF',
  title: 'Merge PDFs Online in Your Browser | PDF EditSpace',
  description:
    'Combine multiple PDF files into one downloadable merged.pdf. Processing runs in your browser - no account or upload API.',
  h1: 'Merge PDF files',
  intro:
    'Combine several PDFs into a single file with PDF EditSpace. Merge runs in your browser and downloads merged.pdf. The merged result is not loaded back into the editor automatically.',
  sections: [
    {
      title: 'How merge works',
      body: [
        'Use the Merge quick action and select the PDF files you want to combine.',
        'Pages are joined in order into one PDF.',
        'Your browser downloads merged.pdf when the merge finishes.',
      ],
    },
    {
      title: 'On-device processing',
      body: 'Merge is a client-side operation. Files are processed in the browser; there is no account signup or document storage service.',
    },
    {
      title: 'After you merge',
      body: 'The merged download is separate from the editor session. Open the downloaded file again if you want to annotate or convert it.',
    },
  ],
  faqs: [
    {
      q: 'Does the merged PDF open in the editor?',
      a: 'No. Merge downloads merged.pdf. It does not automatically load the result into the editor. Open the file again if you need to annotate it.',
    },
    {
      q: 'Do I need an account to merge?',
      a: 'No. Merge runs in the browser with no accounts or document upload API.',
    },
    {
      q: 'Can I rearrange pages while merging?',
      a: 'Merge combines files in the order you select them. For page-level changes, use Split or edit workflows after downloading, or open files individually as needed.',
    },
    {
      q: 'Is merge the same as uploading to a cloud service?',
      a: 'No. PDF EditSpace is positioned as a website tool that processes files on your device in the browser, not a cloud document locker.',
    },
  ],
  relatedPaths: ['/split-pdf', '/edit-pdf', '/blog/merge-pdfs-without-uploading', '/rotate-pdf'],
  ctaLabel: 'Use this tool',
  ctaAction: 'merge',
};

const splitPdf: SeoPage = {
  path: '/split-pdf',
  kind: 'tool',
  label: 'Split PDF',
  title: 'Split PDF into Pages Online | PDF EditSpace',
  description:
    'Split a PDF into one file per page and download a ZIP. Runs in your browser - no account required.',
  h1: 'Split PDF into pages',
  intro:
    'Break a multi-page PDF into separate one-page PDFs. PDF EditSpace creates a ZIP archive with one PDF per page, processed in your browser.',
  sections: [
    {
      title: 'What you get',
      body: 'Split produces a ZIP download containing one PDF file for each page of the original document. Useful when you only need a few pages or want to share pages separately.',
    },
    {
      title: 'How to split',
      body: [
        'Open your PDF in PDF EditSpace (or start from the Split action).',
        'Choose Split pages.',
        'Download the ZIP when processing finishes.',
      ],
    },
    {
      title: 'Privacy',
      body: 'Split runs client-side in the browser. There is no account system or document upload API for this operation.',
    },
  ],
  faqs: [
    {
      q: 'Do I get a single PDF or many files?',
      a: 'You get a ZIP of one PDF per page - not a single multi-page file with pages removed.',
    },
    {
      q: 'Can I extract only selected pages?',
      a: 'The split action creates one PDF for every page. Download the ZIP and keep the pages you need.',
    },
    {
      q: 'Are files uploaded to a server?',
      a: 'Split is designed to run in your browser on your device, without an account or document upload API.',
    },
    {
      q: 'What if I need to merge pages again later?',
      a: 'Use Merge PDFs to combine separate PDF files back into one downloadable merged.pdf.',
    },
  ],
  relatedPaths: ['/merge-pdf', '/edit-pdf', '/blog/split-pdf-into-pages', '/rotate-pdf'],
  ctaLabel: 'Use this tool',
  ctaAction: 'split',
};

const rotatePdf: SeoPage = {
  path: '/rotate-pdf',
  kind: 'tool',
  label: 'Rotate PDF',
  title: 'Rotate PDF 90° Online | PDF EditSpace',
  description:
    'Rotate a PDF 90° clockwise in your browser. The rotated file reloads into the editor so you can keep working.',
  h1: 'Rotate PDF',
  intro:
    'Turn pages that are sideways with a 90° clockwise rotate. In PDF EditSpace, rotate reloads the result into the editor so you can annotate or download next.',
  sections: [
    {
      title: 'How rotate works',
      body: [
        'Open a PDF in the editor.',
        'Use the Rotate quick action (90° clockwise).',
        'The rotated PDF reloads into the editor so you can continue editing or download.',
      ],
    },
    {
      title: 'When to use it',
      body: 'Scans and phone captures are often sideways. Rotate once (or multiple times) until the page is upright, then annotate or export.',
    },
    {
      title: 'On-device',
      body: 'Rotation runs in the browser. No account or document upload API is required.',
    },
  ],
  faqs: [
    {
      q: 'How many degrees does rotate turn?',
      a: 'Each rotate is 90° clockwise. Run it again if you need 180° or 270°.',
    },
    {
      q: 'Does rotate download a file immediately?',
      a: 'Rotate reloads the PDF into the editor. Download separately when you are ready to save.',
    },
    {
      q: 'Can I rotate only one page in a multi-page file?',
      a: 'The rotate action applies to the PDF in the editor session as implemented in the app. Split pages first if you need to work with individual pages separately.',
    },
  ],
  relatedPaths: ['/edit-pdf', '/merge-pdf', '/split-pdf', '/about'],
  ctaLabel: 'Use this tool',
  ctaAction: 'rotate',
};

const pdfToWord: SeoPage = {
  path: '/pdf-to-word',
  kind: 'tool',
  label: 'PDF to Word',
  title: 'PDF to Word Online (Beta) | PDF EditSpace',
  description: `Convert PDF to Word (.docx) in your browser. Keep layout or Editable text modes. Free limits: ${PDF_TO_WORD_MAX_PAGES} pages / ${MAX_MB} MB. English OCR on scan-like pages.`,
  h1: 'PDF to Word (beta)',
  intro: `Convert a PDF to an editable .docx in your browser. Choose Keep layout (fixed boxes) or Editable text (reflow). Free use is capped at ${PDF_TO_WORD_MAX_PAGES} pages and ${MAX_MB} MB. Results may need cleanup.`,
  sections: [
    {
      title: 'Two conversion modes',
      body: [
        'Keep layout - places content in fixed boxes to better match the page look.',
        'Editable text - aims for reflowable paragraphs you can edit more freely in Word.',
      ],
    },
    {
      title: 'Free limits',
      body: `Conversion is limited to ${PDF_TO_WORD_MAX_PAGES} pages and ${MAX_MB} MB per file. Over-limit files show an error; there is no Pro paywall in the product today.`,
    },
    {
      title: 'Scans and OCR',
      body: 'Scan-like pages may use OCR (English). Expect to review headings, tables, and numbers afterward - automatic conversion is not perfect.',
    },
    {
      title: 'On-device in the browser',
      body: 'Conversion is designed to run in your browser. There is no account system or document upload API for this tool.',
    },
  ],
  faqs: [
    {
      q: 'What are the free limits?',
      a: `PDF to Word is limited to ${PDF_TO_WORD_MAX_PAGES} pages and ${MAX_MB} MB per file. Larger or longer files show an error modal.`,
    },
    {
      q: 'Will the Word file look exactly like the PDF?',
      a: 'Not always. Keep layout preserves fixed boxes; Editable text reflows. Complex layouts, tables, and scans often need manual cleanup in Word.',
    },
    {
      q: 'Does OCR work for every language?',
      a: 'OCR used on scan-like pages is English. Other languages may not convert well from image-only pages.',
    },
    {
      q: 'Is this true PDF content editing?',
      a: 'No. This converts PDF pages into a Word document. For markup on the PDF itself, use the Edit PDF annotation tools instead.',
    },
    {
      q: 'Do I need Microsoft Word installed?',
      a: 'You need a program that opens .docx to edit the result. Conversion itself runs in the browser on PDF EditSpace.',
    },
  ],
  relatedPaths: [
    '/word-to-pdf',
    '/edit-pdf',
    '/blog/convert-pdf-to-word-in-browser',
    '/about',
  ],
  ctaLabel: 'Use this tool',
  ctaAction: 'pdf-to-word',
};

const wordToPdf: SeoPage = {
  path: '/word-to-pdf',
  kind: 'tool',
  label: 'Word to PDF',
  title: 'Word to PDF Online (Beta) | PDF EditSpace',
  description:
    'Convert .docx Word files to PDF in your browser. Beta conversion - no Microsoft Word install required for the conversion step.',
  h1: 'Word to PDF (beta)',
  intro:
    'Turn a .docx file into a PDF in your browser with PDF EditSpace. Only .docx is supported (not legacy .doc). Conversion is beta - review the output before sharing.',
  sections: [
    {
      title: '.docx only',
      body: 'Word to PDF accepts .docx files. Older .doc formats are not supported - save or export as .docx first if needed.',
    },
    {
      title: 'How it works',
      body: [
        'Open the Word to PDF tool and choose your .docx file.',
        'Conversion runs in the browser.',
        'Download the resulting PDF and open it in the editor if you want to annotate further.',
      ],
    },
    {
      title: 'Expectations',
      body: 'Layout fidelity varies with complex Word features. Check fonts, spacing, and images in the PDF before you send it.',
    },
  ],
  faqs: [
    {
      q: 'Can I convert .doc files?',
      a: 'No. Only .docx is supported. Re - save the document as .docx in a word processor first.',
    },
    {
      q: 'Do I need Microsoft Word installed?',
      a: 'Not for the conversion step on this website. You only need a .docx file. Use any app that can open the PDF afterward to review it.',
    },
    {
      q: 'Is conversion perfect?',
      a: 'It is beta. Complex layouts may need cleanup. Always review the PDF before relying on it.',
    },
    {
      q: 'Are files uploaded to your servers?',
      a: 'Conversion is designed to run in your browser. There is no account or document upload API for this tool.',
    },
  ],
  relatedPaths: [
    '/pdf-to-word',
    '/edit-pdf',
    '/blog/word-to-pdf-without-microsoft-word',
    '/about',
  ],
  ctaLabel: 'Use this tool',
  ctaAction: 'word-to-pdf',
};

const whyPdfEditspace: SeoPage = {
  path: '/why',
  kind: 'page',
  label: 'Why PDF EditSpace',
  title: 'Why PDF EditSpace',
  description:
    'Why use PDF EditSpace: browser editing, local processing, annotation overlay, and beta PDF to Word converters.',
  h1: 'Why PDF EditSpace?',
  intro:
    'A short list of what makes PDF EditSpace useful for everyday PDF markup and conversion in the browser.',
  sections: [
    {
      title: 'Highlights',
      body: [
        'Works in the browser - no desktop install.',
        'Local processing for core edit, merge, split, rotate, and convert tools.',
        'Annotation overlay with undo/redo, then download a new PDF.',
        'PDF to Word and Word to PDF available as beta converters.',
      ],
    },
  ],
  faqs: [],
  relatedPaths: ['/about', '/edit-pdf', '/usage'],
  ctaLabel: 'Open the editor',
  ctaAction: 'edit',
};

const about: SeoPage = {
  path: '/about',
  kind: 'page',
  label: 'About',
  title: 'About PDF EditSpace - Professional PDF Editor',
  description:
    'PDF EditSpace is a browser-based PDF editor and converter. Annotate PDFs, merge, split, rotate, and convert PDF ↔ Word on your device - no accounts.',
  h1: 'About PDF EditSpace',
  intro:
    'PDF EditSpace is a Professional PDF Editor that runs in your browser. Annotate PDFs, rearrange pages, and convert between PDF and Word without installing desktop software or creating an account.',
  sections: [
    {
      title: 'What we build',
      body: 'A lightweight website tool for everyday markup and conversion - invoices, forms, certificates, letters, CVs, and reports. Editing is an annotation overlay (text, erase/cover, draw, marker, images), not a full in-place PDF content rewriter.',
    },
    {
      title: 'On-device by design',
      body: 'Document work is processed in the browser on your device. There is no document upload API, no accounts, and no signed-in document storage. Privacy positioning: a website tool, not a cloud document service.',
    },
    {
      title: 'Quick actions',
      body: [
        'Merge PDFs (downloads merged.pdf).',
        'Split pages (ZIP of one PDF per page).',
        'Rotate 90° clockwise (reloads into the editor).',
        `PDF → Word (beta): Keep layout or Editable text; free limits ${PDF_TO_WORD_MAX_PAGES} pages / ${MAX_MB} MB; English OCR on scan-like pages.`,
        'Word → PDF (beta): .docx only.',
      ],
    },
    {
      title: 'Honest limits',
      body: 'We do not claim true in-place PDF text rewriting, secure redaction, or flawless conversion. Review every download before you send important documents.',
    },
  ],
  faqs: [
    {
      q: 'Is PDF EditSpace free?',
      a: `Yes for the tools described here. PDF to Word has free caps (${PDF_TO_WORD_MAX_PAGES} pages / ${MAX_MB} MB). Over-limit conversion shows an error; there is no Pro paywall in the product today.`,
    },
    {
      q: 'Do you store my documents?',
      a: 'There is no account or document storage service. Editing and conversions are designed to run in the browser on your device.',
    },
    {
      q: 'How is this different from desktop PDF software?',
      a: 'It is a browser annotation and conversion tool for light markup and quick jobs - not a full desktop publishing suite or in-place content editor.',
    },
  ],
  relatedPaths: ['/why', '/edit-pdf', '/contact', '/blog', '/usage'],
  ctaLabel: 'Open the editor',
  ctaAction: 'edit',
};

const contact: SeoPage = {
  path: '/contact',
  kind: 'page',
  label: 'Contact',
  title: 'Contact PDF EditSpace',
  description:
    'How to reach the PDF EditSpace site operator for questions about the browser PDF editor and converter.',
  h1: 'Contact',
  intro:
    'Questions about PDF EditSpace, the browser tools, or these pages? Reach the site operator through the channel below. We do not offer document hosting or account support - there are no accounts.',
  sections: [
    {
      title: 'How to get in touch',
      body: 'Email coming soon - please be patient. After the domain email is active, this page will list the contact address.',
    },
    {
      title: 'What we can help with',
      body: [
        'Clarifying how annotation, merge, split, rotate, or conversion works.',
        'Reporting a bug or unclear copy on the website.',
        'Privacy or Terms questions about this website tool.',
      ],
    },
    {
      title: 'What we cannot do',
      body: 'We cannot recover files from a cloud locker (we do not store documents), reset passwords for accounts that do not exist, or guarantee conversion quality for every layout. Always keep your own copies and review output before sending.',
    },
  ],
  faqs: [
    {
      q: 'Is there live chat or phone support?',
      a: 'No. Email support is coming soon - please be patient.',
    },
    {
      q: 'Can you edit my PDF for me?',
      a: 'No. PDF EditSpace is a self-serve browser tool. Open the editor and annotate or convert on your device.',
    },
    {
      q: 'Where are Terms and Privacy?',
      a: 'See /terms and /privacy on this website for the full policies.',
    },
  ],
  relatedPaths: ['/about', '/privacy', '/terms', '/edit-pdf'],
  ctaLabel: 'Back to editor',
  ctaAction: 'edit',
};

const blogMerge: SeoPage = {
  path: '/blog/merge-pdfs-without-uploading',
  kind: 'blog',
  title: 'How to Merge PDFs in Your Browser Without Uploading | PDF EditSpace',
  description:
    'Combine PDF files in the browser with PDF EditSpace. Client-side merge downloads merged.pdf - no account or document upload API.',
  h1: 'Merge PDFs in your browser without uploading',
  intro:
    'You can combine several PDFs into one file without creating an account. Here is how merge works in PDF EditSpace and what to expect from the download.',
  publishedAt: '2026-05-01',
  sections: [
    {
      title: 'Why browser-side merge matters',
      body: 'Many “online merge” sites ask you to upload files to a server. PDF EditSpace processes merge in the browser on your device: pick files, combine pages, and download merged.pdf. There is no account or document storage service.',
    },
    {
      title: 'Steps',
      body: [
        'Open PDF EditSpace and use the Merge PDFs quick action.',
        'Select the PDF files you want to combine (order matters).',
        'Wait for processing to finish in the browser.',
        'Save merged.pdf from the download.',
      ],
    },
    {
      title: 'What merge does not do',
      body: 'The merged file is not automatically loaded into the editor. Open merged.pdf again if you want to annotate, rotate, or convert it. Merge also does not rewrite page content - it concatenates pages.',
    },
    {
      title: 'Next steps after merging',
      body: 'Need markup? Open the result in Edit PDF. Need separate pages later? Use Split. Need Word? Try PDF to Word (beta) within the free page and size limits.',
    },
  ],
  faqs: [
    {
      q: 'Is my file uploaded during merge?',
      a: 'Merge is designed as a client-side browser operation with no document upload API or accounts.',
    },
    {
      q: 'What is the output filename?',
      a: 'The app downloads merged.pdf.',
    },
    {
      q: 'Can I merge password-protected PDFs?',
      a: 'Password unlock is not a PDF EditSpace feature. Use an unlocked PDF before merging.',
    },
  ],
  relatedPaths: ['/merge-pdf', '/split-pdf', '/edit-pdf', '/blog'],
  ctaLabel: 'Merge PDFs now',
  ctaAction: 'merge',
};

const blogPdfToWord: SeoPage = {
  path: '/blog/convert-pdf-to-word-in-browser',
  kind: 'blog',
  title: 'Convert PDF to Word in the Browser (Beta) | PDF EditSpace',
  description: `How to convert PDF to .docx in PDF EditSpace: Keep layout vs Editable text, ${PDF_TO_WORD_MAX_PAGES}-page / ${MAX_MB} MB limits, and English OCR notes.`,
  h1: 'Convert a PDF to Word in your browser',
  intro:
    'This feature is beta and usually needs cleanup afterward. Tables, headers, spacing, and complex layouts may not convert perfectly - always review the .docx before you send it.',
  publishedAt: '2026-05-02',
  sections: [
    {
      title: 'What to expect',
      body: `PDF to Word runs in your browser. Stay within free limits (${PDF_TO_WORD_MAX_PAGES} pages / ${MAX_MB} MB), then open the result in Word and fix what the converter missed.`,
    },
    {
      title: 'Choose a mode before you convert',
      body: 'Keep layout uses fixed boxes that aim to mirror the page. Editable text tries to produce reflowable paragraphs. Dense forms and multi-column pages often look better in Keep layout; long prose may suit Editable text.',
    },
    {
      title: 'Steps',
      body: [
        'Open the PDF to Word tool on PDF EditSpace.',
        'Select your PDF and choose Keep layout or Editable text.',
        'Confirm the file is within the free limits, then convert.',
        'Open the .docx and fix tables, headers, and spacing as needed.',
      ],
    },
    {
      title: 'Scans and English OCR',
      body: 'Image-heavy or scan-like pages may run English OCR. Non - English scans and noisy images can produce weak text - review carefully.',
    },
    {
      title: 'Limits and honesty',
      body: `Free conversion stops at ${PDF_TO_WORD_MAX_PAGES} pages or ${MAX_MB} MB. Over-limit files show an error; the product does not currently offer a Pro upgrade path for larger files. Conversion is beta and may need manual cleanup.`,
    },
  ],
  faqs: [
    {
      q: 'Do I need Word installed to convert?',
      a: 'Conversion runs in the browser. You need a .docx-capable app only to edit the result.',
    },
    {
      q: 'Is this the same as editing the PDF?',
      a: 'No. PDF to Word creates a Word document. For markup on the PDF, use the annotation editor instead.',
    },
    {
      q: 'What if conversion fails the layout?',
      a: 'Try the other mode, simplify the source PDF, or expect more cleanup in Word. Complex graphics and tables are the usual pain points.',
    },
  ],
  relatedPaths: ['/pdf-to-word', '/word-to-pdf', '/edit-pdf', '/blog'],
  ctaLabel: 'Convert PDF to Word',
  ctaAction: 'pdf-to-word',
};

const blogAnnotate: SeoPage = {
  path: '/blog/annotate-pdf-online',
  kind: 'blog',
  title: 'How to Annotate a PDF Online in Your Browser | PDF EditSpace',
  description:
    'Add text, drawings, highlighter, cover/erase, and images to a PDF in the browser. Honest guide to overlay annotation - not in-place text rewrite.',
  h1: 'Annotate a PDF online',
  intro:
    'Need comments, highlights, or covered sections on a PDF without installing software? PDF EditSpace lets you annotate in the browser and download a baked PDF.',
  publishedAt: '2026-05-03',
  sections: [
    {
      title: 'Overlay annotation in plain language',
      body: 'You place tools on top of the rendered page: text boxes, arrows and shapes, marker highlights, image inserts, and erase/cover brushes. The original PDF text stream is not rewritten in place. When you download, overlays are baked into a new file.',
    },
    {
      title: 'Steps',
      body: [
        'Drop a PDF onto PDF EditSpace.',
        'Choose Text, Draw, Marker, Erase, or Image from the sidebar.',
        'Click or drag on the page; select items to move or resize.',
        'Use undo/redo if you need to step back (up to 50 steps).',
        'Download the annotated PDF.',
      ],
    },
    {
      title: 'Erase is cover - not secure redaction',
      body: 'Erase hides content visually. Do not treat it as a guaranteed permanent removal of sensitive data from the file structure. For legal redaction, use specialized redaction software.',
    },
    {
      title: 'Stay on your device',
      body: 'Annotation is designed to run in the browser with no accounts or document upload API. Keep local copies of important files as you would with any website tool.',
    },
  ],
  faqs: [
    {
      q: 'Can I change the original paragraph text?',
      a: 'Not as true in-place editing. Add a text box or cover old text, then download the annotated PDF.',
    },
    {
      q: 'Which draw tools are available?',
      a: 'Arrow, freehand, rectangle, and circle, plus marker/highlighter and image insert.',
    },
    {
      q: 'Can I zoom while editing?',
      a: 'Yes - zoom from 50% to 300% while you annotate.',
    },
  ],
  relatedPaths: ['/edit-pdf', '/rotate-pdf', '/pdf-to-word', '/blog'],
  ctaLabel: 'Annotate a PDF',
  ctaAction: 'edit',
};

const blogSplit: SeoPage = {
  path: '/blog/split-pdf-into-pages',
  kind: 'blog',
  title: 'How to Split a PDF into Separate Pages | PDF EditSpace',
  description:
    'Split a multi-page PDF into one PDF per page and download a ZIP-processed in your browser with PDF EditSpace.',
  h1: 'Split a PDF into separate page files',
  intro:
    'When you only need a few pages - or want each page as its own file-split the PDF in the browser and download a ZIP of one-page PDFs.',
  publishedAt: '2026-05-04',
  sections: [
    {
      title: 'What split produces',
      body: 'PDF EditSpace creates a ZIP archive. Inside, each page of the original becomes its own single-page PDF. You then keep or share only the pages you need.',
    },
    {
      title: 'Steps',
      body: [
        'Open your PDF in PDF EditSpace.',
        'Choose the Split pages quick action.',
        'Download the ZIP when the browser finishes processing.',
        'Extract the pages you need from the archive.',
      ],
    },
    {
      title: 'Combine again later',
      body: 'If you need a single file again, use Merge PDFs to combine selected one-page PDFs into merged.pdf.',
    },
    {
      title: 'Privacy note',
      body: 'Split runs client-side. There is no account signup or document upload API for this action.',
    },
  ],
  faqs: [
    {
      q: 'Can I pick a page range only?',
      a: 'Split exports every page into the ZIP. Delete the page files you do not need after download.',
    },
    {
      q: 'Does split change the editor session?',
      a: 'Split downloads a ZIP. Open an individual page PDF afterward if you want to annotate that page alone.',
    },
    {
      q: 'Is this the same as deleting pages?',
      a: 'No. You receive separate page files; the original multi-page PDF is not rewritten as a shorter file inside the tool.',
    },
  ],
  relatedPaths: ['/split-pdf', '/merge-pdf', '/edit-pdf', '/blog'],
  ctaLabel: 'Split a PDF',
  ctaAction: 'split',
};

const blogWordToPdf: SeoPage = {
  path: '/blog/word-to-pdf-without-microsoft-word',
  kind: 'blog',
  title: 'Word to PDF Without Installing Microsoft Word | PDF EditSpace',
  description:
    'Convert .docx to PDF in the browser with PDF EditSpace. Beta Word to PDF-no Microsoft Word install needed for the conversion step.',
  h1: 'Make a PDF from Word without installing Microsoft Word',
  intro:
    'This feature is beta and usually needs cleanup afterward. Fonts, spacing, and complex Word layouts may not look perfect in the PDF - always review before you share.',
  publishedAt: '2026-05-05',
  sections: [
    {
      title: 'What you need',
      body: 'A .docx file. Legacy .doc is not supported - open it in a word processor and save as .docx first if necessary. You do not need Microsoft Word installed on the machine that runs the conversion in the browser.',
    },
    {
      title: 'Steps',
      body: [
        'Open Word to PDF on PDF EditSpace.',
        'Choose your .docx file.',
        'Let the browser finish conversion.',
        'Download the PDF and review layout, fonts, and images.',
      ],
    },
    {
      title: 'After conversion',
      body: 'Open the PDF in the editor if you want annotations, highlights, or a cover/erase pass. Use Rotate if a page landed sideways after other workflows.',
    },
    {
      title: 'Beta expectations',
      body: 'Complex Word features may not map perfectly. Always proof the PDF before sending invoices, contracts, or applications.',
    },
  ],
  faqs: [
    {
      q: 'Does this replace Microsoft Word?',
      a: 'No. It converts an existing .docx to PDF in the browser. Authoring still happens in a word processor of your choice.',
    },
    {
      q: 'Can I convert PDF back to Word afterward?',
      a: `Yes - use PDF to Word (beta) within the free limits (${PDF_TO_WORD_MAX_PAGES} pages / ${MAX_MB} MB), and expect possible cleanup.`,
    },
    {
      q: 'Are documents stored on a server?',
      a: 'Conversion is designed to run on-device in the browser with no accounts or document upload API.',
    },
  ],
  relatedPaths: ['/word-to-pdf', '/pdf-to-word', '/edit-pdf', '/blog'],
  ctaLabel: 'Convert Word to PDF',
  ctaAction: 'word-to-pdf',
};

/** Tool, about/contact, and blog post definitions (blog index is routed separately). */
export const SEO_PAGES: SeoPage[] = [
  editPdf,
  mergePdf,
  splitPdf,
  rotatePdf,
  pdfToWord,
  wordToPdf,
  whyPdfEditspace,
  about,
  contact,
  blogMerge,
  blogPdfToWord,
  blogAnnotate,
  blogSplit,
  blogWordToPdf,
];

export const BLOG_POSTS: SeoPage[] = SEO_PAGES.filter((p) => p.kind === 'blog').sort((a, b) =>
  (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''),
);

export const ALL_SEO_PATHS: string[] = [
  ...SEO_PAGES.map((p) => p.path),
  BLOG_INDEX_PATH,
];

export function normalizeSeoPath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

export function getSeoPageByPath(path: string): SeoPage | undefined {
  const clean = normalizeSeoPath(path);
  return SEO_PAGES.find((p) => p.path === clean);
}

export function getBlogPostByPath(path: string): SeoPage | undefined {
  const page = getSeoPageByPath(path);
  return page?.kind === 'blog' ? page : undefined;
}

export function listToolPages(): SeoPage[] {
  return SEO_PAGES.filter((p) => p.kind === 'tool');
}

/** Paths suitable for sitemap / indexing (tools, pages, blog index + posts). */
export function listIndexablePaths(): string[] {
  return [...ALL_SEO_PATHS];
}

export function ctaActionToHref(action: CtaAction): string {
  return `/?tool=${encodeURIComponent(action)}`;
}

export function isBlogPost(page: SeoPage): boolean {
  return page.kind === 'blog';
}

export function isToolPage(page: SeoPage): boolean {
  return page.kind === 'tool';
}
