import type { PDFModification } from '../types/pdf';

/**
 * Brush strokes, arrows, shapes and highlights are drawn as vector paths in the PDF.
 * Nothing in the text or image extraction can see them, so they are painted onto a
 * transparent layer that sits over the converted page.
 */
const VECTOR_TYPES: PDFModification['type'][] = ['brush', 'highlighter', 'shape', 'whiteout'];

/** Breathing room so round caps and arrow heads are never clipped. */
const BOUNDS_PADDING = 6;

export interface AnnotationOverlay {
  bytes: ArrayBuffer;
  /** Position of the layer on the page, in points, measured from the top-left. */
  left: number;
  top: number;
  widthPt: number;
  heightPt: number;
}

interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function vectorModsForPage(modifications: PDFModification[], pageIndex: number): PDFModification[] {
  return modifications.filter(
    mod => mod.pageIndex === pageIndex && VECTOR_TYPES.includes(mod.type),
  );
}

export function hasVectorAnnotations(modifications: PDFModification[], pageIndex: number): boolean {
  return vectorModsForPage(modifications, pageIndex).length > 0;
}

function arrowPoints(mod: PDFModification, width: number, height: number) {
  return {
    startX: mod.startX !== undefined ? mod.startX : (mod.isFlippedX ? mod.x + width : mod.x),
    startY: mod.startY !== undefined ? mod.startY : (mod.isFlippedY ? mod.y + height : mod.y),
    endX: mod.endX !== undefined ? mod.endX : (mod.isFlippedX ? mod.x : mod.x + width),
    endY: mod.endY !== undefined ? mod.endY : (mod.isFlippedY ? mod.y : mod.y + height),
  };
}

/** Smallest rectangle covering every drawing on the page. */
function annotationBounds(mods: PDFModification[]): Bounds | null {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  const include = (x: number, y: number, margin: number) => {
    left = Math.min(left, x - margin);
    top = Math.min(top, y - margin);
    right = Math.max(right, x + margin);
    bottom = Math.max(bottom, y + margin);
  };

  for (const mod of mods) {
    const width = mod.width || 100;
    const height = mod.height || 20;

    if ((mod.type === 'brush' || mod.type === 'highlighter') && mod.points?.length) {
      const stroke = (mod.width || (mod.type === 'highlighter' ? 15 : 10)) / 2 + 2;
      for (const point of mod.points) include(point.x, point.y, stroke);
      continue;
    }

    if (mod.shape === 'arrow') {
      const { startX, startY, endX, endY } = arrowPoints(mod, width, height);
      include(startX, startY, 14);
      include(endX, endY, 14);
      continue;
    }

    // Rotated boxes can reach beyond their own width and height.
    const margin = mod.rotation ? Math.max(width, height) * 0.5 + 3 : 3;
    include(mod.x, mod.y, margin);
    include(mod.x + width, mod.y + height, margin);
  }

  if (!Number.isFinite(left) || right <= left || bottom <= top) return null;
  return { left, top, right, bottom };
}

function drawArrow(
  context: CanvasRenderingContext2D,
  mod: PDFModification,
  width: number,
  height: number,
): void {
  const { startX, startY, endX, endY } = arrowPoints(mod, width, height);

  const angle = Math.atan2(endY - startY, endX - startX);
  const headLength = 12;
  const headAngle = Math.PI / 8;

  const wingAx = endX - headLength * Math.cos(angle - headAngle);
  const wingAy = endY - headLength * Math.sin(angle - headAngle);
  const wingBx = endX - headLength * Math.cos(angle + headAngle);
  const wingBy = endY - headLength * Math.sin(angle + headAngle);

  context.lineWidth = 2;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(startX, startY);
  context.lineTo((wingAx + wingBx) / 2, (wingAy + wingBy) / 2);
  context.stroke();

  context.beginPath();
  context.moveTo(endX, endY);
  context.lineTo(wingAx, wingAy);
  context.lineTo(wingBx, wingBy);
  context.closePath();
  context.fill();
}

function drawStroke(context: CanvasRenderingContext2D, mod: PDFModification): void {
  if (!mod.points || mod.points.length < 2) return;

  context.lineWidth = mod.width || (mod.type === 'highlighter' ? 15 : 10);
  context.lineCap = mod.type === 'highlighter' ? 'butt' : 'round';
  context.lineJoin = 'round';

  context.beginPath();
  context.moveTo(mod.points[0].x, mod.points[0].y);
  for (let i = 1; i < mod.points.length; i++) {
    context.lineTo(mod.points[i].x, mod.points[i].y);
  }
  context.stroke();
}

/**
 * Paint one page's vector annotations onto a transparent PNG, cropped to the area
 * actually drawn on so the layer stays small and does not add empty space.
 */
export function renderAnnotationOverlay(
  modifications: PDFModification[],
  pageIndex: number,
  pageWidthPt: number,
  pageHeightPt: number,
  scale: number,
): AnnotationOverlay | null {
  const mods = vectorModsForPage(modifications, pageIndex);
  if (mods.length === 0) return null;

  const bounds = annotationBounds(mods);
  if (!bounds) return null;

  const left = Math.max(0, bounds.left - BOUNDS_PADDING);
  const top = Math.max(0, bounds.top - BOUNDS_PADDING);
  const right = Math.min(pageWidthPt, bounds.right + BOUNDS_PADDING);
  const bottom = Math.min(pageHeightPt, bounds.bottom + BOUNDS_PADDING);

  const widthPt = right - left;
  const heightPt = bottom - top;
  if (widthPt <= 0 || heightPt <= 0) return null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(widthPt * scale));
    canvas.height = Math.max(1, Math.round(heightPt * scale));

    const context = canvas.getContext('2d');
    if (!context) return null;

    context.scale(scale, scale);
    context.translate(-left, -top);

    for (const mod of mods) {
      const width = mod.width || 100;
      const height = mod.height || 20;
      const color = mod.color || (mod.type === 'whiteout' ? '#FFFFFF' : '#000000');

      context.save();
      context.globalAlpha = mod.opacity !== undefined
        ? mod.opacity
        : (mod.type === 'highlighter' ? 0.35 : 1);
      context.strokeStyle = color;
      context.fillStyle = color;

      if (mod.rotation) {
        context.translate(mod.x + width / 2, mod.y + height / 2);
        context.rotate((mod.rotation * Math.PI) / 180);
        context.translate(-(mod.x + width / 2), -(mod.y + height / 2));
      }

      if (mod.type === 'brush' || mod.type === 'highlighter') {
        drawStroke(context, mod);
      } else if (mod.shape === 'arrow') {
        drawArrow(context, mod, width, height);
      } else if (mod.shape === 'circle') {
        context.beginPath();
        context.ellipse(
          mod.x + width / 2,
          mod.y + height / 2,
          Math.abs(width / 2),
          Math.abs(height / 2),
          0,
          0,
          Math.PI * 2,
        );
        if (mod.type === 'whiteout') context.fill();
        else {
          context.lineWidth = 2;
          context.stroke();
        }
      } else if (mod.type === 'whiteout') {
        context.fillRect(mod.x, mod.y, width, height);
      } else {
        context.lineWidth = 2;
        context.strokeRect(mod.x, mod.y, width, height);
      }

      context.restore();
    }

    const dataUrl = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;

    const base64 = dataUrl.split(',')[1];
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    return { bytes: bytes.buffer, left, top, widthPt, heightPt };
  } catch (error) {
    console.warn('Could not build the annotation layer for this page:', error);
    return null;
  }
}
