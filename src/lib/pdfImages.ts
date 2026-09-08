import { pdfjsLib } from './pdfjsSetup';

export interface ExtractedImage {
  /** PNG or JPEG bytes ready for embedding in a .docx */
  bytes: ArrayBuffer;
  /** Left edge in PDF points. */
  x: number;
  /** Bottom edge in PDF points (PDF user space, origin bottom-left). */
  y: number;
  widthPt: number;
  heightPt: number;
}

type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** Ignore decorative slivers such as rules and separators. */
const MIN_IMAGE_SIZE_PT = 8;
const MAX_IMAGES_PER_PAGE = 24;
/** Above this pixel count an image is stored as JPEG to keep the .docx small. */
const JPEG_PIXEL_THRESHOLD = 200_000;

function multiply(m: Matrix, base: Matrix): Matrix {
  return [
    m[0] * base[0] + m[1] * base[2],
    m[0] * base[1] + m[1] * base[3],
    m[2] * base[0] + m[3] * base[2],
    m[2] * base[1] + m[3] * base[3],
    m[4] * base[0] + m[5] * base[2] + base[4],
    m[4] * base[1] + m[5] * base[3] + base[5],
  ];
}

function readObject(page: any, id: string): any {
  for (const store of [page.objs, page.commonObjs]) {
    try {
      if (store?.has?.(id)) return store.get(id);
    } catch {
      // Object not resolved yet; treated as unavailable.
    }
  }
  return null;
}

function imageToCanvas(image: any): HTMLCanvasElement | null {
  const width = image?.width;
  const height = image?.height;
  if (!width || !height) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;

  if (image.bitmap) {
    context.drawImage(image.bitmap, 0, 0);
    return canvas;
  }

  const source = image.data;
  if (!source) return null;

  const target = context.createImageData(width, height);
  const pixels = target.data;

  if (source.length === width * height * 4) {
    pixels.set(source);
  } else if (source.length === width * height * 3) {
    for (let i = 0, j = 0; i < source.length; i += 3, j += 4) {
      pixels[j] = source[i];
      pixels[j + 1] = source[i + 1];
      pixels[j + 2] = source[i + 2];
      pixels[j + 3] = 255;
    }
  } else if (source.length >= Math.ceil(width / 8) * height) {
    const rowBytes = Math.ceil(width / 8);
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const bit = (source[row * rowBytes + (column >> 3)] >> (7 - (column & 7))) & 1;
        const value = bit ? 0 : 255;
        const offset = (row * width + column) * 4;
        pixels[offset] = value;
        pixels[offset + 1] = value;
        pixels[offset + 2] = value;
        pixels[offset + 3] = 255;
      }
    }
  } else {
    return null;
  }

  context.putImageData(target, 0, 0);
  return canvas;
}

function canvasToBytes(canvas: HTMLCanvasElement): ArrayBuffer | null {
  try {
    const useJpeg = canvas.width * canvas.height > JPEG_PIXEL_THRESHOLD;
    const dataUrl = useJpeg
      ? canvas.toDataURL('image/jpeg', 0.9)
      : canvas.toDataURL('image/png');

    const base64 = dataUrl.split(',')[1];
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  } catch {
    return null;
  }
}

/**
 * Pull the images a PDF page actually contains, with their real position and size.
 * Call this after the page has been rendered so pdf.js has resolved its objects.
 */
export async function extractPageImages(page: any): Promise<ExtractedImage[]> {
  const results: ExtractedImage[] = [];

  try {
    const ops = pdfjsLib.OPS;
    const operatorList = await page.getOperatorList();

    let ctm: Matrix = [...IDENTITY] as Matrix;
    const stack: Matrix[] = [];

    for (let i = 0; i < operatorList.fnArray.length; i++) {
      const fn = operatorList.fnArray[i];
      const args = operatorList.argsArray[i];

      if (fn === ops.save) {
        stack.push([...ctm] as Matrix);
        continue;
      }
      if (fn === ops.restore) {
        ctm = stack.pop() ?? ([...IDENTITY] as Matrix);
        continue;
      }
      if (fn === ops.transform) {
        ctm = multiply(args as Matrix, ctm);
        continue;
      }

      const isImage = fn === ops.paintImageXObject || fn === ops.paintInlineImageXObject;
      if (!isImage) continue;
      if (results.length >= MAX_IMAGES_PER_PAGE) break;

      // The current matrix maps the unit square onto the placed image.
      const widthPt = Math.hypot(ctm[0], ctm[1]);
      const heightPt = Math.hypot(ctm[2], ctm[3]);
      if (widthPt < MIN_IMAGE_SIZE_PT || heightPt < MIN_IMAGE_SIZE_PT) continue;

      const image = fn === ops.paintInlineImageXObject ? args[0] : readObject(page, args[0]);
      if (!image) continue;

      const canvas = imageToCanvas(image);
      if (!canvas) continue;

      const bytes = canvasToBytes(canvas);
      canvas.width = 0;
      canvas.height = 0;
      if (!bytes) continue;

      results.push({
        bytes,
        x: ctm[4],
        y: Math.min(ctm[5], ctm[5] + ctm[3]),
        widthPt,
        heightPt,
      });
    }
  } catch (error) {
    console.warn('Could not extract embedded images from this page:', error);
  }

  return results;
}
