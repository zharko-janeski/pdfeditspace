import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';

/** Force text into characters Helvetica / WinAnsi can always draw. */
function sanitizeForWinAnsi(text: string): string {
  const map: Record<string, string> = {
    '\u2018': "'", '\u2019': "'", '\u201A': "'", '\u201B': "'",
    '\u201C': '"', '\u201D': '"', '\u201E': '"',
    '\u2013': '-', '\u2014': '-', '\u2026': '...',
    '\u00A0': ' ', '\u2022': '-', '\u00B7': '-',
    '\u20AC': 'EUR', '\u00A3': 'GBP', '\u00A5': 'YEN',
    'Á': 'A', 'À': 'A', 'Â': 'A', 'Ä': 'A', 'Ă': 'A', 'Ą': 'A', 'Å': 'A',
    'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ă': 'a', 'ą': 'a', 'å': 'a',
    'Č': 'C', 'Ć': 'C', 'Ç': 'C', 'č': 'c', 'ć': 'c', 'ç': 'c',
    'Ď': 'D', 'Đ': 'D', 'ď': 'd', 'đ': 'd',
    'É': 'E', 'È': 'E', 'Ê': 'E', 'Ë': 'E', 'Ě': 'E', 'Ę': 'E', 'Ė': 'E',
    'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'ě': 'e', 'ę': 'e', 'ė': 'e',
    'Í': 'I', 'Ì': 'I', 'Î': 'I', 'Ï': 'I', 'Į': 'I',
    'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i', 'į': 'i',
    'Ĺ': 'L', 'Ľ': 'L', 'Ł': 'L', 'ĺ': 'l', 'ľ': 'l', 'ł': 'l',
    'Ň': 'N', 'Ń': 'N', 'Ñ': 'N', 'ň': 'n', 'ń': 'n', 'ñ': 'n',
    'Ó': 'O', 'Ò': 'O', 'Ô': 'O', 'Ö': 'O', 'Ő': 'O', 'Ø': 'O',
    'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'ő': 'o', 'ø': 'o',
    'Ř': 'R', 'Ŕ': 'R', 'ř': 'r', 'ŕ': 'r',
    'Š': 'S', 'Ś': 'S', 'Ş': 'S', 'š': 's', 'ś': 's', 'ş': 's', 'ß': 'ss',
    'Ť': 'T', 'Ţ': 'T', 'ť': 't', 'ţ': 't',
    'Ú': 'U', 'Ù': 'U', 'Û': 'U', 'Ü': 'U', 'Ů': 'U', 'Ű': 'U', 'Ų': 'U',
    'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u', 'ů': 'u', 'ű': 'u', 'ų': 'u',
    'Ý': 'Y', 'Ÿ': 'Y', 'ý': 'y', 'ÿ': 'y',
    'Ž': 'Z', 'Ź': 'Z', 'Ż': 'Z', 'ž': 'z', 'ź': 'z', 'ż': 'z',
  };

  let out = '';
  for (const ch of text) {
    if (map[ch] !== undefined) {
      out += map[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (ch === '\n' || ch === '\r' || ch === '\t') {
      out += ' ';
    } else if (code >= 32 && code <= 126) {
      out += ch;
    } else {
      // Avoid Latin-1 edge cases that still break WinAnsi in pdf-lib
      out += '?';
    }
  }
  return out.replace(/\s+/g, ' ');
}

function measureWidth(font: PDFFont, text: string, size: number): number {
  const safe = sanitizeForWinAnsi(text);
  if (!safe) return 0;
  try {
    return font.widthOfTextAtSize(safe, size);
  } catch {
    return font.widthOfTextAtSize(safe.replace(/[^\x20-\x7E]/g, '?'), size);
  }
}

function safeDrawText(
  page: PDFPage,
  text: string,
  opts: { x: number; y: number; size: number; font: PDFFont; color: ReturnType<typeof rgb> },
): number {
  const cleaned = sanitizeForWinAnsi(text);
  if (!cleaned.trim()) return 0;
  try {
    page.drawText(cleaned, opts);
    return measureWidth(opts.font, cleaned, opts.size);
  } catch {
    const ascii = cleaned.replace(/[^\x20-\x7E]/g, '?');
    if (!ascii.trim()) return 0;
    page.drawText(ascii, opts);
    return measureWidth(opts.font, ascii, opts.size);
  }
}

export async function convertWordToPdf(wordFile: File): Promise<File> {
  const arrayBuffer = await wordFile.arrayBuffer();
  const mammothMod: any = await import('mammoth');
  const mammoth = mammothMod.default ?? mammothMod;

  if (typeof mammoth.convertToHtml !== 'function') {
    throw new Error('Word converter failed to load (mammoth).');
  }

  const result = await mammoth.convertToHtml({ arrayBuffer });
  const html = result.value || '';

  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const italicFont = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const boldItalicFont = await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique);

  let page = pdfDoc.addPage();
  const { width: pageWidth, height: pageHeight } = page.getSize();
  const margin = 50;
  const maxWidth = pageWidth - margin * 2;
  let y = pageHeight - margin;

  interface TextSegment {
    text: string;
    font: PDFFont;
    fontSize: number;
    color: ReturnType<typeof rgb>;
    underline: boolean;
  }

  const ensureSpace = (needed: number) => {
    if (y < margin + needed) {
      page = pdfDoc.addPage();
      y = pageHeight - margin;
    }
  };

  const drawSegments = (segments: TextSegment[]) => {
    let lineSegments: TextSegment[] = [];
    let lineWidth = 0;

    const flushLine = () => {
      if (lineSegments.length === 0) return;
      ensureSpace(15);

      let drawX = margin;
      let maxHeight = 0;
      for (const seg of lineSegments) {
        const text = sanitizeForWinAnsi(seg.text);
        if (!text) continue;
        const w = safeDrawText(page, text, {
          x: drawX,
          y,
          size: seg.fontSize,
          font: seg.font,
          color: seg.color,
        });
        if (seg.underline && w > 0) {
          page.drawLine({
            start: { x: drawX, y: y - 2 },
            end: { x: drawX + w, y: y - 2 },
            thickness: 0.5,
            color: seg.color,
          });
        }
        drawX += w;
        maxHeight = Math.max(maxHeight, seg.fontSize);
      }

      y -= maxHeight + 4;
      lineSegments = [];
      lineWidth = 0;
    };

    for (const seg of segments) {
      const safe = sanitizeForWinAnsi(seg.text);
      // Keep spaces as separate tokens for wrapping (no lookbehind — more compatible)
      const words = safe.split(/(\s+)/);
      for (const word of words) {
        if (!word) continue;
        const wordWidth = measureWidth(seg.font, word, seg.fontSize);
        if (lineWidth + wordWidth > maxWidth && lineWidth > 0 && word.trim()) {
          flushLine();
        }
        lineSegments.push({ ...seg, text: word });
        lineWidth += wordWidth;
      }
    }

    flushLine();
  };

  const parseNode = (
    node: Node,
    currentStyles: { fontSize: number; bold: boolean; italic: boolean; underline: boolean; color?: ReturnType<typeof rgb> },
  ): TextSegment[] => {
    let segments: TextSegment[] = [];
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.textContent || '';
      if (!raw.trim()) return segments;
      let selectedFont = font;
      if (currentStyles.bold && currentStyles.italic) selectedFont = boldItalicFont;
      else if (currentStyles.bold) selectedFont = boldFont;
      else if (currentStyles.italic) selectedFont = italicFont;

      segments.push({
        text: raw,
        font: selectedFont,
        fontSize: currentStyles.fontSize,
        color: currentStyles.color || rgb(0, 0, 0),
        underline: currentStyles.underline,
      });
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const tagName = el.tagName.toLowerCase();
      if (tagName === 'br') {
        segments.push({
          text: ' ',
          font,
          fontSize: currentStyles.fontSize,
          color: currentStyles.color || rgb(0, 0, 0),
          underline: false,
        });
        return segments;
      }
      const newStyles = { ...currentStyles };
      if (tagName === 'strong' || tagName === 'b') newStyles.bold = true;
      if (tagName === 'em' || tagName === 'i') newStyles.italic = true;
      if (tagName === 'u' || tagName === 'ins') newStyles.underline = true;
      if (tagName === 'a') {
        newStyles.color = rgb(0.1, 0.3, 0.9);
        newStyles.underline = true;
      }
      Array.from(el.childNodes).forEach(child => {
        segments = segments.concat(parseNode(child, newStyles));
      });
    }
    return segments;
  };

  const blocks: HTMLElement[] = [];
  const collectBlocks = (root: HTMLElement) => {
    Array.from(root.children).forEach(child => {
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === 'table') {
        el.querySelectorAll('tr').forEach(tr => {
          const cellTexts = Array.from(tr.querySelectorAll('th,td')).map(c => c.textContent?.trim() || '');
          if (cellTexts.some(Boolean)) {
            const fake = document.createElement('p');
            fake.textContent = cellTexts.filter(Boolean).join('  |  ');
            blocks.push(fake);
          }
        });
      } else if (tag === 'ul' || tag === 'ol') {
        Array.from(el.children).forEach(li => {
          if ((li as HTMLElement).tagName.toLowerCase() === 'li') {
            blocks.push(li as HTMLElement);
          }
        });
      } else if (tag === 'div') {
        collectBlocks(el);
      } else {
        blocks.push(el);
      }
    });
  };
  collectBlocks(tempDiv);

  if (blocks.length === 0 && tempDiv.textContent?.trim()) {
    const fake = document.createElement('p');
    fake.textContent = tempDiv.textContent;
    blocks.push(fake);
  }

  for (const el of blocks) {
    ensureSpace(40);

    const tagName = el.tagName.toLowerCase();
    let baseFontSize = 11;
    let isBold = false;
    let spacing = 10;

    if (tagName.startsWith('h')) {
      const level = parseInt(tagName.charAt(1), 10) || 1;
      baseFontSize = Math.max(12, 18 - level * 2);
      isBold = true;
      spacing = baseFontSize + 6;
      y -= 8;
    } else if (tagName === 'li') {
      baseFontSize = 11;
      spacing = 8;
      safeDrawText(page, '- ', {
        x: margin - 15,
        y,
        size: baseFontSize,
        font: boldFont,
        color: rgb(0, 0, 0),
      });
    }

    const segments = parseNode(el, { fontSize: baseFontSize, bold: isBold, italic: false, underline: false });
    if (segments.length > 0) {
      drawSegments(segments);
      y -= spacing;
    }
  }

  if (blocks.length === 0) {
    safeDrawText(page, '(Empty document)', {
      x: margin,
      y,
      size: 12,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
  }

  const pdfBytes = await pdfDoc.save();
  const outName = wordFile.name.replace(/\.docx$/i, '.pdf');
  const bytes = pdfBytes instanceof Uint8Array ? pdfBytes : new Uint8Array(pdfBytes as ArrayBuffer);
  return new File([bytes], outName, { type: 'application/pdf' });
}
