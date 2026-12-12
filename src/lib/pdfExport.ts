import { PDFDocument, PDFName, rgb, StandardFonts, degrees, LineCapStyle } from 'pdf-lib';
import { saveAs } from 'file-saver';
import type { PDFModification } from '../types/pdf';
import type { PageViewport } from './pdfjsSetup';
import { hexToRgb } from './pdfColors';
import { normalizePdfFontFamily } from './utils';

/** Whiteout or erase brush — must paint under new text/images, above page content. */
function isEraseCover(mod: PDFModification): boolean {
  if (mod.type === 'whiteout') return true;
  if (mod.type === 'brush') {
    if (mod.isErase === true) return true;
    if (mod.isErase == null && (mod.color || '').toUpperCase() === '#FFFFFF') return true;
  }
  return false;
}

/** Stable overlay order: covers → other vectors → images → text. */
function exportPaintOrder(mod: PDFModification): number {
  if (isEraseCover(mod)) return 0;
  if (mod.type === 'shape' || mod.type === 'brush' || mod.type === 'highlighter') return 1;
  if (mod.type === 'image') return 2;
  if (mod.type === 'text') return 3;
  return 4;
}

function coverFillColor(mod: PDFModification) {
  const hex = mod.color || mod.backgroundColor;
  if (hex && hex !== 'transparent') return hexToRgb(hex);
  return rgb(1, 1, 1);
}

/** Drop Annots so Chrome free-text / markup cannot paint above our white covers. */
function stripPageAnnots(page: { node: { delete: (key: ReturnType<typeof PDFName.of>) => unknown } }) {
  try {
    page.node.delete(PDFName.of('Annots'));
  } catch {
    // Page may not allow delete in rare structures; covers still draw into content.
  }
}

/**
 * Opaque erase brush: continuous round stroke + stamped discs so gaps cannot
 * show original text (editor uses one SVG polyline with round joins).
 */
function drawEraseBrushStroke(
  page: ReturnType<PDFDocument['getPages']>[number],
  mod: PDFModification,
  viewport: PageViewport,
  scaleFactor: number,
) {
  if (!mod.points || mod.points.length < 1) return;

  const drawColor = coverFillColor(mod);
  const thickness = Math.max(
    (mod.width || 10) * scaleFactor + scaleFactor,
    1,
  );
  const radius = thickness / 2;

  const pdfPoints = mod.points.map((p) => {
    const [x, y] = viewport.convertToPdfPoint(p.x, p.y);
    return { x, y };
  });

  for (const p of pdfPoints) {
    page.drawEllipse({
      x: p.x,
      y: p.y,
      xScale: radius,
      yScale: radius,
      color: drawColor,
      opacity: 1,
      borderWidth: 0,
    });
  }

  for (let j = 0; j < pdfPoints.length - 1; j++) {
    const p1 = pdfPoints[j];
    const p2 = pdfPoints[j + 1];
    page.drawLine({
      start: { x: p1.x, y: p1.y },
      end: { x: p2.x, y: p2.y },
      thickness,
      color: drawColor,
      opacity: 1,
      lineCap: LineCapStyle.Round,
    });
  }
}

export async function buildEditedPdfBytes(
  file: File,
  modifications: PDFModification[],
  pageViewports: Record<number, PageViewport>,
): Promise<Uint8Array> {
  const existingPdfBytes = await file.arrayBuffer();
  const pdfLibDoc = await PDFDocument.load(existingPdfBytes);
  const pages = pdfLibDoc.getPages();

  // Flatten AcroForm widgets into the page so fields cannot sit above covers.
  try {
    const form = pdfLibDoc.getForm();
    if (form.getFields().length > 0) {
      form.flatten();
    }
  } catch {
    // No form / flatten unsupported for this file.
  }

  // Standard fonts cache to avoid re-embedding
  const fontCache: Record<string, any> = {};
  const getEmbeddedFont = async (family: string, isBold: boolean, isItalic: boolean) => {
    let name = family;
    const mappedFamily = normalizePdfFontFamily(family);

    if (mappedFamily === 'Helvetica') {
      if (isBold && isItalic) name = StandardFonts.HelveticaBoldOblique;
      else if (isBold) name = StandardFonts.HelveticaBold;
      else if (isItalic) name = StandardFonts.HelveticaOblique;
      else name = StandardFonts.Helvetica;
    } else if (mappedFamily === 'Times-Roman') {
      if (isBold && isItalic) name = StandardFonts.TimesRomanBoldItalic;
      else if (isBold) name = StandardFonts.TimesRomanBold;
      else if (isItalic) name = StandardFonts.TimesRomanItalic;
      else name = StandardFonts.TimesRoman;
    } else if (mappedFamily === 'Courier') {
      if (isBold && isItalic) name = StandardFonts.CourierBoldOblique;
      else if (isBold) name = StandardFonts.CourierBold;
      else if (isItalic) name = StandardFonts.CourierOblique;
      else name = StandardFonts.Courier;
    }

    if (!fontCache[name]) {
      fontCache[name] = await pdfLibDoc.embedFont(name as any);
    }
    return fontCache[name];
  };

  // Process mods page by page
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const pageMods = modifications
      .filter((m) => m.pageIndex === i)
      .slice()
      .sort((a, b) => exportPaintOrder(a) - exportPaintOrder(b));
    if (pageMods.length === 0) continue;

    const viewport = pageViewports[i];
    if (!viewport) {
      console.warn(`No viewport found for page ${i}`);
      continue;
    }

    // Covers go into the content stream; strip leftover Annots that would paint above.
    if (pageMods.some(isEraseCover)) {
      stripPageAnnots(page);
    }

    const { width: pageWidth } = page.getSize();
    const pageRotation = page.getRotation().angle;

    for (const mod of pageMods) {
      try {
        // UI coordinates (mod.x, mod.y) to PDF coordinates (pdfX, pdfY)
        const [pdfX, pdfY] = viewport.convertToPdfPoint(mod.x, mod.y);

        // Normalize scale factor
        const viewportRawWidth = viewport.width / viewport.scale;
        const scaleFactor = viewportRawWidth > 0 ? pageWidth / viewportRawWidth : 1;

        const width = (mod.width || (mod.type === 'text' ? 150 : 100)) * scaleFactor;
        const height = (mod.height || (mod.type === 'text' ? 30 : 20)) * scaleFactor;
        const modRotation = mod.rotation || 0;
        const totalRotation = degrees((pageRotation + modRotation) % 360);

        if (mod.type === 'text' && mod.content) {
          const fontSize = (mod.fontSize || 12) * scaleFactor;
          const currentFont = await getEmbeddedFont(mod.fontFamily || 'Helvetica', !!mod.bold, !!mod.italic);

          if (mod.backgroundColor && mod.backgroundColor !== 'transparent') {
            page.drawRectangle({
              x: pdfX,
              y: pdfY - height,
              width: width,
              height: height,
              color: hexToRgb(mod.backgroundColor),
              rotate: totalRotation,
            });
          }

          const padding = 4 * scaleFactor;
          const lineHeight = fontSize * 1.2;
          const lines = mod.content.split('\n');
          const textColor = mod.color ? hexToRgb(mod.color) : rgb(0, 0, 0);

          lines.forEach((line, index) => {
            page.drawText(line, {
              x: pdfX + padding,
              y: pdfY - padding - fontSize * 0.85 - index * lineHeight,
              size: fontSize,
              font: currentFont,
              color: textColor,
              rotate: totalRotation,
            });
          });
        } else if (mod.type === 'whiteout') {
          const rectColor = coverFillColor(mod);
          const inflate = 0.75 * scaleFactor;
          const w = Math.abs(width) + inflate * 2;
          const h = Math.abs(height) + inflate * 2;
          const x = pdfX - inflate;
          const y = pdfY - height - inflate;

          if (mod.shape === 'circle') {
            page.drawEllipse({
              x: x + w / 2,
              y: y + h / 2,
              xScale: w / 2,
              yScale: h / 2,
              color: rectColor,
              opacity: 1,
              borderWidth: 0,
              rotate: totalRotation,
            });
          } else {
            page.drawRectangle({
              x,
              y,
              width: w,
              height: h,
              color: rectColor,
              opacity: 1,
              borderWidth: 0,
              rotate: totalRotation,
            });
          }
        } else if (mod.type === 'shape') {
          const rectColor = mod.color ? hexToRgb(mod.color) : rgb(0, 0, 0);

          if (mod.shape === 'circle') {
            page.drawEllipse({
              x: pdfX + width / 2,
              y: pdfY - height / 2,
              xScale: width / 2,
              yScale: height / 2,
              borderColor: rectColor,
              borderWidth: 2 * scaleFactor,
              rotate: totalRotation,
            });
          } else if (mod.shape === 'arrow') {
            const sX =
              mod.startX !== undefined
                ? viewport.convertToPdfPoint(mod.startX, mod.startY!)[0]
                : mod.isFlippedX
                  ? pdfX + width
                  : pdfX;
            const sY =
              mod.startX !== undefined
                ? viewport.convertToPdfPoint(mod.startX, mod.startY!)[1]
                : mod.isFlippedY
                  ? pdfY - height
                  : pdfY;
            const eX =
              mod.endX !== undefined
                ? viewport.convertToPdfPoint(mod.endX, mod.endY!)[0]
                : mod.isFlippedX
                  ? pdfX
                  : pdfX + width;
            const eY =
              mod.endX !== undefined
                ? viewport.convertToPdfPoint(mod.endX, mod.endY!)[1]
                : mod.isFlippedY
                  ? pdfY - height
                  : pdfY;

            const dx = eX - sX;
            const dy = eY - sY;
            const angle = Math.atan2(dy, dx);
            const headLength = 12 * scaleFactor;
            const headAngle = Math.PI / 8;
            const stroke = 2 * scaleFactor;

            const tip = { x: eX, y: eY };
            const wingA = {
              x: eX - headLength * Math.cos(angle - headAngle),
              y: eY - headLength * Math.sin(angle - headAngle),
            };
            const wingB = {
              x: eX - headLength * Math.cos(angle + headAngle),
              y: eY - headLength * Math.sin(angle + headAngle),
            };

            const baseMidX = (wingA.x + wingB.x) / 2;
            const baseMidY = (wingA.y + wingB.y) / 2;

            page.drawLine({
              start: { x: sX, y: sY },
              end: { x: baseMidX, y: baseMidY },
              thickness: stroke,
              color: rectColor,
              lineCap: LineCapStyle.Round,
            });

            const svgPath = [
              'M 0 0',
              `L ${wingA.x - tip.x} ${-(wingA.y - tip.y)}`,
              `L ${wingB.x - tip.x} ${-(wingB.y - tip.y)}`,
              'Z',
            ].join(' ');

            page.drawSvgPath(svgPath, {
              x: tip.x,
              y: tip.y,
              color: rectColor,
              borderColor: rectColor,
              borderWidth: 0.25 * scaleFactor,
            });
          } else {
            page.drawRectangle({
              x: pdfX,
              y: pdfY - height,
              width: width,
              height: height,
              borderColor: rectColor,
              borderWidth: 2 * scaleFactor,
              rotate: totalRotation,
            });
          }
        } else if (mod.type === 'brush' && isEraseCover(mod) && mod.points && mod.points.length >= 1) {
          drawEraseBrushStroke(page, mod, viewport, scaleFactor);
        } else if ((mod.type === 'brush' || mod.type === 'highlighter') && mod.points && mod.points.length > 1) {
          const drawColor = mod.color ? hexToRgb(mod.color) : rgb(0, 0, 0);
          const thickness = (mod.width || (mod.type === 'highlighter' ? 15 : 10)) * scaleFactor;
          const opacity = mod.opacity !== undefined ? mod.opacity : mod.type === 'highlighter' ? 0.35 : 1;
          const lineCap = mod.type === 'highlighter' ? LineCapStyle.Butt : LineCapStyle.Round;

          for (let j = 0; j < mod.points.length - 1; j++) {
            const p1 = mod.points[j];
            const p2 = mod.points[j + 1];
            const [x1, y1] = viewport.convertToPdfPoint(p1.x, p1.y);
            const [x2, y2] = viewport.convertToPdfPoint(p2.x, p2.y);

            page.drawLine({
              start: { x: x1, y: y1 },
              end: { x: x2, y: y2 },
              thickness: thickness,
              color: drawColor,
              opacity: opacity,
              lineCap,
            });
          }
        } else if (mod.type === 'image' && mod.dataUrl) {
          let imgBytes: ArrayBuffer;
          if (mod.dataUrl.startsWith('data:')) {
            const base64Parts = mod.dataUrl.split(',');
            const base64Str = base64Parts[1];
            const binaryString = window.atob(base64Str);
            const len = binaryString.length;
            const bytes = new Uint8Array(len);
            for (let j = 0; j < len; j++) {
              bytes[j] = binaryString.charCodeAt(j);
            }
            imgBytes = bytes.buffer;
          } else {
            imgBytes = await fetch(mod.dataUrl).then((res) => res.arrayBuffer());
          }
          let image;
          if (mod.dataUrl.includes('png')) {
            image = await pdfLibDoc.embedPng(imgBytes);
          } else {
            image = await pdfLibDoc.embedJpg(imgBytes);
          }
          page.drawImage(image, {
            x: pdfX,
            y: pdfY - height,
            width: width,
            height: height,
            rotate: totalRotation,
          });
        }
      } catch (modError) {
        console.error('Error applying mod:', mod.id, modError);
      }
    }
  }

  return pdfLibDoc.save();
}

export async function exportEditedPdf(
  file: File,
  modifications: PDFModification[],
  pageViewports: Record<number, PageViewport>,
): Promise<void> {
  const pdfBytes = await buildEditedPdfBytes(file, modifications, pageViewports);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  saveAs(blob, `edited_${file.name || 'document.pdf'}`);
  console.log('Export finished successfully');
}
