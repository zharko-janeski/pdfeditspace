import { saveAs } from 'file-saver';
import Tesseract from 'tesseract.js';
import type { PDFDocumentProxy } from './pdfjsSetup';
import type { ConversionPhase, PDFModification, PdfToWordMode } from '../types/pdf';
import { extractPageImages } from './pdfImages';
import { extractPageLinks, findLinkAt, type LinkRegion } from './pdfLinks';
import { renderAnnotationOverlay } from './pdfAnnotationOverlay';
import {
  buildLayoutBlocks,
  getMedianFontSize,
  mapPdfFontToWord,
  sampleInkColor,
  type ParsedLine,
  type TextCell,
} from './pdfToWordLayout';

export interface PdfToWordCallbacks {
  setIsConverting: (value: boolean) => void;
  setPhase: (phase: ConversionPhase) => void;
  setProgress: (value: number) => void;
  setMessage: (message: string) => void;
}

export interface PdfToWordOptions {
  mode?: PdfToWordMode;
  /** Editor annotations, so drawings made on this website reach the Word file. */
  modifications?: PDFModification[];
}

const OCR_LANGUAGES = 'eng';
const OCR_TIMEOUT_MS = 45_000;
const RENDER_SCALE = 2.0;
/** Words are split into separate cells only when the gap clearly exceeds a space. */
const CELL_GAP_RATIO = 2.4;
const DEFAULT_TEXT_COLOR = '1A202C';
const LINK_COLOR = '0563C1';
/** PDF points are 72 dpi; Word sizes images in 96 dpi pixels. */
const POINTS_TO_PIXELS = 96 / 72;
/** PDF points to twips, the unit Word uses for frame positions. */
const POINTS_TO_TWIPS = 20;
/** PDF points to EMU, the unit Word uses to position floating pictures. */
const POINTS_TO_EMU = 12700;
/**
 * Word renders with a substitute font whose metrics differ from the embedded
 * original, so boxes get extra room rather than wrapping and breaking the layout.
 */
const FRAME_WIDTH_SLACK = 1.15;

interface PageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface RenderedPage {
  canvas: HTMLCanvasElement;
  imageData: ImageData | null;
  viewport: any;
}

/**
 * Map a rectangle from PDF user space onto the page as the reader sees it.
 * Going through the viewport keeps rotated pages correct.
 */
function toPageRect(
  viewport: any,
  x: number,
  y: number,
  width: number,
  height: number,
): PageRect {
  const [x1, y1] = viewport.convertToViewportPoint(x, y);
  const [x2, y2] = viewport.convertToViewportPoint(x + width, y + height);

  return {
    left: Math.min(x1, x2),
    top: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

function canvasToBytes(canvas: HTMLCanvasElement, quality: number): ArrayBuffer | null {
  try {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.split(',')[1];
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  } catch (error) {
    console.error('Failed to serialise page canvas:', error);
    return null;
  }
}

async function renderPage(page: any, scale: number): Promise<RenderedPage | null> {
  try {
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;

    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport, canvas }).promise;

    let imageData: ImageData | null = null;
    try {
      imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    } catch (error) {
      console.warn('Could not read page pixels (colour detection disabled):', error);
    }

    return { canvas, imageData, viewport };
  } catch (error) {
    console.error('Page render failed:', error);
    return null;
  }
}

function estimateInkRatio(imageData: ImageData): number {
  const { data, width, height } = imageData;
  const step = Math.max(1, Math.floor((width * height) / 20000));

  let ink = 0;
  let samples = 0;
  for (let i = 0; i < data.length; i += 4 * step) {
    samples++;
    const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (luminance < 220) ink++;
  }

  return samples > 0 ? ink / samples : 0;
}

/**
 * A page needs OCR when it carries almost no selectable text but clearly has
 * content on it — the signature of a scan that also contains a stamp or a page number.
 */
function needsOcr(items: any[], pageArea: number, inkRatio: number): boolean {
  const characters = items.reduce((sum, item) => sum + ((item?.str || '').trim().length), 0);
  if (characters < 25) return true;

  const density = pageArea > 0 ? characters / pageArea : 0;
  return density < 0.0004 && inkRatio > 0.03;
}

interface OcrLine {
  text: string;
  /** Page position in points, measured from the top-left. */
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Pull positioned lines out of a Tesseract result, if it reported boxes. */
function readOcrLines(data: any, scale: number): OcrLine[] {
  const lines: OcrLine[] = [];

  for (const block of data?.blocks ?? []) {
    for (const paragraph of block?.paragraphs ?? []) {
      for (const line of paragraph?.lines ?? []) {
        const text = String(line?.text ?? '').trim();
        const box = line?.bbox;
        if (!text || !box) continue;

        lines.push({
          text,
          left: box.x0 / scale,
          top: box.y0 / scale,
          width: (box.x1 - box.x0) / scale,
          height: (box.y1 - box.y0) / scale,
        });
      }
    }
  }

  return lines;
}

function isBoldFont(fontName: string): boolean {
  return /bold|black|heavy|semibold|\bsb\b|g_d0_f|g_d1_f/.test(fontName);
}

function isItalicFont(fontName: string): boolean {
  return /italic|oblique/.test(fontName);
}

/** Group positioned text items into lines, then into cells within each line. */
function extractLines(items: any[]): ParsedLine[] {
  const positioned = items.filter(
    (item: any) => item && Array.isArray(item.transform) && item.transform.length >= 6 && item.str?.trim(),
  );

  const rows: any[][] = [];
  const sorted = [...positioned].sort((a, b) => b.transform[5] - a.transform[5]);

  for (const item of sorted) {
    const itemY = item.transform[5];

    let placed = false;
    for (const row of rows) {
      const rowY = row[0].transform[5];
      const sizeRef = Math.max(Math.abs(item.transform[3]), Math.abs(row[0].transform[3])) || 10;
      if (Math.abs(rowY - itemY) < Math.max(8, sizeRef * 0.85)) {
        row.push(item);
        placed = true;
        break;
      }
    }
    if (!placed) rows.push([item]);
  }

  rows.sort((a, b) => {
    const avgA = a.reduce((sum, item) => sum + item.transform[5], 0) / a.length;
    const avgB = b.reduce((sum, item) => sum + item.transform[5], 0) / b.length;
    return avgB - avgA;
  });

  const lines: ParsedLine[] = [];

  for (const row of rows) {
    row.sort((a, b) => a.transform[4] - b.transform[4]);

    const cells: TextCell[] = [];
    let current: TextCell | null = null;

    for (const item of row) {
      const x = item.transform[4];
      const width = item.width || 0;
      const fontSize = Math.abs(item.transform[3]) || 11;
      const fontName = String(item.fontName || '').toLowerCase();
      const bold = isBoldFont(fontName);
      const italic = isItalicFont(fontName);

      if (!current) {
        current = {
          text: item.str,
          xStart: x,
          xEnd: x + width,
          fontSize,
          isBold: bold,
          isItalic: italic,
          fontName,
        };
        continue;
      }

      const gap = x - current.xEnd;
      const reference = Math.max(fontSize, current.fontSize);

      if (gap > reference * CELL_GAP_RATIO) {
        cells.push(current);
        current = {
          text: item.str,
          xStart: x,
          xEnd: x + width,
          fontSize,
          isBold: bold,
          isItalic: italic,
          fontName,
        };
      } else {
        if (gap > 1.5) current.text += ' ';
        current.text += item.str;
        current.xEnd = x + width;
        if (bold) current.isBold = true;
        if (italic) current.isItalic = true;
        if (fontSize > current.fontSize) current.fontSize = fontSize;
      }
    }

    if (current) cells.push(current);

    const cleaned = cells
      .map(cell => ({ ...cell, text: cell.text.replace(/\s+/g, ' ').trim() }))
      .filter(cell => cell.text !== '');

    if (cleaned.length > 0) {
      lines.push({ y: row[0].transform[5], cells: cleaned });
    }
  }

  return lines;
}

function applyLinks(lines: ParsedLine[], links: LinkRegion[]): void {
  if (links.length === 0) return;

  for (const line of lines) {
    for (const cell of line.cells) {
      cell.link = findLinkAt(links, (cell.xStart + cell.xEnd) / 2, line.y + cell.fontSize * 0.3);
    }
  }
}

function applyInkColors(lines: ParsedLine[], rendered: RenderedPage): void {
  if (!rendered.imageData) return;

  for (const line of lines) {
    for (const cell of line.cells) {
      try {
        const [x0, yTop] = rendered.viewport.convertToViewportPoint(
          cell.xStart,
          line.y + cell.fontSize * 0.72,
        );
        const [x1, yBottom] = rendered.viewport.convertToViewportPoint(
          cell.xEnd,
          line.y - cell.fontSize * 0.08,
        );

        const color = sampleInkColor(
          rendered.imageData,
          Math.min(x0, x1),
          Math.max(x0, x1),
          Math.min(yTop, yBottom),
          Math.max(yTop, yBottom),
        );
        if (color) cell.color = color;
      } catch {
        // Colour detection is best-effort; text still converts without it.
      }
    }
  }
}

export async function convertPdfToWord(
  docToConvert: PDFDocumentProxy,
  originalName: string,
  callbacks: PdfToWordCallbacks,
  options: PdfToWordOptions = {},
): Promise<void> {
  const mode = options.mode ?? 'layout';
  const modifications = options.modifications ?? [];

  callbacks.setIsConverting(true);
  callbacks.setPhase('parsing');
  callbacks.setProgress(5);
  callbacks.setMessage('Preparing document pages...');

  let ocrWorker: any = null;
  let ocrStatus = '';

  try {
    callbacks.setProgress(10);
    callbacks.setMessage('Starting PDF to Word conversion...');

    const totalPages = docToConvert.numPages;
    const sections: any[] = [];

    const {
      Document,
      Packer,
      Paragraph,
      TextRun,
      Table,
      TableRow,
      TableCell,
      HeadingLevel,
      WidthType,
      BorderStyle,
      ImageRun,
      ExternalHyperlink,
      FrameAnchorType,
      FrameWrap,
      HorizontalPositionRelativeFrom,
      VerticalPositionRelativeFrom,
      TextWrappingType,
    } = await import('docx');

    callbacks.setMessage(
      mode === 'layout'
        ? 'Rebuilding the original layout...'
        : 'Preserving tables, headings & editable text...',
    );

    const getOcrWorker = async () => {
      if (ocrWorker) return ocrWorker;
      ocrWorker = await Tesseract.createWorker(OCR_LANGUAGES, undefined, {
        logger: (message: any) => {
          if (message?.status === 'recognizing text') {
            callbacks.setMessage(`${ocrStatus} OCR scanning... ${Math.round(message.progress * 100)}%`);
          }
        },
      } as any);
      return ocrWorker;
    };

    /** A run of text, wrapped in a hyperlink when the PDF marked it as one. */
    const buildTextChild = (config: {
      text: string;
      size: number;
      bold?: boolean;
      italics?: boolean;
      font: string;
      color?: string;
      link?: string;
    }) => {
      const run = new TextRun({
        text: config.text,
        size: config.size,
        bold: config.bold,
        italics: config.italics,
        font: config.font,
        color: config.link ? LINK_COLOR : (config.color || DEFAULT_TEXT_COLOR),
        underline: config.link ? {} : undefined,
      });

      return config.link ? new ExternalHyperlink({ children: [run], link: config.link }) : run;
    };

    const buildInlineImage = (bytes: ArrayBuffer, rect: PageRect) =>
      new Paragraph({
        spacing: { before: 60, after: 60 },
        children: [
          new ImageRun({
            data: bytes,
            transformation: {
              width: Math.max(1, Math.round(rect.width * POINTS_TO_PIXELS)),
              height: Math.max(1, Math.round(rect.height * POINTS_TO_PIXELS)),
            },
          } as any),
        ],
      });

    /**
     * Pictures are anchored to the page and pushed behind the text, so every
     * word stays clickable in Word instead of being blocked by an image on top.
     */
    const buildBackgroundImage = (bytes: ArrayBuffer, rect: PageRect) =>
      new ImageRun({
        data: bytes,
        transformation: {
          width: Math.max(1, Math.round(rect.width * POINTS_TO_PIXELS)),
          height: Math.max(1, Math.round(rect.height * POINTS_TO_PIXELS)),
        },
        floating: {
          horizontalPosition: {
            relative: HorizontalPositionRelativeFrom.PAGE,
            offset: Math.round(Math.max(0, rect.left) * POINTS_TO_EMU),
          },
          verticalPosition: {
            relative: VerticalPositionRelativeFrom.PAGE,
            offset: Math.round(Math.max(0, rect.top) * POINTS_TO_EMU),
          },
          allowOverlap: true,
          behindDocument: true,
          wrap: { type: TextWrappingType.NONE },
        },
      } as any);

    const buildTextFrame = (rect: PageRect, child: any) =>
      new Paragraph({
        frame: {
          type: 'absolute',
          position: {
            x: Math.round(Math.max(0, rect.left) * POINTS_TO_TWIPS),
            y: Math.round(Math.max(0, rect.top) * POINTS_TO_TWIPS),
          },
          width: Math.round(rect.width * POINTS_TO_TWIPS),
          height: Math.round(rect.height * POINTS_TO_TWIPS),
          anchor: { horizontal: FrameAnchorType.PAGE, vertical: FrameAnchorType.PAGE },
          wrap: FrameWrap.NONE,
        },
        spacing: { before: 0, after: 0, line: 240 },
        children: [child],
      } as any);

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      callbacks.setProgress(Math.round(20 + (pageNumber / totalPages) * 65));

      const page = await docToConvert.getPage(pageNumber);
      const pageViewport = page.getViewport({ scale: 1.0 });
      const pageWidth = pageViewport.width;
      const pageHeight = pageViewport.height;
      const fullPage: PageRect = { left: 0, top: 0, width: pageWidth, height: pageHeight };

      const textContent = await page.getTextContent();
      const items = textContent.items as any[];

      const pageChildren: any[] = [];
      /** Pictures for this page, drawn behind the text in Keep layout mode. */
      const backgroundImages: any[] = [];
      const rendered = await renderPage(page, RENDER_SCALE);
      const inkRatio = rendered?.imageData ? estimateInkRatio(rendered.imageData) : 0;

      let ocrLines: OcrLine[] = [];
      let ocrPlainText = '';
      let ocrApplied = false;

      if (rendered && needsOcr(items, pageWidth * pageHeight, inkRatio)) {
        ocrStatus = `Page ${pageNumber}/${totalPages}:`;
        callbacks.setMessage(`Running high-precision OCR on Page ${pageNumber}/${totalPages}...`);

        try {
          const imageUrl = rendered.canvas.toDataURL('image/jpeg', 0.9);
          const worker = await getOcrWorker();

          const recognition = worker.recognize(imageUrl, {}, { blocks: true, text: true });
          const timeout = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('OCR timed out for this page.')), OCR_TIMEOUT_MS);
          });

          const outcome: any = await Promise.race([recognition, timeout]);
          if (outcome?.data?.text?.trim()) {
            ocrPlainText = outcome.data.text;
            ocrLines = readOcrLines(outcome.data, RENDER_SCALE);
            ocrApplied = true;
          }
        } catch (error) {
          console.error('OCR failed, falling back to page image:', error);
        }
      }

      if (ocrApplied) {
        // Keep the scan itself so logos, stamps and signatures are not lost.
        if (mode === 'layout' && rendered) {
          const pageBytes = canvasToBytes(rendered.canvas, 0.85);
          if (pageBytes) backgroundImages.push(buildBackgroundImage(pageBytes, fullPage));
        }

        if (mode === 'layout' && ocrLines.length > 0) {
          for (const line of ocrLines) {
            const fontSize = Math.min(48, Math.max(6, line.height * 0.75));
            pageChildren.push(
              buildTextFrame(
                {
                  left: line.left,
                  top: line.top,
                  width: line.width * FRAME_WIDTH_SLACK + fontSize,
                  height: line.height * 1.4,
                },
                buildTextChild({
                  text: line.text,
                  size: Math.round(fontSize * 2),
                  font: 'Calibri',
                }),
              ),
            );
          }
        } else {
          for (const rawLine of ocrPlainText.split('\n')) {
            const line = rawLine.trim();
            if (!line) continue;

            pageChildren.push(
              new Paragraph({
                spacing: { before: 60, after: 60, line: 240 },
                children: [new TextRun({ text: line, font: 'Calibri', size: 22 })],
              }),
            );
          }
        }
      } else if (items.length === 0) {
        const bytes = rendered ? canvasToBytes(rendered.canvas, 0.95) : null;
        if (bytes) {
          if (mode === 'layout') backgroundImages.push(buildBackgroundImage(bytes, fullPage));
          else pageChildren.push(buildInlineImage(bytes, fullPage));
        }
      } else {
        const images = await extractPageImages(page);
        const links = await extractPageLinks(page);
        const lines = extractLines(items);

        applyLinks(lines, links);
        if (rendered) applyInkColors(lines, rendered);

        const medianSize = getMedianFontSize(lines);

        if (mode === 'layout') {
          for (const image of images) {
            backgroundImages.push(
              buildBackgroundImage(
                image.bytes,
                toPageRect(pageViewport, image.x, image.y, image.widthPt, image.heightPt),
              ),
            );
          }

          for (const line of lines) {
            for (const cell of line.cells) {
              const [left, baselineTop] = pageViewport.convertToViewportPoint(cell.xStart, line.y);
              const textWidth = Math.max(cell.xEnd - cell.xStart, cell.fontSize);

              pageChildren.push(
                buildTextFrame(
                  {
                    left,
                    top: Math.max(0, baselineTop - cell.fontSize * 1.15),
                    width: textWidth * FRAME_WIDTH_SLACK + cell.fontSize * 0.6,
                    height: cell.fontSize * 1.6,
                  },
                  buildTextChild({
                    text: cell.text,
                    size: Math.round(cell.fontSize * 2),
                    bold: cell.isBold,
                    italics: cell.isItalic,
                    font: mapPdfFontToWord(cell.fontName),
                    color: cell.color,
                    link: cell.link,
                  }),
                ),
              );
            }
          }
        } else {
          const blocks = buildLayoutBlocks(lines, pageWidth);

          // Images drop into the flow at the height they occupied in the PDF.
          const remainingImages = [...images].sort((a, b) => b.y - a.y);
          const placeImage = (image: (typeof images)[number]) => {
            const rect = toPageRect(pageViewport, image.x, image.y, image.widthPt, image.heightPt);
            pageChildren.push(buildInlineImage(image.bytes, rect));
          };
          const flushImagesAbove = (y: number) => {
            while (remainingImages.length > 0 && remainingImages[0].y + remainingImages[0].heightPt >= y) {
              placeImage(remainingImages.shift()!);
            }
          };

          for (const block of blocks) {
            flushImagesAbove(block.y);

            if (block.type === 'paragraph') {
              const sizeDelta = block.fontSize - medianSize;
              let heading: any = undefined;
              if (sizeDelta > 8) heading = HeadingLevel.HEADING_1;
              else if (sizeDelta > 3.5) heading = HeadingLevel.HEADING_2;

              const blockWidth = block.xEnd - block.xStart;
              const blockCenter = (block.xStart + block.xEnd) / 2;
              let alignment = 'left';
              if (
                blockWidth < pageWidth * 0.75 &&
                Math.abs(blockCenter - pageWidth / 2) < pageWidth * 0.06 &&
                block.xStart > pageWidth * 0.12
              ) {
                alignment = 'center';
              } else if (block.xStart > pageWidth * 0.55 && blockWidth < pageWidth * 0.45) {
                alignment = 'right';
              }

              const text = block.numberLabel ? `${block.numberLabel} ${block.text}` : block.text;

              pageChildren.push(
                new Paragraph({
                  heading,
                  alignment: alignment as any,
                  bullet: block.listMarker === 'bullet' ? { level: 0 } : undefined,
                  spacing: {
                    before: heading ? 240 : 120,
                    after: heading ? 120 : 120,
                    line: 240,
                  },
                  children: [
                    buildTextChild({
                      text,
                      size: Math.round(block.fontSize * 2),
                      bold: block.isBold || !!heading,
                      italics: block.isItalic,
                      font: mapPdfFontToWord(block.fontName),
                      color: block.color,
                      link: block.link,
                    }),
                  ],
                }),
              );
            } else {
              const rows = block.rows.map(
                rowCells =>
                  new TableRow({
                    children: rowCells.map((cell, columnIndex) => {
                      const widthPercent =
                        block.columnWidths[columnIndex] ||
                        Math.round(100 / Math.max(rowCells.length, 1));

                      return new TableCell({
                        children: [
                          new Paragraph({
                            spacing: { before: 100, after: 100 },
                            children: [
                              buildTextChild({
                                text: cell.text || '',
                                size: Math.round((cell.fontSize || 10) * 2),
                                bold: cell.isBold || cell.isHeader,
                                italics: cell.isItalic,
                                font: mapPdfFontToWord(cell.fontName),
                                color: cell.color,
                                link: cell.link,
                              }),
                            ],
                          }),
                        ],
                        width: { size: widthPercent, type: WidthType.PERCENTAGE },
                        shading: cell.isHeader ? { fill: 'F2F2F7' } : undefined,
                        borders: {
                          top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E0' },
                          bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E0' },
                          left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E0' },
                          right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E0' },
                        },
                      });
                    }),
                  }),
              );

              if (rows.length > 0) {
                pageChildren.push(
                  new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
                );
                pageChildren.push(new Paragraph({ spacing: { before: 120, after: 120 } }));
              }
            }
          }

          for (const image of remainingImages) placeImage(image);
        }
      }

      if (rendered) {
        rendered.canvas.width = 0;
        rendered.canvas.height = 0;
      }

      // Drawings made in the editor sit on top of everything else on the page.
      const overlay = renderAnnotationOverlay(
        modifications,
        pageNumber - 1,
        pageWidth,
        pageHeight,
        RENDER_SCALE,
      );
      if (overlay) {
        const overlayRect: PageRect = {
          left: overlay.left,
          top: overlay.top,
          width: overlay.widthPt,
          height: overlay.heightPt,
        };
        if (mode === 'layout') backgroundImages.push(buildBackgroundImage(overlay.bytes, overlayRect));
        else pageChildren.push(buildInlineImage(overlay.bytes, overlayRect));
      }

      // Framed blocks need one paragraph in the normal flow to anchor to, and it
      // doubles as the host for every picture on the page.
      if (mode === 'layout') {
        pageChildren.push(
          new Paragraph({ spacing: { before: 0, after: 0 }, children: backgroundImages }),
        );
      }

      sections.push({
        properties: {
          page: {
            size: {
              width: Math.round(pageWidth * POINTS_TO_TWIPS),
              height: Math.round(pageHeight * POINTS_TO_TWIPS),
            },
            margin: mode === 'layout'
              ? { top: 0, right: 0, bottom: 0, left: 0 }
              : { top: 1080, right: 1080, bottom: 1080, left: 1080 },
          },
        },
        children: pageChildren,
      });
    }

    callbacks.setPhase('structuring');
    callbacks.setProgress(90);
    callbacks.setMessage('Composing final layout preservation layers...');

    const doc = new Document({ sections });

    callbacks.setPhase('generating');
    callbacks.setProgress(95);
    callbacks.setMessage('Compiling Microsoft Word file binary...');

    const blob = await Packer.toBlob(doc);

    callbacks.setPhase('done');
    callbacks.setProgress(100);
    callbacks.setMessage('Conversion complete! Downloading your Word file...');

    saveAs(blob, `${originalName.replace(/\.pdf$/i, '')}.docx`);

    setTimeout(() => {
      callbacks.setIsConverting(false);
      callbacks.setPhase('idle');
    }, 1500);
  } catch (error) {
    console.error('PDF to Word conversion failed:', error);
    alert(`Conversion Failed: ${error instanceof Error ? error.message : 'An error occurred during layout preservation'}`);
    callbacks.setIsConverting(false);
    callbacks.setPhase('idle');
  } finally {
    try {
      await ocrWorker?.terminate();
    } catch {
      // Worker cleanup should never surface to the user.
    }
  }
}
