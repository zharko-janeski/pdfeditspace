import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { loadFontSet, pickFont, type FontSet } from './pdfFonts';

type Rgb = ReturnType<typeof rgb>;

const PAGE_MARGIN = 50;
const DEFAULT_FONT_SIZE = 11;
const LINE_HEIGHT_RATIO = 1.35;
const LIST_INDENT = 18;

/** Characters Helvetica/WinAnsi cannot draw, mapped to safe lookalikes (fallback path only). */
const WIN_ANSI_FALLBACK: Record<string, string> = {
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

function toWinAnsi(text: string): string {
  let out = '';
  for (const ch of text) {
    const mapped = WIN_ANSI_FALLBACK[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    const code = ch.charCodeAt(0);
    if (ch === '\n' || ch === '\r' || ch === '\t') out += ' ';
    else if (code >= 32 && code <= 126) out += ch;
    else out += '?';
  }
  return out;
}

/** Keep every character when a Unicode font is embedded; only tidy whitespace. */
function toUnicodeSafe(text: string): string {
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[\r\n\t]/g, ' ');
}

function prepareText(text: string, fonts: FontSet): string {
  const cleaned = fonts.unicode ? toUnicodeSafe(text) : toWinAnsi(text);
  return cleaned.replace(/ {2,}/g, ' ');
}

function measure(font: PDFFont, text: string, size: number): number {
  if (!text) return 0;
  try {
    return font.widthOfTextAtSize(text, size);
  } catch {
    try {
      return font.widthOfTextAtSize(text.replace(/[^\x20-\x7E]/g, '?'), size);
    } catch {
      return text.length * size * 0.5;
    }
  }
}

function drawTextSafely(
  page: PDFPage,
  text: string,
  opts: { x: number; y: number; size: number; font: PDFFont; color: Rgb },
): number {
  if (!text.trim()) return measure(opts.font, text, opts.size);
  try {
    page.drawText(text, opts);
    return measure(opts.font, text, opts.size);
  } catch {
    const ascii = text.replace(/[^\x20-\x7E]/g, '?');
    if (!ascii.trim()) return 0;
    try {
      page.drawText(ascii, opts);
      return measure(opts.font, ascii, opts.size);
    } catch {
      return 0;
    }
  }
}

interface Segment {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  size: number;
  color: Rgb;
}

interface InlineStyles {
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: Rgb;
}

interface TableCellContent {
  text: string;
  bold: boolean;
}

type Block =
  | { kind: 'text'; segments: Segment[]; spacingBefore: number; spacingAfter: number; indent: number; marker?: string }
  | { kind: 'image'; bytes: Uint8Array; mime: string }
  | { kind: 'table'; rows: TableCellContent[][] };

interface LinePart {
  text: string;
  font: PDFFont;
  size: number;
  color: Rgb;
  underline: boolean;
  width: number;
}

interface Line {
  parts: LinePart[];
  width: number;
  height: number;
}

function collectSegments(node: Node, styles: InlineStyles, fonts: FontSet): Segment[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.textContent || '';
    if (!raw.trim()) return [];
    return [{
      text: prepareText(raw, fonts),
      bold: styles.bold,
      italic: styles.italic,
      underline: styles.underline,
      size: styles.size,
      color: styles.color,
    }];
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return [];

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'img') return [];

  const next: InlineStyles = { ...styles };
  if (tag === 'strong' || tag === 'b') next.bold = true;
  if (tag === 'em' || tag === 'i') next.italic = true;
  if (tag === 'u' || tag === 'ins') next.underline = true;
  if (tag === 'sup' || tag === 'sub') next.size = styles.size * 0.75;
  if (tag === 'a') {
    next.color = rgb(0.1, 0.3, 0.9);
    next.underline = true;
  }

  const segments: Segment[] = [];
  el.childNodes.forEach(child => {
    segments.push(...collectSegments(child, next, fonts));
  });
  return segments;
}

function decodeDataUri(src: string): { bytes: Uint8Array; mime: string } | null {
  const match = /^data:([^;,]+);base64,(.*)$/i.exec(src);
  if (!match) return null;

  const mime = match[1].toLowerCase();
  if (!mime.includes('png') && !mime.includes('jpeg') && !mime.includes('jpg')) return null;

  try {
    const binary = window.atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { bytes, mime };
  } catch {
    return null;
  }
}

function headingSize(level: number): number {
  return Math.max(12, 24 - level * 2.5);
}

function buildBlocks(root: HTMLElement, fonts: FontSet): Block[] {
  const blocks: Block[] = [];

  const pushImages = (el: HTMLElement) => {
    el.querySelectorAll('img').forEach(img => {
      const decoded = decodeDataUri(img.getAttribute('src') || '');
      if (decoded) blocks.push({ kind: 'image', bytes: decoded.bytes, mime: decoded.mime });
    });
  };

  const pushTextBlock = (
    el: HTMLElement,
    styles: InlineStyles,
    spacingBefore: number,
    spacingAfter: number,
    indent = 0,
    marker?: string,
  ) => {
    pushImages(el);
    const segments = collectSegments(el, styles, fonts);
    if (segments.length === 0) return;
    blocks.push({ kind: 'text', segments, spacingBefore, spacingAfter, indent, marker });
  };

  const baseStyles = (size = DEFAULT_FONT_SIZE, bold = false): InlineStyles => ({
    size,
    bold,
    italic: false,
    underline: false,
    color: rgb(0, 0, 0),
  });

  const walk = (parent: HTMLElement) => {
    Array.from(parent.children).forEach(child => {
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === 'table') {
        const rows: TableCellContent[][] = [];
        el.querySelectorAll('tr').forEach(tr => {
          const cells = Array.from(tr.querySelectorAll('th,td')).map(cell => ({
            text: prepareText(cell.textContent || '', fonts).trim(),
            bold: cell.tagName.toLowerCase() === 'th',
          }));
          if (cells.length > 0) rows.push(cells);
        });
        if (rows.length > 0) blocks.push({ kind: 'table', rows });
        return;
      }

      if (tag === 'ul' || tag === 'ol') {
        let counter = 1;
        Array.from(el.children).forEach(item => {
          const li = item as HTMLElement;
          if (li.tagName.toLowerCase() !== 'li') return;
          const marker = tag === 'ol' ? `${counter++}.` : '\u2022';
          pushTextBlock(li, baseStyles(), 0, 4, LIST_INDENT, marker);
        });
        return;
      }

      if (/^h[1-6]$/.test(tag)) {
        const level = parseInt(tag.charAt(1), 10);
        pushTextBlock(el, baseStyles(headingSize(level), true), 14, 8);
        return;
      }

      if (tag === 'div' || tag === 'section' || tag === 'article' || tag === 'blockquote') {
        const indent = tag === 'blockquote' ? LIST_INDENT : 0;
        if (indent > 0) {
          pushTextBlock(el, baseStyles(), 6, 10, indent);
        } else {
          walk(el);
        }
        return;
      }

      if (tag === 'hr') {
        blocks.push({ kind: 'text', segments: [], spacingBefore: 6, spacingAfter: 6, indent: 0 });
        return;
      }

      pushTextBlock(el, baseStyles(), 0, 10);
    });
  };

  walk(root);

  if (blocks.length === 0 && root.textContent?.trim()) {
    blocks.push({
      kind: 'text',
      segments: [{
        text: prepareText(root.textContent, fonts),
        bold: false,
        italic: false,
        underline: false,
        size: DEFAULT_FONT_SIZE,
        color: rgb(0, 0, 0),
      }],
      spacingBefore: 0,
      spacingAfter: 10,
      indent: 0,
    });
  }

  return blocks;
}

function layoutLines(segments: Segment[], fonts: FontSet, maxWidth: number): Line[] {
  const lines: Line[] = [];
  let current: LinePart[] = [];
  let currentWidth = 0;

  const flush = () => {
    if (current.length === 0) return;
    // Trailing spaces should not affect alignment or underline width.
    const last = current[current.length - 1];
    if (!last.text.trim()) {
      current.pop();
      currentWidth -= last.width;
    }
    if (current.length > 0) {
      lines.push({
        parts: current,
        width: currentWidth,
        height: Math.max(...current.map(p => p.size)) * LINE_HEIGHT_RATIO,
      });
    }
    current = [];
    currentWidth = 0;
  };

  for (const segment of segments) {
    const font = pickFont(fonts, segment.bold, segment.italic);
    const tokens = segment.text.split(/(\s+)/).filter(token => token.length > 0);

    for (const token of tokens) {
      const width = measure(font, token, segment.size);
      const isSpace = !token.trim();

      if (!isSpace && currentWidth + width > maxWidth && current.length > 0) {
        flush();
      }
      if (isSpace && current.length === 0) continue;

      current.push({
        text: token,
        font,
        size: segment.size,
        color: segment.color,
        underline: segment.underline,
        width,
      });
      currentWidth += width;
    }
  }

  flush();
  return lines;
}

export async function convertWordToPdf(wordFile: File): Promise<File> {
  const arrayBuffer = await wordFile.arrayBuffer();
  const mammothMod: any = await import('mammoth');
  const mammoth = mammothMod.default ?? mammothMod;

  if (typeof mammoth.convertToHtml !== 'function') {
    throw new Error('Word converter failed to load (mammoth).');
  }

  const result = await mammoth.convertToHtml({ arrayBuffer });
  const container = document.createElement('div');
  container.innerHTML = result.value || '';

  const pdfDoc = await PDFDocument.create();
  const fonts = await loadFontSet(pdfDoc);

  let page = pdfDoc.addPage();
  const { width: pageWidth, height: pageHeight } = page.getSize();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;
  let y = pageHeight - PAGE_MARGIN;

  const newPage = () => {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    y = pageHeight - PAGE_MARGIN;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < PAGE_MARGIN) newPage();
  };

  const drawLine = (line: Line, x: number) => {
    ensureSpace(line.height);
    const baseline = y - line.height * 0.8;
    let cursorX = x;

    for (const part of line.parts) {
      drawTextSafely(page, part.text, {
        x: cursorX,
        y: baseline,
        size: part.size,
        font: part.font,
        color: part.color,
      });
      if (part.underline && part.text.trim()) {
        page.drawLine({
          start: { x: cursorX, y: baseline - 2 },
          end: { x: cursorX + part.width, y: baseline - 2 },
          thickness: 0.5,
          color: part.color,
        });
      }
      cursorX += part.width;
    }

    y -= line.height;
  };

  const renderText = (block: Extract<Block, { kind: 'text' }>) => {
    y -= block.spacingBefore;
    const x = PAGE_MARGIN + block.indent;
    const lines = layoutLines(block.segments, fonts, contentWidth - block.indent);

    lines.forEach((line, index) => {
      if (index === 0 && block.marker) {
        ensureSpace(line.height);
        const markerFont = pickFont(fonts, false, false);
        drawTextSafely(page, block.marker, {
          x: PAGE_MARGIN,
          y: y - line.height * 0.8,
          size: DEFAULT_FONT_SIZE,
          font: markerFont,
          color: rgb(0, 0, 0),
        });
      }
      drawLine(line, x);
    });

    y -= block.spacingAfter;
  };

  const renderImage = async (block: Extract<Block, { kind: 'image' }>) => {
    try {
      const image = block.mime.includes('png')
        ? await pdfDoc.embedPng(block.bytes)
        : await pdfDoc.embedJpg(block.bytes);

      const scale = Math.min(1, contentWidth / image.width);
      const drawWidth = image.width * scale;
      const drawHeight = image.height * scale;

      const maxHeight = pageHeight - PAGE_MARGIN * 2;
      const finalHeight = Math.min(drawHeight, maxHeight);
      const finalWidth = drawWidth * (finalHeight / drawHeight);

      ensureSpace(finalHeight + 10);
      page.drawImage(image, {
        x: PAGE_MARGIN + (contentWidth - finalWidth) / 2,
        y: y - finalHeight,
        width: finalWidth,
        height: finalHeight,
      });
      y -= finalHeight + 12;
    } catch (error) {
      console.warn('Skipped an image that could not be embedded:', error);
    }
  };

  const renderTable = (block: Extract<Block, { kind: 'table' }>) => {
    const columnCount = Math.max(...block.rows.map(row => row.length));
    if (columnCount === 0) return;

    const columnWidth = contentWidth / columnCount;
    const cellPadding = 5;
    const cellFontSize = 10;

    block.rows.forEach((row, rowIndex) => {
      const cellLines = Array.from({ length: columnCount }, (_, columnIndex) => {
        const cell = row[columnIndex];
        if (!cell || !cell.text) return [] as Line[];
        return layoutLines(
          [{
            text: cell.text,
            bold: cell.bold || rowIndex === 0,
            italic: false,
            underline: false,
            size: cellFontSize,
            color: rgb(0.1, 0.12, 0.16),
          }],
          fonts,
          columnWidth - cellPadding * 2,
        );
      });

      const rowHeight = Math.max(
        cellFontSize * LINE_HEIGHT_RATIO + cellPadding * 2,
        ...cellLines.map(lines => lines.reduce((sum, line) => sum + line.height, 0) + cellPadding * 2),
      );

      ensureSpace(rowHeight);
      const rowTop = y;

      if (rowIndex === 0) {
        page.drawRectangle({
          x: PAGE_MARGIN,
          y: rowTop - rowHeight,
          width: contentWidth,
          height: rowHeight,
          color: rgb(0.95, 0.95, 0.97),
        });
      }

      cellLines.forEach((lines, columnIndex) => {
        const cellX = PAGE_MARGIN + columnWidth * columnIndex;
        let textY = rowTop - cellPadding;

        for (const line of lines) {
          let partX = cellX + cellPadding;
          for (const part of line.parts) {
            drawTextSafely(page, part.text, {
              x: partX,
              y: textY - line.height * 0.8,
              size: part.size,
              font: part.font,
              color: part.color,
            });
            partX += part.width;
          }
          textY -= line.height;
        }

        page.drawRectangle({
          x: cellX,
          y: rowTop - rowHeight,
          width: columnWidth,
          height: rowHeight,
          borderColor: rgb(0.8, 0.83, 0.88),
          borderWidth: 0.75,
        });
      });

      y = rowTop - rowHeight;
    });

    y -= 12;
  };

  const blocks = buildBlocks(container, fonts);

  for (const block of blocks) {
    if (block.kind === 'text') renderText(block);
    else if (block.kind === 'image') await renderImage(block);
    else renderTable(block);
  }

  if (blocks.length === 0) {
    drawTextSafely(page, '(Empty document)', {
      x: PAGE_MARGIN,
      y,
      size: 12,
      font: fonts.regular,
      color: rgb(0.4, 0.4, 0.4),
    });
  }

  const pdfBytes = await pdfDoc.save();
  const outName = wordFile.name.replace(/\.docx$/i, '.pdf');
  const bytes = pdfBytes instanceof Uint8Array ? pdfBytes : new Uint8Array(pdfBytes as ArrayBuffer);
  return new File([bytes], outName, { type: 'application/pdf' });
}
