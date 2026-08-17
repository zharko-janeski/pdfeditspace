import JSZip from 'jszip';
import { PDFDocument, degrees } from 'pdf-lib';
import { saveAs } from 'file-saver';
import type { PDFModification } from '../types/pdf';
import type { PageViewport } from './pdfjsSetup';

export async function mergePdfs(currentFile: File | null, onComplete?: () => void): Promise<void> {
  console.log('Merge PDFs started');
  try {
    const mergedPdf = await PDFDocument.create();

    if (currentFile) {
      const bytes = await currentFile.arrayBuffer();
      const pdf = await PDFDocument.load(bytes);
      const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'application/pdf';
    input.onchange = async (e) => {
      const selectedFiles = Array.from((e.target as HTMLInputElement).files || []);
      if (selectedFiles.length === 0 && !currentFile) return;

      for (const f of selectedFiles) {
        const bytes = await f.arrayBuffer();
        const pdf = await PDFDocument.load(bytes);
        const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
        copiedPages.forEach((page) => mergedPdf.addPage(page));
      }
      const mergedBytes = await mergedPdf.save();
      saveAs(new Blob([mergedBytes]), 'merged.pdf');
      onComplete?.();
    };
    input.click();
  } catch (error) {
    console.error('Merge failed:', error);
    alert('Failed to merge PDFs. Please check the console for details.');
  }
}

export async function splitPdf(file: File): Promise<boolean> {
  if (!file) {
    alert('Please upload a PDF first.');
    return false;
  }
  try {
    const bytes = await file.arrayBuffer();
    const pdf = await PDFDocument.load(bytes);
    const pageCount = pdf.getPageCount();
    const zip = new JSZip();

    for (let i = 0; i < pageCount; i++) {
      const newPdf = await PDFDocument.create();
      const [page] = await newPdf.copyPages(pdf, [i]);
      newPdf.addPage(page);
      const newBytes = await newPdf.save();
      zip.file(`page_${i + 1}.pdf`, newBytes);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    saveAs(zipBlob, `${file.name.replace('.pdf', '')}_split.zip`);
    return true;
  } catch (error) {
    console.error('Split failed:', error);
    alert('Failed to split PDF.');
    return false;
  }
}

export async function rotatePdf(
  file: File,
  pageViewports: Record<number, PageViewport>,
  modifications: PDFModification[],
): Promise<{ file: File; modifications: PDFModification[] }> {
  const bytes = await file.arrayBuffer();
  const pdf = await PDFDocument.load(bytes);
  const pages = pdf.getPages();

  pages.forEach(page => {
    const rotation = page.getRotation().angle;
    page.setRotation(degrees((rotation + 90) % 360));
  });

  const rotatedMods = modifications.map(mod => {
    const viewport = pageViewports[mod.pageIndex];
    if (!viewport) return mod;

    const modWidth = mod.width || (mod.type === 'text' ? 150 : 100);
    const modHeight = mod.height || (mod.type === 'text' ? 30 : 20);

    return {
      ...mod,
      x: viewport.height - mod.y - modHeight,
      y: mod.x,
      width: modHeight,
      height: modWidth,
    };
  });

  const rotatedBytes = await pdf.save();
  const rotatedFile = new File([rotatedBytes], file.name, { type: 'application/pdf' });
  return { file: rotatedFile, modifications: rotatedMods };
}
