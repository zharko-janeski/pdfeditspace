# Issue 1002 — Erase/whiteout looks covered in editor, old text visible after download

**Status:** Fix applied in `src/lib/pdfExport.ts` (verify on a Chrome-edited invoice)  
**Date:** 2026-12-12

## Symptom

1. Import a PDF (e.g. invoice already touched in Chrome).
2. Use **Erase** (brush or square) to cover text; add new text (e.g. `HELLOO`).
3. Editor looks correct — cover hides the old digits.
4. **Download** → open in Chrome: new text is there, but **old text shows through** the cover area.

UI already discloses: “Covers text — doesn’t delete it.” The bug was **visual** cover not matching the editor on export/print.

## Causes

| Cause | Effect |
|---|---|
| Erase brush exported as separate thin line segments | Gaps between points let original text peek through |
| Overlay draw order was raw array order | Covers not reliably under new text / above page in a stable way |
| Chrome free-text / form **Annots** paint above the page content stream | White rect in content stream loses; annotation text reappears |

```text
Editor: pdf.js canvas + React overlay  →  looks covered
Export: pdf-lib white in content stream
Viewer: Annots drawn on top of content  →  old text visible again
```

## Fix

In [`src/lib/pdfExport.ts`](../../src/lib/pdfExport.ts):

1. **Paint order:** covers (whiteout / erase brush) → other vectors → images → text.
2. **Opaque whiteout:** filled rect/ellipse, opacity `1`, slight inflate so edges don’t leave hairlines.
3. **Erase brush:** stamped discs + round continuous stroke (opacity `1`), not gappy segments alone.
4. **Flatten** AcroForm when present; **strip page Annots** when the page has erase/whiteout so Chrome layers cannot sit above covers.

Still not secure redaction: underlying text operators may remain; this only makes the **white cover win visually** for view/print.

## Verify

1. Cover a VAT/ID line with square erase and/or erase brush; add overlay text.
2. Download → open in Chrome PDF viewer.
3. Old digits not visible under the white; new text visible.
4. Print preview matches the editor.
5. Draw brush (non-erase) and highlighter still behave as before (highlighter stays translucent).
