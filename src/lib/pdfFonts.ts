import { PDFDocument, StandardFonts, type PDFFont } from 'pdf-lib';

export interface FontSet {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
  /** True when a full Unicode TTF is embedded (Cyrillic, accents, punctuation survive). */
  unicode: boolean;
}

const FONT_FILES = {
  regular: '/fonts/NotoSans-Regular.ttf',
  bold: '/fonts/NotoSans-Bold.ttf',
  italic: '/fonts/NotoSans-Italic.ttf',
  boldItalic: '/fonts/NotoSans-BoldItalic.ttf',
} as const;

const fontBytesCache = new Map<string, ArrayBuffer>();

async function fetchFontBytes(url: string): Promise<ArrayBuffer> {
  const cached = fontBytesCache.get(url);
  if (cached) return cached;

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Font request failed (${response.status}) for ${url}`);

  const bytes = await response.arrayBuffer();
  // A missing file served as an HTML fallback page would be far too small to be a TTF.
  if (bytes.byteLength < 10_000) throw new Error(`Font file looks invalid: ${url}`);

  fontBytesCache.set(url, bytes);
  return bytes;
}

/**
 * Embed Noto Sans (Latin + Cyrillic + Greek) so text keeps its original characters.
 * Falls back to the built-in Helvetica family if the font files cannot be loaded.
 */
export async function loadFontSet(pdfDoc: PDFDocument): Promise<FontSet> {
  try {
    const fontkitMod: any = await import('@pdf-lib/fontkit');
    pdfDoc.registerFontkit(fontkitMod.default ?? fontkitMod);

    const [regular, bold, italic, boldItalic] = await Promise.all([
      fetchFontBytes(FONT_FILES.regular),
      fetchFontBytes(FONT_FILES.bold),
      fetchFontBytes(FONT_FILES.italic),
      fetchFontBytes(FONT_FILES.boldItalic),
    ]);

    return {
      regular: await pdfDoc.embedFont(regular, { subset: true }),
      bold: await pdfDoc.embedFont(bold, { subset: true }),
      italic: await pdfDoc.embedFont(italic, { subset: true }),
      boldItalic: await pdfDoc.embedFont(boldItalic, { subset: true }),
      unicode: true,
    };
  } catch (error) {
    console.warn('Unicode font embedding unavailable, falling back to Helvetica:', error);
    return {
      regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
      bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
      italic: await pdfDoc.embedFont(StandardFonts.HelveticaOblique),
      boldItalic: await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
      unicode: false,
    };
  }
}

export function pickFont(fonts: FontSet, bold: boolean, italic: boolean): PDFFont {
  if (bold && italic) return fonts.boldItalic;
  if (bold) return fonts.bold;
  if (italic) return fonts.italic;
  return fonts.regular;
}
