# PDF EditSpace

**Online PDF editor and converter** — edit, merge, split, rotate, and convert between PDF and Word in your browser. Files are processed on your device.

## Features

- **Annotate PDFs** — text, erase (cover), draw, highlighter, images; select/move/resize; undo/redo
- **Quick actions** — merge PDFs, split pages to ZIP, rotate 90°
- **PDF ↔ Word (beta)** — layout-preserving or editable-text Word export; Word (`.docx`) to PDF
- **Privacy-first** — no accounts, no document upload API; work stays in the browser
- **Legal pages** — How to use, Terms, Privacy

PDF → Word free limits: **15 pages** / **20 MB**.

## Stack

React 19 · TypeScript · Vite 6 · Tailwind CSS 4 · Express · pdf.js · pdf-lib · docx · mammoth · tesseract.js

## Setup

```bash
npm install
cp .env.example .env   # optional: GA / AdSense IDs
npm run dev            # http://localhost:3000
```

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Dev server (Express + Vite) on port 3000 |
| `npm run build` | Production client + server → `dist/` |
| `npm start` | Run production server (`node dist/server.cjs`) |
| `npm run lint` | Typecheck (`tsc --noEmit`) |

### Environment

Copy `.env.example`. All vars are optional:

- `VITE_GA_MEASUREMENT_ID` — Google Analytics 4
- `VITE_ADSENSE_CLIENT` / `VITE_ADSENSE_SLOT` — sidebar AdSense unit

Empty values simply hide live ads/analytics. Cookie consent gates both.

## Project layout

- `src/App.tsx` — main UI and session state
- `src/components/` — page canvas, tools, ads, consent, info pages
- `src/lib/` — PDF export, merge/split/rotate, PDF↔Word engines
- `server.ts` — SPA host only (no document APIs)

For agent/contributor orientation, see [`AGENTS.md`](AGENTS.md).

## License

Apache-2.0 (see source headers).
