/** Free-plan limits for PDF → Word conversion */
export const PDF_TO_WORD_MAX_PAGES = 15;
export const PDF_TO_WORD_MAX_BYTES = 20 * 1024 * 1024; // 20 MB

export type PdfToWordLimitReason = 'page_limit' | 'file_size';

export interface PdfToWordLimitHit {
  reason: PdfToWordLimitReason;
  pages?: number;
  fileSizeBytes?: number;
  fileName?: string;
}

export function checkPdfToWordFileSize(file: File): PdfToWordLimitHit | null {
  if (file.size > PDF_TO_WORD_MAX_BYTES) {
    return {
      reason: 'file_size',
      fileSizeBytes: file.size,
      fileName: file.name,
    };
  }
  return null;
}

export function checkPdfToWordPageCount(
  pages: number,
  file?: File | null,
): PdfToWordLimitHit | null {
  if (pages > PDF_TO_WORD_MAX_PAGES) {
    return {
      reason: 'page_limit',
      pages,
      fileSizeBytes: file?.size,
      fileName: file?.name,
    };
  }
  return null;
}

export function formatFileSizeMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}
