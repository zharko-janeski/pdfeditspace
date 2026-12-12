# Ideas — PDF EditSpace

Product ideas from competitor research and backlog thinking.  
Not a commit to build; promote into `LATER_AND_IDEAS.md` when ready to ship.

Last updated: 2026-12-12

---

## Fit overlay model (good candidates)

These work as annotations baked in with pdf-lib — same approach as text / images / draw today.

- [ ] **Stamps** — preset badges (APPROVED, DRAFT, COPY, RECEIVED, etc.); click to place, move/resize
- [ ] **Watermark** — diagonal or page-centered text/image across pages (opacity)
- [ ] **Simple signature** — draw signature or place a signature image (not legal e-sign / certificates)

---

## Research first

- [ ] **Compress PDF** — useful for SEO/tools pages; quality vs size tradeoffs in the browser; research libraries/approach before promising results

---

## Explicitly weak / avoid (unless strategy changes)

- Click-to-edit **original** PDF text like Word (not our overlay model)
- Marketing **“redact”** as secure removal while we only cover content (whiteout)
- Matching big sites’ converters without a server/API (breaks on-device privacy story)

---

## Notes

- Privacy differentiator stays: process on device.
- Stamps / watermark / sign are high UX value for low complexity vs true text rewrite or compress.
