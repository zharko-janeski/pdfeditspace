import { PDFDocument, rgb, StandardFonts, degrees, LineCapStyle } from 'pdf-lib';
import { saveAs } from 'file-saver';
import type { PDFModification } from '../types/pdf';
import type { PageViewport } from './pdfjsSetup';
import { hexToRgb } from './pdfColors';
import { normalizePdfFontFamily } from './utils';

export async function exportEditedPdf(
  file: File,
  modifications: PDFModification[],
  pageViewports: Record<number, PageViewport>,
): Promise<void> {
  const existingPdfBytes = await file.arrayBuffer();
  const pdfLibDoc = await PDFDocument.load(existingPdfBytes);
  const pages = pdfLibDoc.getPages();
  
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
      .filter(m => m.pageIndex === i)
      .slice()
      .sort((a, b) => {
        const rank = (m: typeof a) => {
          if (m.type === 'whiteout' || (m.type === 'brush' && (m.isErase || (m.isErase == null && (m.color || '').toUpperCase() === '#FFFFFF')))) return 0;
          if (m.type === 'highlighter') return 1;
          if (m.type === 'brush') return 2;
          if (m.type === 'shape' && m.shape !== 'arrow') return 3;
          if (m.type === 'text' || m.type === 'image') return 4;
          if (m.type === 'shape' && m.shape === 'arrow') return 5;
          return 3;
        };
        return rank(a) - rank(b);
      });
    if (pageMods.length === 0) continue;
  
    const viewport = pageViewports[i];
    if (!viewport) {
      console.warn(`No viewport found for page ${i}`);
      continue;
    }
  
    const { width: pageWidth, height: pageHeight } = page.getSize();
    const pageRotation = page.getRotation().angle;
    
    for (const mod of pageMods) {
      try {
        // UI coordinates (mod.x, mod.y) to PDF coordinates (pdfX, pdfY)
        const [pdfX, pdfY] = viewport.convertToPdfPoint(mod.x, mod.y);
        
        // Normalize scale factor
        const viewportRawWidth = (viewport.width / viewport.scale);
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
        } else if (mod.type === 'whiteout' || mod.type === 'shape') {
          const rectColor = mod.color ? hexToRgb(mod.color) : (mod.type === 'whiteout' ? rgb(1, 1, 1) : rgb(0, 0, 0));
          const isWhiteout = mod.type === 'whiteout';
          
          if (mod.shape === 'circle') {
            page.drawEllipse({
              x: pdfX + (width / 2),
              y: pdfY - (height / 2),
              xScale: width / 2,
              yScale: height / 2,
              color: isWhiteout ? rectColor : undefined,
              borderColor: isWhiteout ? undefined : rectColor,
              borderWidth: isWhiteout ? 0 : (2 * scaleFactor),
              rotate: totalRotation,
            });
          } else if (mod.shape === 'arrow') {
            const sX = mod.startX !== undefined ? viewport.convertToPdfPoint(mod.startX, mod.startY!)[0] : (mod.isFlippedX ? pdfX + width : pdfX);
            const sY = mod.startX !== undefined ? viewport.convertToPdfPoint(mod.startX, mod.startY!)[1] : (mod.isFlippedY ? pdfY - height : pdfY);
            const eX = mod.endX !== undefined ? viewport.convertToPdfPoint(mod.endX, mod.endY!)[0] : (mod.isFlippedX ? pdfX : pdfX + width);
            const eY = mod.endX !== undefined ? viewport.convertToPdfPoint(mod.endX, mod.endY!)[1] : (mod.isFlippedY ? pdfY - height : pdfY);

            const dx = eX - sX;
            const dy = eY - sY;
            const angle = Math.atan2(dy, dx);
            // Match on-screen head (~14px at typical UI scale)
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

            // Stop shaft at the midpoint of the head base so it doesn't poke through the tip
            const baseMidX = (wingA.x + wingB.x) / 2;
            const baseMidY = (wingA.y + wingB.y) / 2;

            page.drawLine({
              start: { x: sX, y: sY },
              end: { x: baseMidX, y: baseMidY },
              thickness: stroke,
              color: rectColor,
              lineCap: LineCapStyle.Round,
            });

            // Filled triangle head (same as editor SVG path) — SVG y is flipped by pdf-lib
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
              color: isWhiteout ? rectColor : undefined,
              borderColor: isWhiteout ? undefined : rectColor,
              borderWidth: isWhiteout ? 0 : (2 * scaleFactor),
              rotate: totalRotation,
            });
          }
        } else if ((mod.type === 'brush' || mod.type === 'highlighter') && mod.points && mod.points.length > 1) {
          const drawColor = mod.color ? hexToRgb(mod.color) : rgb(0, 0, 0);
          const thickness = (mod.width || (mod.type === 'highlighter' ? 15 : 10)) * scaleFactor;
          const opacity = mod.opacity !== undefined ? mod.opacity : (mod.type === 'highlighter' ? 0.35 : 1);
          const lineCap = mod.type === 'highlighter' ? LineCapStyle.Butt : LineCapStyle.Round;
          
          for (let j = 0; j < mod.points.length - 1; j++) {
            const p1 = mod.points[j];
            const p2 = mod.points[j+1];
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
            imgBytes = await fetch(mod.dataUrl).then(res => res.arrayBuffer());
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
  
  const pdfBytes = await pdfLibDoc.save();
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  saveAs(blob, `edited_${file.name || 'document.pdf'}`);
  console.log('Export finished successfully');
}

