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
  content?: string; // For text
  dataUrl?: string; // For images
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  bold?: boolean;
  italic?: boolean;
  fontFamily?: 'Helvetica' | 'Times-Roman' | 'Courier' | 'Arial' | 'Georgia' | 'Verdana' | 'Trebuchet MS';
  shape?: 'square' | 'circle' | 'arrow';
  rotation?: number;
  points?: { x: number, y: number }[]; // For brush/highlighter
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
}

export interface PDFState {
  file: File | null;
  numPages: number;
  currentPage: number;
  modifications: PDFModification[];
  scale: number;
}
