import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { PDFModification } from '../types/pdf';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Map legacy UI font names to the 3 PDF standard families. */
export function normalizePdfFontFamily(family?: string): NonNullable<PDFModification['fontFamily']> {
  if (family === 'Courier') return 'Courier';
  if (family === 'Times-Roman' || family === 'Georgia') return 'Times-Roman';
  return 'Helvetica';
}
