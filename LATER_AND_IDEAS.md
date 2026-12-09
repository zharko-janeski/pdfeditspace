# Later & ideas — PDF EditSpace

Living backlog. Delete done items. Add new ones at the top of the right section.
Last reviewed: 2026-05-08

## Now / next (ship)

- [ ] Push repo to GitHub
- [ ] Buy domain on Namecheap
- [ ] Deploy to Vercel Hobby (`npm run build:vercel`)
- [ ] Set `VITE_SITE_URL` to real domain (rebuild/redeploy)
- [ ] Point DNS to Vercel
- [ ] Google Search Console → verify → submit `/sitemap.xml`
- [ ] Enable GA4 (`VITE_GA_MEASUREMENT_ID`) — keep AdSense empty
- [ ] Update `/contact` email to real domain inbox
- [ ] Spot-check live URLs: `/`, tools, `/blog`, `/privacy`, soft 404

## Done (archive — delete anytime)

- [x] SEO tool landings + blog + about/contact
- [x] Prerender meta, sitemap, robots, vercel.json
- [x] Cookie consent gating analytics/ads
- [x] Client-side edit / merge / split / rotate
- [x] PDF↔Word beta (browser-only limits accepted)

## Product — high value later

- [ ] Clearer Word↔PDF UX: expected quality, sample tips, “review before send”
- [ ] After merge: optional “Open merged PDF in editor” (today only downloads)
- [ ] Rotate counterclockwise / 180° shortcut
- [ ] Delete / reorder pages (still client-side with pdf-lib)
- [ ] Compress PDF (hard without quality tradeoffs; research first)
- [ ] Better mobile editor chrome (tools crowded)
- [ ] Re-open cookie preferences after first choice
- [ ] Favicon set + social OG image (1200×630)

## Conversion (honest ceiling without server APIs)

Accepted: Word↔PDF is beta; no server conversion API for now.
Possible client-only tweaks (diminishing returns):

- [ ] Better empty-state copy on failure / ugly layouts
- [ ] Warn when page looks scanned before PDF→Word
- [ ] Only if revenue justifies later: paid API conversion (breaks “no upload” story — product decision)

Do **not** promise Adobe-quality conversion on-device.

## SEO / growth (after traffic exists)

- [ ] Rewrite titles from Search Console impressions (not guesses)
- [ ] 1–2 new how-to posts only if a query shows demand
- [ ] Internal links from homepage footer to top tools
- [ ] AdSense when there is real traffic + enough content
- [ ] Avoid programmatic thin pages / keyword farms

## Tech / cleanup

- [ ] Rename npm package away from `react-example`
- [ ] Confirm `metadata.json` stays in sync with real product claims
- [ ] Optional: bundle size split (pdf worker / fontkit are huge)
- [ ] Real HTTP 404 behavior verified on Vercel for unknown paths
- [ ] Backup/export checklist before big refactors

## Explicitly not planned (unless strategy changes)

- User accounts / cloud document storage
- Server-side PDF processing by default
- Pro paywall (over-limit is error-only today)
- Fake “edit original PDF text like Word” claims

## Notes

- Privacy angle is the differentiator: on-device processing.
- Editing = annotation overlay, not true content rewrite.
- Free Vercel Hobby is enough until traffic grows.
