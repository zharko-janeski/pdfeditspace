# PDF EditSpace — Agent Onboarding

## What this app is

**PDF EditSpace: Online Editor & Converter** is a browser-based PDF editor and converter. Users open a PDF (or convert a Word file), annotate it in the browser, then download an edited PDF or convert between PDF and Word.

Product name lives in `metadata.json` and `index.html`. The npm package name `react-example` is a leftover scaffold — ignore it.

Tagline in the UI: **Professional PDF Editor**.

## What it is for

Anyone who needs light PDF markup and conversion in the browser — invoices, forms, certificates, letters, CVs, reports — without installing desktop software.

- No accounts, no document storage, no signed-in SaaS
- Files are processed **on the device** (client-side)
- Privacy positioning: website tool, not a cloud document service

## Main features

**Edit / annotate (overlay, not true PDF content editing):**

- Text boxes (color, bold/italic, size, Helvetica / Times / Courier)
- Erase (covers content — does **not** permanently delete PDF text)
- Draw (arrow, freehand, rectangle, circle)
- Marker / highlighter
- Insert images
- Select / move / resize annotations
- Zoom 50%–300%, undo/redo (50 steps)

**Quick actions:**

- Merge PDFs (downloads `merged.pdf`; does not load result into editor)
- Split pages (ZIP of one PDF per page)
- Rotate PDF 90° clockwise (reloads into editor)
- PDF → Word (beta)
- Word → PDF (beta, `.docx` only)

**PDF ↔ Word (beta):**

- PDF → Word modes: **Keep layout** (fixed boxes) or **Editable text** (reflow)
- Free limits: **15 pages**, **20 MB** (`src/lib/pdfToWordLimits.ts`)
- May need manual cleanup; OCR (English) used on scan-like pages

**Other:**

- Info pages: `/usage`, `/terms`, `/privacy` (SPA via `pushState`)
- SEO landings: `/edit-pdf`, `/merge-pdf`, `/split-pdf`, `/rotate-pdf`, `/pdf-to-word`, `/word-to-pdf`, `/about`, `/contact`
- Blog: `/blog` + how-to posts under `/blog/...` (content in `src/content/seoPages.ts`)
- Cookie consent gates Google Analytics + one AdSense sidebar ad
- Deploy: Vercel Hobby static via `npm run build:vercel` + `vercel.json` (prerendered per-route HTML, `sitemap.xml`, `robots.txt`). Set `VITE_SITE_URL` to the live domain. Keep AdSense env empty until traffic exists.

## Constraints agents should respect

- There is **no** document upload API, auth, or backend conversion service
- `server.ts` only hosts the SPA (Vite middleware in dev, static `dist/` in prod)
- Editing is an annotation overlay; export bakes overlays into a new PDF with `pdf-lib`
- Do not assume a Pro paywall exists — over-limit conversion only shows an error modal

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19 + TypeScript |
| Styling | Tailwind CSS 4 |
| Build | Vite 6 |
| Host | Express 4 (`server.ts`), port **3000** |
| PDF render | pdfjs-dist |
| PDF write | pdf-lib + @pdf-lib/fontkit |
| Word out | docx |
| Word in | mammoth |
| OCR | tesseract.js |
| Zip / download | jszip, file-saver |

## Run commands

```bash
npm run dev      # Express + Vite, http://0.0.0.0:3000
npm run build    # Client bundle + bundled Node server → dist/
npm start        # Production: node dist/server.cjs
npm run lint     # tsc --noEmit
```

Optional env (see `.env.example`): `VITE_GA_MEASUREMENT_ID`, `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT`. Empty values hide live ads/analytics.

## Key files

| Path | Role |
|---|---|
| `src/App.tsx` | Main UI + session state (orchestration) |
| `src/types/pdf.ts` | `PDFModification`, tools, PDF→Word modes |
| `src/components/PdfPage.tsx` | PDF.js canvas + annotation overlay |
| `src/components/ModificationItem.tsx` | Drag/resize annotations |
| `src/components/InfoPages.tsx` | How to use / Terms / Privacy |
| `src/components/CookieConsent.tsx` / `AdSlot.tsx` | Consent + ads |
| `src/lib/pdfExport.ts` | Bake modifications → downloadable PDF |
| `src/lib/pdfOperations.ts` | Merge / split / rotate |
| `src/lib/pdfToWord.ts` | PDF → DOCX pipeline |
| `src/lib/wordToPdf.ts` | DOCX → PDF |
| `src/lib/pdfToWordLimits.ts` | Free conversion caps |
| `server.ts` | Static/dev host only — **no PDF APIs** |

## Mental model

```
Browser (all document work)
  App.tsx → pdf.js render
         → overlay annotations (state)
         → pdf-lib export / merge / split / rotate
         → pdfToWord / wordToPdf
         → file-saver downloads

Express (host only)
  Dev: Vite middleware → SPA
  Prod: static dist + index.html fallback
```

Treat `src/App.tsx` as the orchestration layer and `src/lib/*` as the PDF/Word engines. Do not assume a backend conversion service.
