import fs from 'fs';
import path from 'path';

const root = path.resolve('src');
const appPath = path.join(root, 'App.tsx');
const lines = fs.readFileSync(appPath, 'utf8').split(/\r?\n/);

const slice = (start, end) => lines.slice(start - 1, end).join('\n');

const write = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content.trimStart() + '\n');
};

// --- types ---
write(path.join(root, 'types/pdf.ts'), `export interface PDFModification {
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
  fontFamily?: 'Helvetica' | 'Times-Roman' | 'Courier' | 'Arial' | 'Georgia' | 'Verdana' | 'Trebuchet MS';
  shape?: 'square' | 'circle' | 'arrow';
  rotation?: number;
  points?: { x: number, y: number }[];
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

export type Tool = 'select' | 'text' | 'image' | 'whiteout' | 'brush' | 'draw' | 'highlighter';

export type ConversionPhase = 'idle' | 'parsing' | 'structuring' | 'generating' | 'done';
`);

// --- lib modules ---
write(path.join(root, 'lib/pdfjsSetup.ts'), `import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export { pdfjsLib };
export type PDFDocumentProxy = pdfjsLib.PDFDocumentProxy;
export type PageViewport = pdfjsLib.PageViewport;
`);

write(path.join(root, 'lib/pdfColors.ts'), `import { rgb } from 'pdf-lib';

export function hexToRgb(hex: string) {
  if (!hex || typeof hex !== 'string') return rgb(0, 0, 0);
  if (hex === 'transparent') return rgb(0, 0, 0);

  const cleanHex = hex.startsWith('#') ? hex.slice(1) : hex;
  let fullHex = cleanHex;
  if (cleanHex.length === 3) {
    fullHex = cleanHex.split('').map(c => c + c).join('');
  }
  if (fullHex.length !== 6) return rgb(0, 0, 0);

  const r = parseInt(fullHex.slice(0, 2), 16) / 255;
  const g = parseInt(fullHex.slice(2, 4), 16) / 255;
  const b = parseInt(fullHex.slice(4, 6), 16) / 255;

  return rgb(isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b);
}
`);

write(path.join(root, 'lib/download.ts'), `import { saveAs } from 'file-saver';

export function safeSaveAs(blob: Blob, fileName: string) {
  try {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 200);
  } catch (e) {
    console.error('Safe download handler failed, utilizing file-saver fallback:', e);
    saveAs(blob, fileName);
  }
}
`);

// pdfToWord body: lines 161-1011 (inside try of runPdfToWordConversion)
const pdfToWordBody = slice(161, 1011)
  .replace(/^      /gm, '')
  .replace(/\bsetIsConvertingPdfToWord\b/g, 'callbacks.setIsConverting')
  .replace(/\bsetConversionPhase\b/g, 'callbacks.setPhase')
  .replace(/\bsetConversionProgress\b/g, 'callbacks.setProgress')
  .replace(/\bsetConversionMessage\b/g, 'callbacks.setMessage');

write(path.join(root, 'lib/pdfToWord.ts'), `import { saveAs } from 'file-saver';
import Tesseract from 'tesseract.js';
import type { PDFDocumentProxy } from './pdfjsSetup';
import type { ConversionPhase } from '../types/pdf';

export interface PdfToWordOptions {
  useAiEngine: boolean;
  preserveLogoAsImage: boolean;
  logoCaptureHeight: number;
  logoPageRange: 'first' | 'all';
  useOcr: boolean;
  ocrLanguage: string;
  ocrMode: 'auto' | 'force';
}

export interface PdfToWordCallbacks {
  setIsConverting: (value: boolean) => void;
  setPhase: (phase: ConversionPhase) => void;
  setProgress: (value: number) => void;
  setMessage: (message: string) => void;
}

export async function convertPdfToWord(
  docToConvert: PDFDocumentProxy,
  originalName: string,
  activeFile: File,
  options: PdfToWordOptions,
  callbacks: PdfToWordCallbacks,
): Promise<void> {
  callbacks.setIsConverting(true);
  callbacks.setPhase('parsing');
  callbacks.setProgress(5);
  callbacks.setMessage('Preparing document pages for structural layout analysis...');

  try {
${pdfToWordBody.split('\n').map(l => '    ' + l).join('\n')}
  } catch (error) {
    console.error('High fidelity PDF to Word Conversion Engine failure:', error);
    alert(\`Conversion Failed: \${error instanceof Error ? error.message : 'An error occurred during layout preservation'}\`);
    callbacks.setIsConverting(false);
    callbacks.setPhase('idle');
  }
}
`);

// wordToPdf: lines 1081-1249
const wordToPdfBody = slice(1081, 1249).replace(/^      /gm, '');

write(path.join(root, 'lib/wordToPdf.ts'), `import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export async function convertWordToPdf(wordFile: File): Promise<File> {
${wordToPdfBody.split('\n').map(l => '  ' + l).join('\n').replace('setFile(convertedFile);', '').replace('setFiles([convertedFile]);', '').replace('loadPdf(convertedFile);', '').replace("setActiveMainView('pdf');", 'return convertedFile;')}
}
`);

// Fix wordToPdf - the replacement might be messy. Let me read what was generated... Actually the script replaces at end - need to ensure return statement.

// pdfOperations - merge/split/rotate from 1568-1683
write(path.join(root, 'lib/pdfOperations.ts'), `import JSZip from 'jszip';
import { PDFDocument, degrees } from 'pdf-lib';
import { saveAs } from 'file-saver';
import type { PDFModification } from '../types/pdf';
import type { PageViewport } from './pdfjsSetup';

export async function mergePdfs(currentFile: File | null): Promise<void> {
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
    };
    input.click();
  } catch (error) {
    console.error('Merge failed:', error);
    alert('Failed to merge PDFs. Please check the console for details.');
  }
}

export async function splitPdf(file: File): Promise<void> {
  if (!file) {
    alert('Please upload a PDF first.');
    return;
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
      zip.file(\`page_\${i + 1}.pdf\`, newBytes);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    saveAs(zipBlob, \`\${file.name.replace('.pdf', '')}_split.zip\`);
  } catch (error) {
    console.error('Split failed:', error);
    alert('Failed to split PDF.');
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
`);

// pdfExport - lines 1704-1923 body
const exportBody = slice(1704, 1923).replace(/^      /gm, '');

write(path.join(root, 'lib/pdfExport.ts'), `import { PDFDocument, rgb, StandardFonts, degrees, LineCapStyle } from 'pdf-lib';
import { saveAs } from 'file-saver';
import type { PDFModification } from '../types/pdf';
import type { PageViewport } from './pdfjsSetup';
import { hexToRgb } from './pdfColors';

export async function exportEditedPdf(
  file: File,
  modifications: PDFModification[],
  pageViewports: Record<number, PageViewport>,
): Promise<void> {
${exportBody.split('\n').map(l => '  ' + l).join('\n')}
}
`);

// Components
write(path.join(root, 'components/ToolButton.tsx'), `import React from 'react';
import { cn } from '../lib/utils';

export function ToolButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
${slice(2928, 2945).split('\n').map(l => l.replace(/^  /, '')).join('\n')}
}
`);

write(path.join(root, 'components/ActionButton.tsx'), `import React from 'react';

export function ActionButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick?: () => void }) {
${slice(2949, 2954).split('\n').map(l => l.replace(/^  /, '')).join('\n')}
}
`);

write(path.join(root, 'components/ModificationItem.tsx'), `import React, { useState, useRef, useEffect } from 'react';
import { Trash2, RotateCw } from 'lucide-react';
import { cn } from '../lib/utils';
import type { PDFModification, Tool } from '../types/pdf';

export function ModificationItem({
${slice(3073, 3610).replace(/^function ModificationItem\(\{\n/, '').split('\n').slice(1).join('\n')}
`);

write(path.join(root, 'components/PdfPage.tsx'), `import React, { useRef, useEffect, useState } from 'react';
import { pdfjsLib, type PDFDocumentProxy } from '../lib/pdfjsSetup';
import type { PDFModification, Tool } from '../types/pdf';
import { ModificationItem } from './ModificationItem';

export function PdfPage({
${slice(2958, 3069).replace(/^function PdfPage\(\{\n/, '').split('\n').slice(1).join('\n')}
`);

// New App.tsx: lines 54-154 (state start), 1014-1518 (handlers minus extracted), 1926-2925 (jsx)
const appHeader = `/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload, Download, Type, Image as ImageIcon, Eraser, Plus, Minus,
  ChevronLeft, ChevronRight, Trash2, FileText, Layers, RotateCw,
  Scissors, Combine, X, Pencil, Bold, Italic, Undo2, Redo2,
  Type as TypeIcon, Brush, Circle, Square, ArrowRight, Highlighter,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { pdfjsLib } from './lib/pdfjsSetup';
import { convertPdfToWord } from './lib/pdfToWord';
import { convertWordToPdf } from './lib/wordToPdf';
import { exportEditedPdf } from './lib/pdfExport';
import { mergePdfs, splitPdf, rotatePdf } from './lib/pdfOperations';
import { ToolButton } from './components/ToolButton';
import { ActionButton } from './components/ActionButton';
import { PdfPage } from './components/PdfPage';
import type { PDFModification, Tool } from './types/pdf';

export default function App() {
`;

const appMiddle = slice(55, 154)
  .replace(/^export default function App\(\) \{\n/, '');

const handlersPart = slice(1014, 1518)
  + '\n\n  const handleMergePdfs = () => mergePdfs(file);\n'
  + '\n  const handleSplitPdf = () => { if (file) splitPdf(file); };\n'
  + '\n  const handleRotatePdf = async () => {\n    if (!file) return;\n    try {\n      const result = await rotatePdf(file, pageViewports, modifications);\n      setFile(result.file);\n      setModifications(result.modifications);\n      loadPdf(result.file);\n    } catch (error) {\n      console.error(\'Rotate failed:\', error);\n      alert(\'Failed to rotate PDF.\');\n    }\n  };\n'
  + '\n  const handlePdfToWord = async () => {\n    if (!pdfDoc) { setActiveMainView(\'pdf-to-word\'); return; }\n    await runPdfToWordConversion(pdfDoc, file?.name || \'converted.pdf\', file || undefined);\n  };\n'
  + '\n  const exportPdf = async () => {\n    if (!file) return;\n    setIsExporting(true);\n    try { await exportEditedPdf(file, modifications, pageViewports); }\n    catch (error) {\n      console.error(\'Export critical failure:\', error);\n      alert(`Download failed: ${error instanceof Error ? error.message : \'Unknown error\'}`);\n    } finally { setIsExporting(false); }\n  };\n';

// Remove old inline functions from handlersPart
let cleanedHandlers = handlersPart
  .replace(/const handleWordToPdf = async[\s\S]*?^\  \};\n/m, `const handleWordToPdf = async (wordFile: File) => {
    try {
      const convertedFile = await convertWordToPdf(wordFile);
      setFile(convertedFile);
      setFiles([convertedFile]);
      loadPdf(convertedFile);
      setActiveMainView('pdf');
    } catch (error) {
      console.error('Word to PDF conversion failed:', error);
      alert('Failed to convert Word to PDF. Please try a different file.');
    }
  };

`)
  .replace(/const runPdfToWordConversion = async[\s\S]*?^\  \};\n/m, `const runPdfToWordConversion = async (docToConvert: pdfjsLib.PDFDocumentProxy, originalName: string, passedFile?: File) => {
    const activeFile = passedFile || file;
    if (!activeFile) {
      alert('No PDF file found. Please upload a PDF first.');
      return;
    }
    await convertPdfToWord(docToConvert, originalName, activeFile, {
      useAiEngine,
      preserveLogoAsImage,
      logoCaptureHeight,
      logoPageRange,
      useOcr,
      ocrLanguage,
      ocrMode,
    }, {
      setIsConverting: setIsConvertingPdfToWord,
      setPhase: setConversionPhase,
      setProgress: setConversionProgress,
      setMessage: setConversionMessage,
    });
  };

`);

const appJsx = slice(1926, 2925);

const newApp = appHeader + appMiddle + cleanedHandlers + '\n' + appJsx + '}\n';

write(path.join(root, 'App.tsx'), newApp);

console.log('Split complete. New App.tsx lines:', newApp.split('\n').length);
