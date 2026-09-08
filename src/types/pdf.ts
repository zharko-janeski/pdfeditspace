export interface PDFModification {
  id: string;
  pageIndex: number;
  type: 'text' | 'image' | 'whiteout' | 'brush' | 'shape' | 'highlighter';
  x: number;
  y: number;
  width?: number;
  height?: number;
  opacity?: number;
  isFlippedX?: boolean;
  isFlippedY?: boolean;
  content?: string;
  dataUrl?: string;
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  bold?: boolean;
  italic?: boolean;
  fontFamily?: 'Helvetica' | 'Times-Roman' | 'Courier';
  shape?: 'square' | 'circle' | 'arrow';
  rotation?: number;
  points?: { x: number, y: number }[];
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
  /** True when a brush stroke was made with the Erase tool (vs Draw brush). */
  isErase?: boolean;
}

export interface PDFState {
  file: File | null;
  numPages: number;
  currentPage: number;
  modifications: PDFModification[];
  scale: number;
}

export type Tool = 'select' | 'text' | 'image' | 'whiteout' | 'brush' | 'draw' | 'highlighter';

export type ConversionPhase = 'idle' | 'parsing' | 'structuring' | 'generating' | 'done';

/**
 * 'layout' pins every block where it sat in the PDF, so the Word file looks like
 * the original but blocks do not reflow. 'flow' produces ordinary paragraphs that
 * are easier to rewrite but look plainer.
 */
export type PdfToWordMode = 'layout' | 'flow';

