export interface TextCell {
  text: string;
  xStart: number;
  xEnd: number;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
  fontName?: string;
  color?: string;
  /** Set when this text sits inside a clickable link annotation. */
  link?: string;
}

export interface ParsedLine {
  y: number;
  cells: TextCell[];
}

export interface ParagraphBlock {
  type: 'paragraph';
  /** Baseline of the first line, in PDF points, used to interleave images. */
  y: number;
  text: string;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
  xStart: number;
  xEnd: number;
  fontName?: string;
  color?: string;
  link?: string;
  /** Set when the line began with a bullet or a numbered list marker. */
  listMarker?: 'bullet' | 'number';
  numberLabel?: string;
}

export interface TableCellOut {
  text: string;
  isBold: boolean;
  isItalic: boolean;
  fontSize: number;
  isHeader: boolean;
  fontName?: string;
  color?: string;
  link?: string;
}

export interface TableBlock {
  type: 'table';
  /** Baseline of the first row, in PDF points, used to interleave images. */
  y: number;
  columnWidths: number[];
  rows: TableCellOut[][];
}

export type LayoutBlock = ParagraphBlock | TableBlock;

/** Two cells belong to the same column when their left edges are this close (PDF points). */
const COLUMN_TOLERANCE = 14;
/** A run of lines must be at least this tall to be treated as a table. */
const MIN_TABLE_ROWS = 3;
/** Share of cells that must land in a column shared by several rows. */
const MIN_ALIGNMENT_RATIO = 0.7;

const LIST_MARKER = /^([\u2022\u25CF\u25AA\u25E6\u00B7*\u2013\u2014-]|\(?\d{1,2}[.)]|\(?[a-zA-Z][.)])\s+/;

function median(values: number[]): number {
  if (values.length === 0) return 11;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function clusterColumnStarts(lines: ParsedLine[]): number[] {
  const clusters: number[] = [];
  const starts = lines
    .flatMap(line => line.cells.map(cell => cell.xStart))
    .sort((a, b) => a - b);

  for (const start of starts) {
    const existing = clusters.find(c => Math.abs(c - start) < COLUMN_TOLERANCE);
    if (existing === undefined) clusters.push(start);
  }

  return clusters.sort((a, b) => a - b);
}

function nearestColumn(columns: number[], x: number): number {
  let bestIndex = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < columns.length; i++) {
    const diff = Math.abs(columns[i] - x);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/**
 * A run of multi-cell lines is only a real table when the same column positions
 * repeat down several rows. Without this check, ordinary paragraphs with wide
 * word spacing get converted into bordered tables.
 */
function looksLikeTable(run: ParsedLine[]): boolean {
  if (run.length < MIN_TABLE_ROWS) return false;

  const columns = clusterColumnStarts(run);
  if (columns.length < 2) return false;

  const support = new Array(columns.length).fill(0);
  for (const line of run) {
    const seen = new Set<number>();
    for (const cell of line.cells) {
      seen.add(nearestColumn(columns, cell.xStart));
    }
    seen.forEach(index => { support[index] += 1; });
  }

  const sharedColumns = support.filter(count => count >= 2).length;
  if (sharedColumns < 2) return false;

  let totalCells = 0;
  let alignedCells = 0;
  for (const line of run) {
    for (const cell of line.cells) {
      totalCells++;
      if (support[nearestColumn(columns, cell.xStart)] >= 2) alignedCells++;
    }
  }

  if (totalCells === 0) return false;
  if (alignedCells / totalCells < MIN_ALIGNMENT_RATIO) return false;

  // Most rows should agree on how many cells they hold.
  const counts = new Map<number, number>();
  for (const line of run) {
    counts.set(line.cells.length, (counts.get(line.cells.length) || 0) + 1);
  }
  const mostCommon = Math.max(...counts.values());
  return mostCommon >= 2;
}

function buildTable(run: ParsedLine[], pageWidth: number): TableBlock | null {
  const columns = clusterColumnStarts(run);
  if (columns.length === 0) return null;

  const widths = columns.map((start, index) => {
    const end = index + 1 < columns.length ? columns[index + 1] : pageWidth;
    return Math.max(10, end - start);
  });
  const widthTotal = widths.reduce((sum, w) => sum + w, 0);
  const columnWidths = widths.map(w => Math.round((w / widthTotal) * 100));

  const rows = run.map((line, rowIndex) => {
    const cells: TableCellOut[] = columns.map(() => ({
      text: '',
      isBold: false,
      isItalic: false,
      fontSize: 10,
      isHeader: rowIndex === 0,
    }));

    for (const cell of line.cells) {
      const index = nearestColumn(columns, cell.xStart);
      const target = cells[index];
      if (target.text) {
        target.text += ` ${cell.text}`;
      } else {
        cells[index] = {
          text: cell.text,
          isBold: cell.isBold,
          isItalic: cell.isItalic,
          fontSize: cell.fontSize,
          isHeader: rowIndex === 0,
          fontName: cell.fontName,
          color: cell.color,
          link: cell.link,
        };
      }
    }

    return cells;
  });

  return { type: 'table', y: run[0].y, columnWidths, rows };
}

function lineToParagraph(line: ParsedLine): ParagraphBlock {
  const lead = line.cells[0];
  const text = line.cells.map(cell => cell.text).join('   ').replace(/\s+/g, ' ').trim();

  const paragraph: ParagraphBlock = {
    type: 'paragraph',
    y: line.y,
    text,
    fontSize: lead.fontSize,
    isBold: line.cells.every(cell => cell.isBold),
    isItalic: line.cells.every(cell => cell.isItalic),
    xStart: lead.xStart,
    xEnd: Math.max(...line.cells.map(cell => cell.xEnd)),
    fontName: lead.fontName,
    color: lead.color,
    link: line.cells.find(cell => cell.link)?.link,
  };

  const match = LIST_MARKER.exec(text);
  if (match) {
    const marker = match[1];
    paragraph.text = text.slice(match[0].length).trim();
    if (/\d|[a-zA-Z]/.test(marker)) {
      paragraph.listMarker = 'number';
      paragraph.numberLabel = marker;
    } else {
      paragraph.listMarker = 'bullet';
    }
  }

  return paragraph;
}

/**
 * Join wrapped lines back into flowing paragraphs so the .docx stays editable
 * instead of breaking at every line of the original PDF.
 */
function mergeParagraphs(
  lines: ParsedLine[],
  medianSize: number,
  textRightEdge: number,
): ParagraphBlock[] {
  const blocks: ParagraphBlock[] = [];
  let previousLine: ParsedLine | null = null;

  for (const line of lines) {
    const paragraph = lineToParagraph(line);
    const last = blocks[blocks.length - 1];

    if (last && previousLine) {
      const gap = previousLine.y - line.y;
      const maxGap = Math.max(paragraph.fontSize, last.fontSize) * 1.8;
      const sameSize = Math.abs(paragraph.fontSize - last.fontSize) <= 1.2;
      const isHeading = last.fontSize > medianSize + 3 || paragraph.fontSize > medianSize + 3;
      const previousFillsColumn = last.xEnd >= textRightEdge - medianSize * 2.5;
      const previousEndsSentence = /[.!?:;]["'’)\]]?$/.test(last.text);

      const continues =
        gap > 0 &&
        gap <= maxGap &&
        sameSize &&
        !isHeading &&
        !paragraph.listMarker &&
        !last.listMarker &&
        (previousFillsColumn || !previousEndsSentence);

      if (continues) {
        last.text = `${last.text} ${paragraph.text}`.replace(/\s+/g, ' ').trim();
        last.xEnd = Math.max(last.xEnd, paragraph.xEnd);
        last.isBold = last.isBold && paragraph.isBold;
        last.isItalic = last.isItalic && paragraph.isItalic;
        previousLine = line;
        continue;
      }
    }

    blocks.push(paragraph);
    previousLine = line;
  }

  return blocks;
}

/**
 * Turn positioned text lines into paragraphs and tables.
 */
export function buildLayoutBlocks(lines: ParsedLine[], pageWidth: number): LayoutBlock[] {
  if (lines.length === 0) return [];

  const medianSize = median(lines.flatMap(line => line.cells.map(cell => cell.fontSize)));
  const textRightEdge = Math.max(...lines.map(line => Math.max(...line.cells.map(cell => cell.xEnd))));

  const blocks: LayoutBlock[] = [];
  let pending: ParsedLine[] = [];

  const flushParagraphs = () => {
    if (pending.length === 0) return;
    blocks.push(...mergeParagraphs(pending, medianSize, textRightEdge));
    pending = [];
  };

  let index = 0;
  while (index < lines.length) {
    if (lines[index].cells.length < 2) {
      pending.push(lines[index]);
      index++;
      continue;
    }

    let end = index;
    while (end < lines.length && lines[end].cells.length >= 2) end++;
    const run = lines.slice(index, end);

    if (looksLikeTable(run)) {
      flushParagraphs();
      const table = buildTable(run, pageWidth);
      if (table) blocks.push(table);
      else pending.push(...run);
    } else {
      pending.push(...run);
    }

    index = end;
  }

  flushParagraphs();
  return blocks;
}

export function getMedianFontSize(lines: ParsedLine[]): number {
  return median(lines.flatMap(line => line.cells.map(cell => cell.fontSize)));
}

/**
 * Map an embedded PDF font name onto a font Word actually has, so spacing
 * does not shift when the document is opened.
 */
export function mapPdfFontToWord(fontName?: string): string {
  const name = (fontName || '').toLowerCase();

  if (name.includes('courier') || name.includes('mono')) return 'Courier New';
  if (name.includes('times') || name.includes('roman')) return 'Times New Roman';
  if (name.includes('georgia')) return 'Georgia';
  if (name.includes('garamond')) return 'Garamond';
  if (name.includes('cambria')) return 'Cambria';
  if (name.includes('palatino') || name.includes('book')) return 'Book Antiqua';
  if (name.includes('serif') && !name.includes('sans')) return 'Times New Roman';
  if (name.includes('verdana')) return 'Verdana';
  if (name.includes('tahoma')) return 'Tahoma';
  if (name.includes('trebuchet')) return 'Trebuchet MS';
  if (name.includes('calibri')) return 'Calibri';
  if (name.includes('arial') || name.includes('helvetica')) return 'Arial';

  return 'Calibri';
}

function toHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0').toUpperCase();
}

/**
 * Read the dominant ink colour of a text cell from the rendered page.
 * pdf.js text content carries no colour, so the pixels are the only source.
 */
export function sampleInkColor(
  imageData: ImageData,
  xStartPx: number,
  xEndPx: number,
  yTopPx: number,
  yBottomPx: number,
): string | undefined {
  const { data, width, height } = imageData;

  const left = Math.max(0, Math.floor(xStartPx));
  const right = Math.min(width - 1, Math.ceil(xEndPx));
  const top = Math.max(0, Math.floor(yTopPx));
  const bottom = Math.min(height - 1, Math.ceil(yBottomPx));
  if (right <= left || bottom <= top) return undefined;

  const stepX = Math.max(1, Math.floor((right - left) / 60));
  const stepY = Math.max(1, Math.floor((bottom - top) / 6));

  let r = 0;
  let g = 0;
  let b = 0;
  let inkPixels = 0;

  for (let y = top; y <= bottom; y += stepY) {
    for (let x = left; x <= right; x += stepX) {
      const offset = (y * width + x) * 4;
      const pr = data[offset];
      const pg = data[offset + 1];
      const pb = data[offset + 2];
      const luminance = 0.299 * pr + 0.587 * pg + 0.114 * pb;
      if (luminance > 190) continue;
      r += pr;
      g += pg;
      b += pb;
      inkPixels++;
    }
  }

  if (inkPixels < 3) return undefined;
  return `${toHex(r / inkPixels)}${toHex(g / inkPixels)}${toHex(b / inkPixels)}`;
}
