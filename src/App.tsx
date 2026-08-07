/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf';
// @ts-ignore
import pdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.js?url';
import JSZip from 'jszip';
import { PDFDocument, rgb, StandardFonts, PDFName, degrees, LineCapStyle } from 'pdf-lib';
import { saveAs } from 'file-saver';
import Tesseract from 'tesseract.js';
import { 
  Upload, 
  Download, 
  Type, 
  Image as ImageIcon, 
  Eraser, 
  Plus, 
  Minus, 
  ChevronLeft, 
  ChevronRight,
  Trash2,
  FileText,
  Layers,
  RotateCw,
  Scissors,
  Combine,
  X,
  Pencil,
  Bold,
  Italic,
  Undo2,
  Redo2,
  Type as TypeIcon,
  Brush,
  Circle,
  Square,
  ArrowRight,
  Highlighter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { PDFModification } from './types/pdf';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

type Tool = 'select' | 'text' | 'image' | 'whiteout' | 'brush' | 'draw' | 'highlighter';

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.5);
  const [tool, setTool] = useState<Tool>('select');
  const [selectedColor, setSelectedColor] = useState('#000000');
  const [selectedBrushColor, setSelectedBrushColor] = useState('#000000');
  const [selectedHighlighterColor, setSelectedHighlighterColor] = useState('#FFFF00');
  const [modifications, setModifications] = useState<PDFModification[]>([]);
  const [history, setHistory] = useState<PDFModification[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Helper to update modifications with history
  const updateModifications = useCallback((newMods: PDFModification[]) => {
    setModifications(newMods);
    setHistory(prev => {
      const next = prev.slice(0, historyIndex + 1);
      next.push(newMods);
      return next.slice(-50); // Keep last 50 steps
    });
    setHistoryIndex(prev => {
      const newLen = Math.min(historyIndex + 2, 50);
      return newLen - 1;
    });
  }, [historyIndex]);

  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const prevIndex = historyIndex - 1;
      setHistoryIndex(prevIndex);
      setModifications(history[prevIndex]);
    } else if (historyIndex === 0) {
      setHistoryIndex(-1);
      setModifications([]);
    }
  }, [historyIndex, history]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const nextIndex = historyIndex + 1;
      setHistoryIndex(nextIndex);
      setModifications(history[nextIndex]);
    }
  }, [historyIndex, history]);

  const [isExporting, setIsExporting] = useState(false);
  const [selectedModId, setSelectedModId] = useState<string | null>(null);
  const [pageViewports, setPageViewports] = useState<Record<number, pdfjsLib.PageViewport>>({});
  const [activeMainView, setActiveMainView] = useState<'pdf' | 'word-to-pdf' | 'pdf-to-word'>('pdf');
  const [useAiEngine, setUseAiEngine] = useState<boolean>(true);
  const [preserveLogoAsImage, setPreserveLogoAsImage] = useState<boolean>(true);
  const [logoCaptureHeight, setLogoCaptureHeight] = useState<number>(140);
  const [logoPageRange, setLogoPageRange] = useState<'first' | 'all'>('first');
  const [useOcr, setUseOcr] = useState<boolean>(true);
  const [ocrLanguage, setOcrLanguage] = useState<string>('eng');
  const [ocrMode, setOcrMode] = useState<'auto' | 'force'>('auto');
  const [isDrawing, setIsDrawing] = useState(false);
  const [whiteoutShape, setWhiteoutShape] = useState<'square' | 'circle'>('square');
  const [drawShape, setDrawShape] = useState<'square' | 'circle' | 'brush' | 'arrow'>('brush');
  const [highlighterOpacity, setHighlighterOpacity] = useState(0.3);
  const [brushSize, setBrushSize] = useState(10);
  const [drawStart, setDrawStart] = useState({ x: 0, y: 0 });
  const [drawingModId, setDrawingModId] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);

  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isOverPage, setIsOverPage] = useState(false);

  // Conversion process states
  const [isConvertingPdfToWord, setIsConvertingPdfToWord] = useState(false);
  const [conversionPhase, setConversionPhase] = useState<'idle' | 'parsing' | 'structuring' | 'generating' | 'done'>('idle');
  const [conversionProgress, setConversionProgress] = useState(0);
  const [conversionMessage, setConversionMessage] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const runPdfToWordConversion = async (docToConvert: pdfjsLib.PDFDocumentProxy, originalName: string, passedFile?: File) => {
    setIsConvertingPdfToWord(true);
    setConversionPhase('parsing');
    setConversionProgress(5);
    setConversionMessage('Preparing document pages for structural layout analysis...');

    try {
      const activeFile = passedFile || file;
      if (!activeFile) {
        throw new Error("No PDF file object found. Please upload a PDF file first.");
      }

      setConversionProgress(10);
      setConversionMessage('Initializing high-fidelity layout preservation engine...');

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
        ImageRun 
      } = await import('docx');

      // Convert PDF file to base64 for Gemini API processing
      const fileToBase64 = (fileObj: File): Promise<string> => {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.readAsDataURL(fileObj);
          reader.onload = () => {
            const base64 = (reader.result as string).split(',')[1];
            resolve(base64);
          };
          reader.onerror = error => reject(error);
        });
      };

      // Helper to crop and render the top region of a page (e.g., logo section) as an image
      const getPageTopRegionImageRef = async (page: any, limitHeight: number): Promise<ArrayBuffer | null> => {
        try {
          const scaleMultiplier = 2.0; // Sharp image resolution
          const viewport2x = page.getViewport({ scale: scaleMultiplier });
          
          const canvas = document.createElement('canvas');
          canvas.width = viewport2x.width;
          canvas.height = viewport2x.height;
          const context = canvas.getContext('2d');
          if (!context) return null;
          
          context.fillStyle = '#FFFFFF';
          context.fillRect(0, 0, canvas.width, canvas.height);
          
          await page.render({ canvasContext: context, viewport: viewport2x }).promise;
          
          const croppedCanvas = document.createElement('canvas');
          croppedCanvas.width = viewport2x.width;
          const cropHeight = Math.min(viewport2x.height, Math.round(limitHeight * scaleMultiplier));
          croppedCanvas.height = cropHeight;
          
          const croppedContext = croppedCanvas.getContext('2d');
          if (!croppedContext) return null;
          
          croppedContext.drawImage(
            canvas, 
            0, 0, canvas.width, cropHeight,
            0, 0, croppedCanvas.width, cropHeight
          );
          
          const imgUrl = croppedCanvas.toDataURL('image/jpeg', 0.90);
          const base64Str = imgUrl.split(',')[1];
          const binaryString = window.atob(base64Str);
          const len = binaryString.length;
          const bytes = new Uint8Array(len);
          for (let j = 0; j < len; j++) {
            bytes[j] = binaryString.charCodeAt(j);
          }
          return bytes.buffer;
        } catch (e) {
          console.error("Failed to crop layout header:", e);
          return null;
        }
      };

      let layoutData: any = null;
      let hasAiResults = false;

      if (useAiEngine) {
        try {
          setConversionProgress(15);
          setConversionMessage('Converting document to binary analysis stream...');
          const base64Pdf = await fileToBase64(activeFile);

          setConversionProgress(20);
          setConversionMessage('Reconstructing exact positions, columns & style hierarchies with Gemini AI...');

          const response = await fetch('/api/pdf-to-word', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              pdfBase64: base64Pdf,
              originalName: originalName,
            }),
          });

          if (response.ok) {
            layoutData = await response.json();
            if (layoutData && layoutData.pages && layoutData.pages.length > 0) {
              hasAiResults = true;
            }
          } else {
            console.warn(`Server PDF-to-Word API yielded non-ok response matching: ${response.status}`);
            setConversionMessage('Gemini load spike detected! Gracefully transferring to position-perfect offline converter...');
            await new Promise(r => setTimeout(r, 1200));
          }
        } catch (aiErr) {
          console.warn('AI analysis unavailable or timed out. Gracefully switching to instant local parser:', aiErr);
          setConversionMessage('API connection timed out. Gracefully transferring to position-perfect offline converter...');
          await new Promise(r => setTimeout(r, 1200));
        }
      } else {
        setConversionMessage('Instant offline parser selected - bypassing AI server queue...');
        await new Promise(r => setTimeout(r, 600));
      }

      if (hasAiResults && layoutData) {
        setConversionProgress(70);
        setConversionMessage('Constructing layout grids, side-by-side structures, tables and fonts...');

        for (let i = 1; i <= totalPages; i++) {
          const page = await docToConvert.getPage(i);
          const pageViewport = page.getViewport({ scale: 1.0 });

          // Find parsed blocks for this page
          const aiPage = layoutData.pages.find((p: any) => p.pageNumber === i) || layoutData.pages[i - 1];
          const pageChildren: any[] = [];

          // Prepend logo header as image if configured
          if (preserveLogoAsImage && (logoPageRange === 'all' || i === 1)) {
            const logoBytes = await getPageTopRegionImageRef(page, logoCaptureHeight);
            if (logoBytes) {
              pageChildren.push(
                new Paragraph({
                  alignment: 'center',
                  spacing: { before: 0, after: 120 },
                  children: [
                    new ImageRun({
                      data: logoBytes,
                      transformation: {
                        width: pageViewport.width,
                        height: logoCaptureHeight,
                      },
                    } as any),
                  ],
                })
              );
            }
          }

          if (aiPage && aiPage.blocks && aiPage.blocks.length > 0) {
            for (const block of aiPage.blocks) {
              if (block.type === 'pageBreak') continue;

              if (block.type === 'heading') {
                let headingLevel: any = HeadingLevel.HEADING_1;
                if (block.level === 2) headingLevel = HeadingLevel.HEADING_2;
                if (block.level === 3) headingLevel = HeadingLevel.HEADING_3;

                const hexColor = (block.color && block.color.startsWith('#')) ? block.color.replace('#', '') : '111111';

                pageChildren.push(
                  new Paragraph({
                    heading: headingLevel,
                    alignment: (block.alignment || 'left').toLowerCase() as any,
                    spacing: { before: 240, after: 120, line: 240 },
                    children: [
                      new TextRun({
                        text: block.text || '',
                        bold: true,
                        italics: block.isItalic || false,
                        size: block.fontSize ? Math.round(block.fontSize * 2) : 28,
                        font: 'Helvetica',
                        color: hexColor,
                      }),
                    ],
                  })
                );
              } else if (block.type === 'paragraph') {
                const hexColor = (block.color && block.color.startsWith('#')) ? block.color.replace('#', '') : '2D3748';

                pageChildren.push(
                  new Paragraph({
                    alignment: (block.alignment || 'left').toLowerCase() as any,
                    spacing: { before: 120, after: 120, line: 240 },
                    bullet: block.listType === 'bullet' ? { level: 0 } : undefined,
                    children: [
                      new TextRun({
                        text: block.text || '',
                        bold: block.isBold || false,
                        italics: block.isItalic || false,
                        size: block.fontSize ? Math.round(block.fontSize * 2) : 22,
                        font: 'Helvetica',
                        color: hexColor,
                      }),
                    ],
                  })
                );
              } else if (block.type === 'table') {
                const hasBorder = block.hasBorder !== false;
                const borderConfig = hasBorder ? {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E0' },
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E0' },
                  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E0' },
                  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E0' },
                } : {
                  top: { style: BorderStyle.NONE },
                  bottom: { style: BorderStyle.NONE },
                  left: { style: BorderStyle.NONE },
                  right: { style: BorderStyle.NONE },
                };

                const docxRows = (block.rows || []).map((rowCells: any[], rIdx: number) => {
                  return new TableRow({
                    children: rowCells.map((cell: any, cIdx: number) => {
                      const cellSafe = cell || {};
                      const widthPct = (block.columnWidths && block.columnWidths[cIdx]) || Math.round(100 / Math.max(rowCells.length, 1));
                      const shadingFillHex = (cellSafe.shadingFill && cellSafe.shadingFill.startsWith('#')) ? cellSafe.shadingFill.replace('#', '') : undefined;

                      return new TableCell({
                        children: [
                          new Paragraph({
                            alignment: (cellSafe.align || 'left').toLowerCase() as any,
                            spacing: { before: 100, after: 100 },
                            children: [
                              new TextRun({
                                text: cellSafe.text || '',
                                bold: cellSafe.isBold || cellSafe.isHeader || false,
                                italics: cellSafe.isItalic || false,
                                size: cellSafe.fontSize ? Math.round(cellSafe.fontSize * 2) : 20,
                                font: 'Helvetica',
                                color: cellSafe.isHeader ? '1A202C' : '2D3748',
                              }),
                            ],
                          }),
                        ],
                        width: {
                          size: widthPct,
                          type: WidthType.PERCENTAGE,
                        },
                        shading: shadingFillHex ? { fill: shadingFillHex } : undefined,
                        borders: borderConfig,
                      });
                    }),
                  });
                });

                if (docxRows.length > 0) {
                  pageChildren.push(
                    new Table({
                      width: {
                        size: 100,
                        type: WidthType.PERCENTAGE,
                      },
                      rows: docxRows,
                    })
                  );
                  pageChildren.push(new Paragraph({ spacing: { before: 120, after: 120 } }));
                }
              }
            }
          }

          // If fallback fails and page has absolutely no children, add filler paragraph
          if (pageChildren.length === 0) {
            pageChildren.push(new Paragraph({ children: [new TextRun({ text: '', size: 20 })] }));
          }

          sections.push({
            properties: {
              page: {
                size: {
                  width: Math.round(pageViewport.width * 20),
                  height: Math.round(pageViewport.height * 20),
                },
                margin: {
                  top: 1080,
                  right: 1080,
                  bottom: 1080,
                  left: 1080,
                },
              },
            },
            children: pageChildren,
          });
        }
      } else {
        // Fallback to our fully-verified edge-case client-side line segmenter
        setConversionMessage('Preserving tables, headings & editable text with local segmentation-band engines...');

        for (let i = 1; i <= totalPages; i++) {
          const percentage = Math.round(20 + (i / totalPages) * 65);
          setConversionProgress(percentage);

          const page = await docToConvert.getPage(i);
          const pageViewport = page.getViewport({ scale: 1.0 });

          const textContent = await page.getTextContent();
          const items = textContent.items as any[];

          const pageChildren: any[] = [];

          const shouldRunOcr = useOcr && (ocrMode === 'force' || items.length === 0);
          let ocrText = '';
          let isOcrApplied = false;

          if (shouldRunOcr) {
            setConversionMessage(`Running high-precision OCR on Page ${i}/${totalPages}...`);
            try {
              const viewport2x = page.getViewport({ scale: 2.0 });
              const canvas = document.createElement('canvas');
              canvas.width = viewport2x.width;
              canvas.height = viewport2x.height;
              const context = canvas.getContext('2d');
              if (context) {
                context.fillStyle = '#FFFFFF';
                context.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvasContext: context, viewport: viewport2x }).promise;

                const imgUrl = canvas.toDataURL('image/jpeg', 0.90);
                
                // We race Tesseract.recognize with an 8-second timeout to prevent getting stuck
                const ocrPromise = Tesseract.recognize(
                  imgUrl,
                  ocrLanguage,
                  { 
                    logger: m => {
                      if (m && m.status === 'recognizing text') {
                        const percent = Math.round(m.progress * 100);
                        setConversionMessage(`Page ${i}/${totalPages}: OCR scanning... ${percent}%`);
                      }
                    } 
                  }
                );

                const timeoutPromise = new Promise<never>((_, reject) => {
                  setTimeout(() => {
                    reject(new Error("OCR request timed out (possible CSP or browser-sandbox network restriction)."));
                  }, 8000);
                });

                const ocrResult = await Promise.race([ocrPromise, timeoutPromise]);
                
                if (ocrResult && ocrResult.data && ocrResult.data.text) {
                  ocrText = ocrResult.data.text;
                  isOcrApplied = true;
                }
              }
            } catch (ocrErr) {
              console.error("OCR recognition failed, fallback to images:", ocrErr);
            }
          }

          if (isOcrApplied && ocrText.trim() !== '') {
            // Document logo header configuration if set (even during OCR)
            if (preserveLogoAsImage && (logoPageRange === 'all' || i === 1)) {
              const logoBytes = await getPageTopRegionImageRef(page, logoCaptureHeight);
              if (logoBytes) {
                pageChildren.push(
                  new Paragraph({
                    alignment: 'center',
                    spacing: { before: 0, after: 120 },
                    children: [
                      new ImageRun({
                        data: logoBytes,
                        transformation: {
                          width: pageViewport.width,
                          height: logoCaptureHeight,
                        },
                      } as any),
                    ],
                  })
                );
              }
            }

            const lines = ocrText.split('\n');
            for (const line of lines) {
              const cleanLine = line.trim();
              if (cleanLine === '') continue;

              pageChildren.push(
                new Paragraph({
                  spacing: { before: 60, after: 60, line: 240 },
                  children: [
                    new TextRun({
                      text: cleanLine,
                      font: 'Arial',
                      size: 22, // 11 pt
                    }),
                  ],
                })
              );
            }
          } else if (items.length === 0) {
            const viewport2x = page.getViewport({ scale: 2.0 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport2x.width;
            canvas.height = viewport2x.height;
            const context = canvas.getContext('2d');
            if (context) {
              context.fillStyle = '#FFFFFF';
              context.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: context, viewport: viewport2x }).promise;

              const imgUrl = canvas.toDataURL('image/jpeg', 0.95);
              
              // Safe offline base64 decoding instead of fetch(dataurl) which is blocked or restricted in iframe sandboxes
              const base64Str = imgUrl.split(',')[1];
              const binaryString = window.atob(base64Str);
              const len = binaryString.length;
              const bytes = new Uint8Array(len);
              for (let j = 0; j < len; j++) {
                bytes[j] = binaryString.charCodeAt(j);
              }
              const arrayBuffer = bytes.buffer;

              pageChildren.push(
                new Paragraph({
                  spacing: { before: 0, after: 0, line: 0 },
                  children: [
                    new ImageRun({
                      data: arrayBuffer,
                      transformation: {
                        width: pageViewport.width,
                        height: pageViewport.height,
                      },
                    } as any),
                  ],
                })
              );
            }
          } else {
            // First, if configured, extract and prepend the visual logo/header as an image
            if (preserveLogoAsImage && (logoPageRange === 'all' || i === 1)) {
              const logoBytes = await getPageTopRegionImageRef(page, logoCaptureHeight);
              if (logoBytes) {
                pageChildren.push(
                  new Paragraph({
                    alignment: 'center',
                    spacing: { before: 0, after: 120 },
                    children: [
                      new ImageRun({
                        data: logoBytes,
                        transformation: {
                          width: pageViewport.width,
                          height: logoCaptureHeight,
                        },
                      } as any),
                    ],
                  })
                );
              }
            }

            // It's a text-based page! Let's group items into line-by-line bands.
            const tempLines: any[][] = [];
            const textItems = items.filter((item: any) => item && Array.isArray(item.transform) && item.transform.length >= 6);
            const sortedItems = [...textItems].sort((a, b) => b.transform[5] - a.transform[5]);

            for (const item of sortedItems) {
              if (!item.str || item.str.trim() === '') continue;

              const itemY = item.transform[5];

              // Filter out text characters that fall inside the captured top logo region 
              // to prevent duplicate texts in the generated Word document
              if (preserveLogoAsImage && (logoPageRange === 'all' || i === 1)) {
                if (itemY > pageViewport.height - logoCaptureHeight) {
                  continue;
                }
              }

              let placed = false;

              for (const line of tempLines) {
                const lineY = line[0].transform[5];
                const sizeRef = Math.max(Math.abs(item.transform[3]), Math.abs(line[0].transform[3])) || 10;
                const threshold = Math.max(8, sizeRef * 0.85);

                if (Math.abs(lineY - itemY) < threshold) {
                  line.push(item);
                  placed = true;
                  break;
                }
              }

              if (!placed) {
                tempLines.push([item]);
              }
            }

            // Sort lines vertically (top to bottom)
            tempLines.sort((a, b) => {
              const avgYa = a.reduce((sum, item) => sum + item.transform[5], 0) / a.length;
              const avgYb = b.reduce((sum, item) => sum + item.transform[5], 0) / b.length;
              return avgYb - avgYa;
            });

            // Sort items horizontally within each line (left to right)
            for (const line of tempLines) {
              line.sort((a, b) => a.transform[4] - b.transform[4]);
            }

            // Merge adjacent horizontal characters/words into meaningful cells
            const parsedLines: any[] = [];

            for (const line of tempLines) {
              const cells: any[] = [];
              let currentCell: any = null;

              for (const item of line) {
                const curX = item.transform[4];
                const curWidth = item.width || 0;
                const curFontSize = Math.abs(item.transform[3]) || 11;
                const fontName = (item.fontName || "").toLowerCase();
                const isBold = fontName.includes('bold') || fontName.includes('black') || fontName.includes('heavy') || fontName.includes('semibold') || fontName.includes('sb') || fontName.includes('g_d0_f') || fontName.includes('g_d1_f');
                const isItalic = fontName.includes('italic') || fontName.includes('oblique');

                if (!currentCell) {
                  currentCell = {
                    text: item.str,
                    xStart: curX,
                    xEnd: curX + curWidth,
                    fontSize: curFontSize,
                    isBold,
                    isItalic
                  };
                } else {
                  const gap = curX - currentCell.xEnd;
                  const fontRef = Math.max(curFontSize, currentCell.fontSize);
                  const gapThreshold = fontRef * 1.5;

                  if (gap > gapThreshold) {
                    cells.push(currentCell);
                    currentCell = {
                      text: item.str,
                      xStart: curX,
                      xEnd: curX + curWidth,
                      fontSize: curFontSize,
                      isBold,
                      isItalic
                    };
                  } else {
                    if (gap > 1.5) {
                      currentCell.text += " ";
                    }
                    currentCell.text += item.str;
                    currentCell.xEnd = curX + curWidth;
                    if (isBold) currentCell.isBold = true;
                    if (isItalic) currentCell.isItalic = true;
                    if (curFontSize > currentCell.fontSize) currentCell.fontSize = curFontSize;
                  }
                }
              }

              if (currentCell) {
                cells.push(currentCell);
              }

              if (cells.length > 0) {
                const cleanedCells = cells.map(c => ({
                  ...c,
                  text: c.text.replace(/\s+/g, ' ').trim()
                })).filter(c => c.text !== "");

                if (cleanedCells.length > 0) {
                  parsedLines.push({
                    y: line[0].transform[5],
                    cells: cleanedCells
                  });
                }
              }
            }

            // Calculate median size for heading classifications
            const sizes = parsedLines.flatMap(l => l.cells.map(c => c.fontSize));
            sizes.sort((a,b) => a-b);
            const medianSize = sizes.length > 0 ? sizes[Math.floor(sizes.length / 2)] : 11;

            // Group parsedLines into editable blocks (Table or Paragraphs)
            const blocks: any[] = [];
            let currentTableRows: any[] = [];

            const flushTable = () => {
              if (currentTableRows.length === 0) return;

              const starts = currentTableRows.flatMap(row => row.cells.map((c: any) => c.xStart));
              starts.sort((a, b) => a - b);

              const colStarts: number[] = [];
              for (const start of starts) {
                let matched = false;
                for (let cIdx = 0; cIdx < colStarts.length; cIdx++) {
                  if (Math.abs(colStarts[cIdx] - start) < 40) {
                    colStarts[cIdx] = Math.min(colStarts[cIdx], start);
                    matched = true;
                    break;
                  }
                }
                if (!matched) {
                  colStarts.push(start);
                }
              }
              colStarts.sort((a, b) => a - b);
              const numCols = colStarts.length;

              if (numCols > 0) {
                const colWidths: number[] = [];
                for (let cIdx = 0; cIdx < numCols; cIdx++) {
                  const start = colStarts[cIdx];
                  const end = (cIdx + 1 < numCols) ? colStarts[cIdx + 1] : pageViewport.width;
                  colWidths.push(Math.max(10, end - start));
                }

                const totalWidthSum = colWidths.reduce((sum, w) => sum + w, 0);
                const colColors = colWidths.map(w => Math.round((w / totalWidthSum) * 100));

                const mappedRows = currentTableRows.map((r, rIdx) => {
                  const rowCellsAligned = Array.from({ length: numCols }, () => ({
                    text: "",
                    isBold: false,
                    isItalic: false,
                    fontSize: 10,
                    isHeader: rIdx === 0,
                    shadingFill: rIdx === 0 ? "F2F2F7" : ""
                  }));

                  for (const cell of r.cells) {
                    let bestIdx = 0;
                    let minDiff = Infinity;
                    for (let cIdx = 0; cIdx < numCols; cIdx++) {
                      const diff = Math.abs(colStarts[cIdx] - cell.xStart);
                      if (diff < minDiff) {
                        minDiff = diff;
                        bestIdx = cIdx;
                      }
                    }

                    if (rowCellsAligned[bestIdx].text !== "") {
                      rowCellsAligned[bestIdx].text += " " + cell.text;
                    } else {
                      rowCellsAligned[bestIdx] = {
                        text: cell.text,
                        isBold: cell.isBold,
                        isItalic: cell.isItalic,
                        fontSize: cell.fontSize,
                        isHeader: rIdx === 0,
                        shadingFill: rIdx === 0 ? "F2F2F7" : ""
                      };
                    }
                  }
                  return rowCellsAligned;
                });

                blocks.push({
                  type: 'table',
                  columnWidths: colColors,
                  rows: mappedRows
                });
              }

              currentTableRows = [];
            };

            for (let idx = 0; idx < parsedLines.length; idx++) {
              const line = parsedLines[idx];
              const hasMultipleCells = line.cells.length >= 2;

              if (hasMultipleCells) {
                currentTableRows.push(line);
              } else {
                flushTable();
                blocks.push({
                  type: 'paragraph',
                  cell: line.cells[0],
                });
              }
            }
            flushTable();

            // Map blocks into Word Document elements
            for (const block of blocks) {
              if (block.type === 'paragraph') {
                const cell = block.cell;
                const diffSize = cell.fontSize - medianSize;

                let headingLevel: any = undefined;
                let docxSize = Math.round(cell.fontSize * 2);

                if (diffSize > 8) {
                  headingLevel = HeadingLevel.HEADING_1;
                } else if (diffSize > 3.5) {
                  headingLevel = HeadingLevel.HEADING_2;
                }

                // Determine horizontal positioning
                let alignmentValue = "left";
                const cellCenter = (cell.xStart + cell.xEnd) / 2;
                const pageWidth = pageViewport.width;
                if (Math.abs(cellCenter - pageWidth / 2) < pageWidth * 0.15) {
                  alignmentValue = "center";
                } else if (cell.xStart > pageWidth * 0.5) {
                  alignmentValue = "right";
                }

                pageChildren.push(
                  new Paragraph({
                    heading: headingLevel,
                    alignment: alignmentValue as any,
                    spacing: {
                      before: headingLevel ? 240 : 120,
                      after: headingLevel ? 120 : 120,
                      line: 240,
                    },
                    children: [
                      new TextRun({
                        text: cell.text,
                        size: docxSize,
                        bold: cell.isBold || !!headingLevel,
                        italics: cell.isItalic,
                        font: "Helvetica",
                        color: "1A202C",
                      })
                    ],
                  })
                );

              } else if (block.type === 'table') {
                const docxRows = block.rows.map((rowCells: any[]) => {
                  return new TableRow({
                    children: rowCells.map((cell: any, cIdx: number) => {
                      const cellSafe = cell || {};
                      const widthPct = block.columnWidths[cIdx] || Math.round(100 / Math.max(rowCells.length, 1));
                      return new TableCell({
                        children: [
                          new Paragraph({
                            spacing: { before: 100, after: 100 },
                            children: [
                              new TextRun({
                                text: cellSafe.text || "",
                                bold: cellSafe.isBold || false,
                                italics: cellSafe.isItalic || false,
                                size: Math.round((cellSafe.fontSize || 10) * 2),
                                font: "Helvetica",
                                color: "1A202C",
                              })
                            ],
                          })
                        ],
                        width: {
                          size: widthPct,
                          type: WidthType.PERCENTAGE,
                        },
                        shading: cellSafe.shadingFill ? {
                          fill: cellSafe.shadingFill,
                        } : undefined,
                        borders: {
                          top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E0" },
                          bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E0" },
                          left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E0" },
                          right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E0" },
                        }
                      });
                    })
                  });
                });

                if (docxRows.length > 0) {
                  pageChildren.push(
                    new Table({
                      width: {
                        size: 100,
                        type: WidthType.PERCENTAGE,
                      },
                      rows: docxRows,
                    })
                  );

                  // Spacing separator after table
                  pageChildren.push(new Paragraph({ spacing: { before: 120, after: 120 } }));
                }
              }
            }
          }

          // Add section for this page matching the layout exactly
          sections.push({
            properties: {
              page: {
                size: {
                  width: Math.round(pageViewport.width * 20),
                  height: Math.round(pageViewport.height * 20),
                },
                margin: {
                  top: 1080,
                  right: 1080,
                  bottom: 1080,
                  left: 1080,
                },
              },
            },
            children: pageChildren,
          });
        }
      }

      setConversionPhase('structuring');
      setConversionProgress(90);
      setConversionMessage('Composing final layout preservation layers...');

      const doc = new Document({
        sections: sections,
      });

      setConversionPhase('generating');
      setConversionProgress(95);
      setConversionMessage('Compiling Microsoft Word file binary...');

      const blob = await Packer.toBlob(doc);

      setConversionPhase('done');
      setConversionProgress(100);
      setConversionMessage('Conversion complete! Fully editable tables, orientations, and fonts converted. Downloading...');

      const wordTitle = `${originalName.replace(/\.pdf$/i, '')}.docx`;
      saveAs(blob, wordTitle);

      setTimeout(() => {
        setIsConvertingPdfToWord(false);
        setConversionPhase('idle');
      }, 1500);

    } catch (error) {
      console.error('High fidelity PDF to Word Conversion Engine failure:', error);
      alert(`Conversion Failed: ${error instanceof Error ? error.message : 'An error occurred during layout preservation'}`);
      setIsConvertingPdfToWord(false);
      setConversionPhase('idle');
    }
  };

  const handleAndConvertPdf = async (pdfFile: File) => {
    try {
      setFile(pdfFile);
      setFiles([pdfFile]);
      setModifications([]);
      setCurrentPage(1);

      // Extract details and load the file
      const arrayBuffer = await pdfFile.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument(arrayBuffer);
      const pdf = await loadingTask.promise;
      setPdfDoc(pdf);
      setNumPages(pdf.numPages);

      const viewports: Record<number, pdfjsLib.PageViewport> = {};
      for (let i = 1; i <= pdf.numPages; i++) {
        const p = await pdf.getPage(i);
        viewports[i - 1] = p.getViewport({ scale: 1.0 });
      }
      setPageViewports(viewports);

      // Start the conversion flow immediately
      await runPdfToWordConversion(pdf, pdfFile.name, pdfFile);
    } catch (e) {
      console.error('Failed to load for auto-conversion:', e);
      alert('Failed to load the PDF file. Please try a different PDF.');
    }
  };

  const processUploadedFiles = (uploadedFiles: File[]) => {
    if (uploadedFiles.length === 0) return;

    const pdfFiles = uploadedFiles.filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    const docxFiles = uploadedFiles.filter(f => f.name.toLowerCase().endsWith('.docx'));

    if (activeMainView === 'pdf-to-word') {
      if (pdfFiles.length > 0) {
        handleAndConvertPdf(pdfFiles[0]);
      } else {
        alert("Please drop a valid PDF document to convert to Word.");
      }
    } else if (activeMainView === 'word-to-pdf') {
      if (docxFiles.length > 0) {
        handleWordToPdf(docxFiles[0]);
      } else {
        alert("Please drop a valid Microsoft Word (.docx) document to convert to PDF.");
      }
    } else {
      // General view
      if (pdfFiles.length > 0) {
        setFile(pdfFiles[0]);
        setFiles(pdfFiles);
        setModifications([]);
        setCurrentPage(1);
        loadPdf(pdfFiles[0]);
      } else if (docxFiles.length > 0) {
        handleWordToPdf(docxFiles[0]);
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = Array.from(e.target.files || []) as File[];
    processUploadedFiles(uploadedFiles);
  };

  const handleWordToPdf = async (wordFile: File) => {
    try {
      const arrayBuffer = await wordFile.arrayBuffer();
      const mammoth = await import('mammoth');
      
      const result = await mammoth.convertToHtml({ arrayBuffer });
      const html = result.value;
      
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = html;
      
      const pdfDoc = await PDFDocument.create();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const italicFont = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
      const boldItalicFont = await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique);
      
      let page = pdfDoc.addPage();
      const { width: pageWidth, height: pageHeight } = page.getSize();
      const margin = 50;
      const maxWidth = pageWidth - (margin * 2);
      let y = pageHeight - margin;

      interface TextSegment {
        text: string;
        font: any;
        fontSize: number;
        color: any;
        underline: boolean;
      }

      const drawSegments = (segments: TextSegment[]) => {
        let currentX = margin;
        let lineSegments: TextSegment[] = [];
        let lineWidth = 0;

        const flushLine = () => {
          if (lineSegments.length === 0) return;
          
          if (y < margin + 15) {
            page = pdfDoc.addPage();
            y = pageHeight - margin;
          }

          let drawX = margin;
          let maxHeight = 0;
          lineSegments.forEach(seg => {
            page.drawText(seg.text, {
              x: drawX,
              y,
              size: seg.fontSize,
              font: seg.font,
              color: seg.color,
            });
            
            if (seg.underline) {
              const textWidth = seg.font.widthOfTextAtSize(seg.text, seg.fontSize);
              page.drawLine({
                start: { x: drawX, y: y - 2 },
                end: { x: drawX + textWidth, y: y - 2 },
                thickness: 0.5,
                color: seg.color,
              });
            }
            
            drawX += seg.font.widthOfTextAtSize(seg.text, seg.fontSize);
            maxHeight = Math.max(maxHeight, seg.fontSize);
          });
          
          y -= maxHeight + 4;
          lineSegments = [];
          lineWidth = 0;
        };

        segments.forEach(seg => {
          const words = seg.text.split(/(?=\s)|(?<=\s)/); // Split keeping spaces
          words.forEach(word => {
            const wordWidth = seg.font.widthOfTextAtSize(word, seg.fontSize);
            if (lineWidth + wordWidth > maxWidth && lineWidth > 0) {
              flushLine();
            }
            lineSegments.push({ ...seg, text: word });
            lineWidth += wordWidth;
          });
        });
        
        flushLine();
      };

      const parseNode = (node: Node, currentStyles: any): TextSegment[] => {
        let segments: TextSegment[] = [];
        if (node.nodeType === Node.TEXT_NODE) {
          let selectedFont = font;
          if (currentStyles.bold && currentStyles.italic) selectedFont = boldItalicFont;
          else if (currentStyles.bold) selectedFont = boldFont;
          else if (currentStyles.italic) selectedFont = italicFont;

          segments.push({
            text: node.textContent || "",
            font: selectedFont,
            fontSize: currentStyles.fontSize,
            color: currentStyles.color || rgb(0, 0, 0),
            underline: currentStyles.underline
          });
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as HTMLElement;
          const tagName = el.tagName.toLowerCase();
          const newStyles = { ...currentStyles };

          if (tagName === 'strong' || tagName === 'b') newStyles.bold = true;
          if (tagName === 'em' || tagName === 'i') newStyles.italic = true;
          if (tagName === 'u' || tagName === 'ins') newStyles.underline = true;
          if (tagName === 'a') {
            newStyles.color = rgb(0.1, 0.3, 0.9); // Link blue
            newStyles.underline = true;
          }

          Array.from(el.childNodes).forEach(child => {
            segments = segments.concat(parseNode(child, newStyles));
          });
        }
        return segments;
      };

      const elements = Array.from(tempDiv.children);
      for (const el of elements) {
        if (y < margin + 40) {
          page = pdfDoc.addPage();
          y = pageHeight - margin;
        }

        const tagName = el.tagName.toLowerCase();
        let baseFontSize = 11;
        let isBold = false;
        let spacing = 10;

        if (tagName.startsWith('h')) {
          const level = parseInt(tagName.charAt(1)) || 1;
          baseFontSize = Math.max(12, 18 - (level * 2));
          isBold = true;
          spacing = baseFontSize + 6;
          y -= 8;
        } else if (tagName === 'p') {
          baseFontSize = 11;
          isBold = false;
          spacing = 10;
        } else if (tagName === 'li') {
          baseFontSize = 11;
          isBold = false;
          spacing = 8;
          page.drawText("• ", { x: margin - 15, y, size: baseFontSize, font: boldFont });
        }

        const segments = parseNode(el, { fontSize: baseFontSize, bold: isBold, italic: false, underline: false });
        if (segments.length > 0) {
          drawSegments(segments);
          y -= spacing;
        }
      }

      const pdfBytes = await pdfDoc.save();
      const convertedFile = new File([pdfBytes], wordFile.name.replace('.docx', '.pdf'), { type: 'application/pdf' });
      setFile(convertedFile);
      setFiles([convertedFile]);
      loadPdf(convertedFile);
      setActiveMainView('pdf');
    } catch (error) {
      console.error('Word to PDF conversion failed:', error);
      alert('Failed to convert Word to PDF. Please try a different file.');
    }
  };

  const loadPdf = async (file: File) => {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument(arrayBuffer);
    const pdf = await loadingTask.promise;
    setPdfDoc(pdf);
    setNumPages(pdf.numPages);
    
    const viewports: Record<number, pdfjsLib.PageViewport> = {};
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      viewports[i - 1] = page.getViewport({ scale: 1.0 });
    }
    setPageViewports(viewports);
  };

  const addModification = (mod: Omit<PDFModification, 'id' | 'pageIndex'>) => {
    const newMod: PDFModification = {
      ...mod,
      id: Math.random().toString(36).substr(2, 9),
      pageIndex: currentPage - 1,
    };
    updateModifications([...modifications, newMod]);
    setSelectedModId(newMod.id);
  };

  const deleteModification = (id: string) => {
    updateModifications(modifications.filter(m => m.id !== id));
    if (selectedModId === id) setSelectedModId(null);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check if we're in an input or textarea
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.contentEditable === 'true';

      if (e.key === 'Enter') {
        if (!isInput && selectedModId) {
          e.preventDefault();
          setSelectedModId(null);
          // Keep the current tool if it's a drawing tool
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        if (!isInput) {
          e.preventDefault();
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) {
        if (!isInput) {
          e.preventDefault();
          redo();
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!isInput && selectedModId && tool === 'select') {
          deleteModification(selectedModId);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, selectedModId, tool]);

  useEffect(() => {
    const handleWindowMouseUp = () => {
      if (isDrawing) {
        if (drawingModId) {
          setModifications(prev => {
            const m = prev.find(mod => mod.id === drawingModId);
            if (m && (m.width < 5 || m.height < 5)) {
              const isArrow = m.shape === 'arrow';
              const updated = prev.map(mod => mod.id === drawingModId ? {
                ...mod,
                width: mod.type === 'text' ? 150 : (isArrow ? 50 : 40),
                height: mod.type === 'text' ? 30 : (isArrow ? 30 : 40)
              } : mod);
              updateModifications(updated);
              return updated;
            }
            updateModifications(prev);
            return prev;
          });
        }
        setIsDrawing(false);
        setDrawingModId(null);
        if (tool === 'whiteout') {
          setTool('select');
        }
      }
    };

    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => window.removeEventListener('mouseup', handleWindowMouseUp);
  }, [isDrawing, drawingModId, updateModifications]);

  const handlePageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // If clicking on the page background, manage selection
    if (e.target === e.currentTarget) {
      if (selectedModId) {
        setSelectedModId(null);
        
        // If we're not using a drawing tool, switch to select
        const isDrawingTool = ['draw', 'text', 'whiteout', 'brush', 'highlighter'].includes(tool);
        if (!isDrawingTool) {
          setTool('select');
          return; // Clicked away to deselect, don't start drawing immediately
        }
        // If it is a drawing tool, don't return! Let it fall through to start a new drawing in one click.
      }
      if (tool === 'select') return;
    } else if (tool === 'select') {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;

    if (isDrawing && drawingModId) return;

    if (tool === 'text' || tool === 'whiteout' || (tool === 'draw' && (drawShape === 'square' || drawShape === 'circle' || drawShape === 'arrow'))) {
      setIsDrawing(true);
      setDrawStart({ x, y });
      
      const id = Math.random().toString(36).substr(2, 9);
      const type = tool === 'draw' ? 'shape' : tool as any;
      const newMod: PDFModification = {
        id,
        type,
        pageIndex: currentPage - 1,
        x,
        y,
        width: 1,
        height: 1,
        content: tool === 'text' ? 'New Text' : '',
        fontSize: 12,
        color: tool === 'draw' ? selectedColor : (tool === 'text' ? selectedColor : '#FFFFFF'),
        backgroundColor: tool === 'whiteout' ? (whiteoutShape === 'circle' ? '#FFFFFF' : '#FFFFFF') : (tool === 'text' ? '#FFFFFF' : 'transparent'),
        shape: tool === 'draw' ? drawShape as any : (tool === 'whiteout' ? whiteoutShape : undefined),
        startX: tool === 'draw' && drawShape === 'arrow' ? x : undefined,
        startY: tool === 'draw' && drawShape === 'arrow' ? y : undefined,
        endX: tool === 'draw' && drawShape === 'arrow' ? x : undefined,
        endY: tool === 'draw' && drawShape === 'arrow' ? y : undefined,
      };
      setModifications([...modifications, newMod]);
      setDrawingModId(id);
      setSelectedModId(id);
    } else if (tool === 'brush' || (tool === 'draw' && drawShape === 'brush') || tool === 'highlighter') {
      setIsDrawing(true);
      const id = Math.random().toString(36).substr(2, 9);
      const isDrawingBrush = tool === 'draw' && drawShape === 'brush';
      const color = tool === 'highlighter' ? selectedHighlighterColor : (isDrawingBrush ? selectedBrushColor : '#FFFFFF');
      const opacity = tool === 'highlighter' ? 0.3 : 1; 
      
      const newMod: PDFModification = {
        id,
        type: tool === 'highlighter' ? 'highlighter' : 'brush',
        pageIndex: currentPage - 1,
        x, y,
        points: [{ x, y }],
        color,
        width: tool === 'highlighter' ? brushSize * 1.5 : brushSize,
        opacity,
      };
      setModifications([...modifications, newMod]);
      setDrawingModId(id);
      setSelectedModId(id);
    } else if (tool === 'image') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = async (ie) => {
        const imgFile = (ie.target as HTMLInputElement).files?.[0];
        if (imgFile) {
          const reader = new FileReader();
          reader.onload = (re) => {
            addModification({
              type: 'image',
              x,
              y,
              width: 150,
              height: 150,
              dataUrl: re.target?.result as string
            });
            setTool('select');
          };
          reader.readAsDataURL(imgFile);
        }
      };
      input.click();
    }
  };

  const handlePageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing || !drawingModId) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;

    const currentMod = modifications.find(m => m.id === drawingModId);
    if (currentMod?.type === 'brush' || currentMod?.type === 'highlighter') {
      const lastPoint = currentMod.points?.[currentMod.points.length - 1];
      if (lastPoint) {
        const dist = Math.sqrt(Math.pow(x - lastPoint.x, 2) + Math.pow(y - lastPoint.y, 2));
        if (dist < 3) return; // Skip if too close
      }
      setModifications(prev => prev.map(m => 
        m.id === drawingModId ? { ...m, points: [...(m.points || []), { x, y }] } : m
      ));
    } else {
      let dx = x - drawStart.x;
      let dy = y - drawStart.y;
      
      // Handle arrow straight drawing and snapping
      if (currentMod?.shape === 'arrow') {
        const threshold = 15; // snapping threshold
        let finalX = x;
        let finalY = y;

        if (e.shiftKey) {
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
          finalX = drawStart.x + dist * Math.cos(snappedAngle);
          finalY = drawStart.y + dist * Math.sin(snappedAngle);
        } else {
          if (Math.abs(dx) < threshold) finalX = drawStart.x;
          if (Math.abs(dy) < threshold) finalY = drawStart.y;
        }

        setModifications(prev => prev.map(m => 
          m.id === drawingModId ? { 
            ...m, 
            endX: finalX, 
            endY: finalY,
            // Keep width/height for bounding box consistency if needed, 
            // but the renderer will prefer startX/endX
            x: Math.min(drawStart.x, finalX),
            y: Math.min(drawStart.y, finalY),
            width: Math.abs(finalX - drawStart.x),
            height: Math.abs(finalY - drawStart.y)
          } : m
        ));
        return;
      }

      const width = Math.abs(dx);
      const height = Math.abs(dy);
      const newX = dx >= 0 ? drawStart.x : drawStart.x + dx;
      const newY = dy >= 0 ? drawStart.y : drawStart.y + dy;
      
      setModifications(prev => prev.map(m => 
        m.id === drawingModId ? { 
          ...m, 
          width: Math.max(1, width), 
          height: Math.max(1, height),
          x: newX,
          y: newY,
          isFlippedX: dx < 0,
          isFlippedY: dy < 0
        } : m
      ));
    }
  };

  const handlePageMouseUp = () => {
    // Handled by window mouse up for robustness
  };

  const safeSaveAs = (blob: Blob, fileName: string) => {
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
      console.log(`Document download triggered successfully for: ${fileName}`);
    } catch (e) {
      console.error("Safe download handler failed, utilizing file-saver fallback:", e);
      saveAs(blob, fileName);
    }
  };

  const hexToRgb = (hex: string) => {
    if (!hex || typeof hex !== 'string') return rgb(0, 0, 0);
    
    // Handle transparent or missing color
    if (hex === 'transparent') return rgb(0, 0, 0);

    // Remove hash if present
    const cleanHex = hex.startsWith('#') ? hex.slice(1) : hex;
    
    // Expand shorthand hex (e.g. "03F" -> "0033FF")
    let fullHex = cleanHex;
    if (cleanHex.length === 3) {
      fullHex = cleanHex.split('').map(c => c + c).join('');
    }

    if (fullHex.length !== 6) return rgb(0, 0, 0);

    const r = parseInt(fullHex.slice(0, 2), 16) / 255;
    const g = parseInt(fullHex.slice(2, 4), 16) / 255;
    const b = parseInt(fullHex.slice(4, 6), 16) / 255;
    
    return rgb(
      isNaN(r) ? 0 : r,
      isNaN(g) ? 0 : g,
      isNaN(b) ? 0 : b
    );
  };

  const handleMergePdfs = async () => {
    console.log('Merge PDFs started');
    try {
      const mergedPdf = await PDFDocument.create();
      
      // Include current file if it exists
      if (file) {
        const bytes = await file.arrayBuffer();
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
        if (selectedFiles.length === 0 && !file) {
          console.log('No files selected for merge');
          return;
        }
        
        console.log('Merging files', { count: selectedFiles.length + (file ? 1 : 0) });
        for (const f of selectedFiles) {
          const bytes = await f.arrayBuffer();
          const pdf = await PDFDocument.load(bytes);
          const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
          copiedPages.forEach((page) => mergedPdf.addPage(page));
        }
        const mergedBytes = await mergedPdf.save();
        saveAs(new Blob([mergedBytes]), 'merged.pdf');
        console.log('Merge successful');
      };
      input.click();
    } catch (error) {
      console.error('Merge failed:', error);
      alert('Failed to merge PDFs. Please check the console for details.');
    }
  };

  const handleSplitPdf = async () => {
    console.log('Split PDF started');
    if (!file) {
      alert('Please upload a PDF first.');
      return;
    }
    try {
      const bytes = await file.arrayBuffer();
      const pdf = await PDFDocument.load(bytes);
      const pageCount = pdf.getPageCount();
      console.log('Splitting PDF', { pageCount });
      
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
      console.log('Split successful');
    } catch (error) {
      console.error('Split failed:', error);
      alert('Failed to split PDF.');
    }
  };

  const handleRotatePdf = async () => {
    console.log('Rotate PDF started');
    if (!file) return;
    try {
      const bytes = await file.arrayBuffer();
      const pdf = await PDFDocument.load(bytes);
      const pages = pdf.getPages();
      
      // Rotate the PDF pages
      pages.forEach(page => {
        const rotation = page.getRotation().angle;
        page.setRotation(degrees((rotation + 90) % 360));
      });

      // Rotate the modifications to match the new orientation
      setModifications(prev => prev.map(mod => {
        const viewport = pageViewports[mod.pageIndex];
        if (!viewport) return mod;
        
        // Rotate 90 degrees clockwise visually
        // New X = Old Height - (Old Y + Old Height)
        // New Y = Old X
        const modWidth = mod.width || (mod.type === 'text' ? 150 : 100);
        const modHeight = mod.height || (mod.type === 'text' ? 30 : 20);
        
        return {
          ...mod,
          x: viewport.height - mod.y - modHeight,
          y: mod.x,
          width: modHeight,
          height: modWidth
        };
      }));

      const rotatedBytes = await pdf.save();
      const rotatedFile = new File([rotatedBytes], file.name, { type: 'application/pdf' });
      setFile(rotatedFile);
      loadPdf(rotatedFile);
      console.log('Rotate successful');
    } catch (error) {
      console.error('Rotate failed:', error);
      alert('Failed to rotate PDF.');
    }
  };

  const handlePdfToWord = async () => {
    console.log('PDF to Word started');
    if (!pdfDoc) {
      setActiveMainView('pdf-to-word');
      return;
    }
    await runPdfToWordConversion(pdfDoc, file?.name || 'converted.pdf', file || undefined);
  };

  const exportPdf = async () => {
    if (!file) {
      console.warn('Export attempted without file');
      return;
    }
    
    setIsExporting(true);
    console.log('Exporting PDF started', { fileName: file.name, modsCount: modifications.length });
    
    try {
      const existingPdfBytes = await file.arrayBuffer();
      const pdfLibDoc = await PDFDocument.load(existingPdfBytes);
      const pages = pdfLibDoc.getPages();
      
      // Standard fonts cache to avoid re-embedding
      const fontCache: Record<string, any> = {};
      const getEmbeddedFont = async (family: string, isBold: boolean, isItalic: boolean) => {
        let name = family;
        // Map common fonts to standard PDF fonts
        const mappedFamily = 
          (family === 'Arial' || family === 'Verdana' || family === 'Trebuchet MS') ? 'Helvetica' :
          (family === 'Georgia') ? 'Times-Roman' :
          family;

        if (mappedFamily === 'Helvetica') {
          if (isBold && isItalic) name = StandardFonts.HelveticaBoldOblique;
          else if (isBold) name = StandardFonts.HelveticaBold;
          else if (isItalic) name = StandardFonts.HelveticaOblique;
          else name = StandardFonts.Helvetica;
        } else if (mappedFamily === 'Times-Roman') {
          if (isBold && isItalic) name = StandardFonts.TimesRomanBoldItalic;
          else if (isBold) name = StandardFonts.TimesRomanBold;
          else if (isItalic) name = StandardFonts.TimesRomanItalic;
          else name = StandardFonts.TimesRoman;
        } else if (mappedFamily === 'Courier') {
          if (isBold && isItalic) name = StandardFonts.CourierBoldOblique;
          else if (isBold) name = StandardFonts.CourierBold;
          else if (isItalic) name = StandardFonts.CourierOblique;
          else name = StandardFonts.Courier;
        }
        
        if (!fontCache[name]) {
          fontCache[name] = await pdfLibDoc.embedFont(name as any);
        }
        return fontCache[name];
      };
      
      // Process mods page by page
      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const pageMods = modifications.filter(m => m.pageIndex === i);
        if (pageMods.length === 0) continue;

        const viewport = pageViewports[i];
        if (!viewport) {
          console.warn(`No viewport found for page ${i}`);
          continue;
        }

        const { width: pageWidth, height: pageHeight } = page.getSize();
        const pageRotation = page.getRotation().angle;
        
        for (const mod of pageMods) {
          try {
            // UI coordinates (mod.x, mod.y) to PDF coordinates (pdfX, pdfY)
            const [pdfX, pdfY] = viewport.convertToPdfPoint(mod.x, mod.y);
            
            // Normalize scale factor
            const viewportRawWidth = (viewport.width / viewport.scale);
            const scaleFactor = viewportRawWidth > 0 ? pageWidth / viewportRawWidth : 1;
            
            const width = (mod.width || (mod.type === 'text' ? 150 : 100)) * scaleFactor;
            const height = (mod.height || (mod.type === 'text' ? 30 : 20)) * scaleFactor;
            const modRotation = mod.rotation || 0;
            const totalRotation = degrees((pageRotation + modRotation) % 360);

            if (mod.type === 'text' && mod.content) {
              const fontSize = (mod.fontSize || 12) * scaleFactor;
              const currentFont = await getEmbeddedFont(mod.fontFamily || 'Helvetica', !!mod.bold, !!mod.italic);
              
              if (mod.backgroundColor && mod.backgroundColor !== 'transparent') {
                page.drawRectangle({
                  x: pdfX,
                  y: pdfY - height,
                  width: width,
                  height: height,
                  color: hexToRgb(mod.backgroundColor),
                  rotate: totalRotation,
                });
              }

              page.drawText(mod.content, {
                x: pdfX + (4 * scaleFactor), // padding
                y: pdfY - (height / 2) - (fontSize / 3), // rough center alignment
                size: fontSize,
                font: currentFont,
                color: mod.color ? hexToRgb(mod.color) : rgb(0, 0, 0),
                rotate: totalRotation,
              });
            } else if (mod.type === 'whiteout' || mod.type === 'shape') {
              const rectColor = mod.color ? hexToRgb(mod.color) : (mod.type === 'whiteout' ? rgb(1, 1, 1) : rgb(0, 0, 0));
              const isWhiteout = mod.type === 'whiteout';
              
              if (mod.shape === 'circle') {
                page.drawEllipse({
                  x: pdfX + (width / 2),
                  y: pdfY - (height / 2),
                  xScale: width / 2,
                  yScale: height / 2,
                  color: isWhiteout ? rectColor : undefined,
                  borderColor: isWhiteout ? undefined : rectColor,
                  borderWidth: isWhiteout ? 0 : (2 * scaleFactor),
                  rotate: totalRotation,
                });
              } else if (mod.shape === 'arrow') {
                const sX = mod.startX !== undefined ? viewport.convertToPdfPoint(mod.startX, mod.startY)[0] : (mod.isFlippedX ? pdfX + width : pdfX);
                const sY = mod.startX !== undefined ? viewport.convertToPdfPoint(mod.startX, mod.startY)[1] : (mod.isFlippedY ? pdfY - height : pdfY);
                const eX = mod.endX !== undefined ? viewport.convertToPdfPoint(mod.endX, mod.endY)[0] : (mod.isFlippedX ? pdfX : pdfX + width);
                const eY = mod.endX !== undefined ? viewport.convertToPdfPoint(mod.endX, mod.endY)[1] : (mod.isFlippedY ? pdfY - height : pdfY);

                // Draw arrow body
                page.drawLine({
                  start: { x: sX, y: sY },
                  end: { x: eX, y: eY },
                  thickness: 2 * scaleFactor,
                  color: rectColor,
                });
                
                // Draw arrow head as a filled triangle
                const dx = eX - sX;
                const dy = eY - sY;
                const angle = Math.atan2(dy, dx);
                const headLength = 10 * scaleFactor;
                const headAngle = Math.PI / 8;
                
                const p1 = { x: eX, y: eY };
                const p2 = { 
                  x: eX - headLength * Math.cos(angle - headAngle), 
                  y: eY - headLength * Math.sin(angle - headAngle) 
                };
                const p3 = { 
                  x: eX - headLength * Math.cos(angle + headAngle), 
                  y: eY - headLength * Math.sin(angle + headAngle) 
                };

                // Draw a sharper arrowhead
                page.drawLine({ start: p1, end: p2, thickness: 2 * scaleFactor, color: rectColor });
                page.drawLine({ start: p1, end: p3, thickness: 2 * scaleFactor, color: rectColor });
                page.drawLine({ start: p2, end: p3, thickness: 2 * scaleFactor, color: rectColor });
              } else {
                page.drawRectangle({
                  x: pdfX,
                  y: pdfY - height,
                  width: width,
                  height: height,
                  color: isWhiteout ? rectColor : undefined,
                  borderColor: isWhiteout ? undefined : rectColor,
                  borderWidth: isWhiteout ? 0 : (2 * scaleFactor),
                  rotate: totalRotation,
                });
              }
            } else if ((mod.type === 'brush' || mod.type === 'highlighter') && mod.points && mod.points.length > 1) {
              const drawColor = mod.color ? hexToRgb(mod.color) : rgb(0, 0, 0);
              const thickness = (mod.width || (mod.type === 'highlighter' ? 15 : 10)) * scaleFactor;
              // Highlighters in PDF often look darker due to segment overlap. 
              // We use a lower multiplier for highlighter opacity in export to maintain readability.
              const exportOpacityMultiplier = mod.type === 'highlighter' ? 0.4 : 1; 
              const opacity = (mod.opacity !== undefined ? mod.opacity : 1) * exportOpacityMultiplier;
              
              for (let j = 0; j < mod.points.length - 1; j++) {
                const p1 = mod.points[j];
                const p2 = mod.points[j+1];
                const [x1, y1] = viewport.convertToPdfPoint(p1.x, p1.y);
                const [x2, y2] = viewport.convertToPdfPoint(p2.x, p2.y);
                
                page.drawLine({
                  start: { x: x1, y: y1 },
                  end: { x: x2, y: y2 },
                  thickness: thickness,
                  color: drawColor,
                  opacity: opacity,
                  lineCap: LineCapStyle.Round,
                });
              }
            } else if (mod.type === 'image' && mod.dataUrl) {
              let imgBytes: ArrayBuffer;
              if (mod.dataUrl.startsWith('data:')) {
                const base64Parts = mod.dataUrl.split(',');
                const base64Str = base64Parts[1];
                const binaryString = window.atob(base64Str);
                const len = binaryString.length;
                const bytes = new Uint8Array(len);
                for (let j = 0; j < len; j++) {
                  bytes[j] = binaryString.charCodeAt(j);
                }
                imgBytes = bytes.buffer;
              } else {
                imgBytes = await fetch(mod.dataUrl).then(res => res.arrayBuffer());
              }
              let image;
              if (mod.dataUrl.includes('png')) {
                image = await pdfLibDoc.embedPng(imgBytes);
              } else {
                image = await pdfLibDoc.embedJpg(imgBytes);
              }
              page.drawImage(image, {
                x: pdfX,
                y: pdfY - height,
                width: width,
                height: height,
                rotate: totalRotation,
              });
            }
          } catch (modError) {
            console.error('Error applying mod:', mod.id, modError);
          }
        }
      }

      const pdfBytes = await pdfLibDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      saveAs(blob, `edited_${file.name || 'document.pdf'}`);
      console.log('Export finished successfully');
    } catch (error) {
      console.error('Export critical failure:', error);
      alert(`Download failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] font-sans" onMouseUp={handlePageMouseUp}>
      {/* PDF to Word Progress Overlay */}
      {isConvertingPdfToWord && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl border border-gray-100 flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mb-6 animate-pulse">
              <FileText size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Converting PDF to Word</h3>
            <p className="text-sm text-gray-500 mb-6 min-h-[40px] flex items-center justify-center leading-relaxed">
              {conversionMessage}
            </p>
            
            {/* Progress Bar Container */}
            <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden mb-4 relative">
              <div 
                className="bg-blue-600 h-full rounded-full transition-all duration-300 ease-out"
                style={{ width: `${conversionProgress}%` }}
              />
            </div>
            
            <div className="flex justify-between w-full text-xs font-mono text-gray-400">
              <span className="uppercase">{conversionPhase}</span>
              <span>{conversionProgress}%</span>
            </div>
          </div>
        </div>
      )}
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-bottom border-[#D2D2D7] px-6 py-4 flex items-center justify-between">
        <div 
          className="flex items-center gap-3 cursor-pointer" 
          onClick={() => {
            setFile(null);
            setPdfDoc(null);
            setModifications([]);
            setActiveMainView('pdf');
          }}
        >
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white">
            <FileText size={24} />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">PDF Master</h1>
            <p className="text-xs text-[#86868B]">Professional PDF Editor</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex bg-[#F5F5F7] rounded-full p-1 border border-[#D2D2D7]">
            <button 
              onClick={undo}
              disabled={historyIndex < 0}
              className="p-1.5 rounded-full hover:bg-white hover:shadow-sm disabled:opacity-25 transition-all text-[#1D1D1F]"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={18} />
            </button>
            <button 
              onClick={redo}
              disabled={historyIndex >= history.length - 1}
              className="p-1.5 rounded-full hover:bg-white hover:shadow-sm disabled:opacity-25 transition-all text-[#1D1D1F]"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 size={18} />
            </button>
          </div>
          <div className="w-[1px] h-6 bg-[#D2D2D7] mx-1" />
          {!file ? (
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-full text-sm font-medium transition-all flex items-center gap-2 shadow-sm"
            >
              <Upload size={18} />
              Upload PDF
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button 
                onClick={exportPdf}
                disabled={isExporting}
                className="bg-black hover:bg-zinc-800 text-white px-5 py-2 rounded-full text-sm font-medium transition-all flex items-center gap-2 disabled:opacity-50"
              >
                <Download size={18} />
                {isExporting ? 'Exporting...' : 'Download PDF'}
              </button>
              <button 
                onClick={() => setFile(null)}
                className="text-[#86868B] hover:text-[#1D1D1F] p-2 transition-colors"
              >
                <Trash2 size={20} />
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex h-[calc(100vh-73px)] overflow-hidden">
        {/* Sidebar Tools */}
        <aside className="w-[110px] bg-white border-r border-[#D2D2D7] flex flex-col shrink-0 overflow-hidden">
          <div className="flex-1 w-full overflow-y-auto py-6 flex flex-col items-center gap-6 scrollbar-hide px-2">
            
            {/* Text Tool & Properties */}
            <div className="flex flex-col items-center gap-4 w-full">
              <ToolButton 
                active={tool === 'text'} 
                onClick={() => {
                  setSelectedModId(null);
                  setTool(tool === 'text' ? 'select' : 'text');
                }} 
                icon={<Type size={22} />} 
                label="Text" 
              />
              {(modifications.find(m => m.id === selectedModId)?.type === 'text' || (tool === 'text' && !selectedModId)) && (
                <div className="flex flex-col items-center gap-5 w-full bg-[#F5F5F7] p-3 rounded-2xl border border-[#D2D2D7]">
                  <div className="flex flex-col items-center gap-2">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">Color</span>
                    <div className="flex flex-wrap gap-2 justify-center">
                      {[ '#000000', '#FF3B30', '#007AFF', '#34C759' ].map(c => (
                        <button 
                          key={c}
                          onClick={() => {
                            if (selectedModId) {
                               updateModifications(modifications.map(m => m.id === selectedModId ? { ...m, color: c } : m));
                            }
                          }}
                          className={cn(
                            "w-5 h-5 rounded-full border transition-all",
                            modifications.find(m => m.id === selectedModId)?.color === c
                              ? "border-blue-500 scale-110 shadow-sm ring-1 ring-blue-500" 
                              : "border-gray-300"
                          )}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                      <div className="relative group">
                        <input 
                          type="color" 
                          value={modifications.find(m => m.id === selectedModId)?.color || '#000000'}
                          onChange={(e) => {
                            if (selectedModId) {
                              updateModifications(modifications.map(m => m.id === selectedModId ? { ...m, color: e.target.value } : m));
                            }
                          }}
                          className="w-5 h-5 rounded-full cursor-pointer border-none p-0 overflow-hidden ring-1 ring-gray-300"
                        />
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex gap-1 w-full justify-center">
                    <button 
                      onClick={() => {
                        if (!selectedModId) return;
                        const m = modifications.find(mod => mod.id === selectedModId);
                        updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, bold: !m?.bold } : mod));
                      }}
                      className={cn(
                        "p-2 rounded-lg border transition-all flex-1 flex items-center justify-center",
                        modifications.find(m => m.id === selectedModId)?.bold 
                          ? "bg-blue-600 border-blue-600 text-white shadow-sm" 
                          : "bg-white border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      )}
                    >
                      <Bold size={16} />
                    </button>
                    <button 
                      onClick={() => {
                        if (!selectedModId) return;
                        const m = modifications.find(mod => mod.id === selectedModId);
                        updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, italic: !m?.italic } : mod));
                      }}
                      className={cn(
                        "p-2 rounded-lg border transition-all flex-1 flex items-center justify-center",
                        modifications.find(m => m.id === selectedModId)?.italic 
                          ? "bg-blue-600 border-blue-600 text-white shadow-sm" 
                          : "bg-white border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      )}
                    >
                      <Italic size={16} />
                    </button>
                  </div>
                  
                  <div className="flex flex-col gap-1 w-full">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider px-1">Size</span>
                    <input 
                      type="number"
                      value={modifications.find(m => m.id === selectedModId)?.fontSize || 12}
                          onChange={(e) => {
                            if (selectedModId) {
                              const val = parseInt(e.target.value) || 12;
                              updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, fontSize: val } : mod));
                            }
                          }}
                      className="w-full text-center py-1.5 rounded-lg border border-[#D2D2D7] text-xs outline-none focus:ring-1 focus:ring-blue-500"
                      min="6"
                      max="72"
                    />
                  </div>

                    <div className="flex flex-col gap-1 w-full px-1">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider">Font</span>
                      <select 
                        value={modifications.find(m => m.id === selectedModId)?.fontFamily || 'Helvetica'}
                        onChange={(e) => {
                          if (selectedModId) {
                            updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, fontFamily: e.target.value as any } : mod));
                          }
                        }}
                        className="w-full text-center py-1.5 rounded-lg border border-[#D2D2D7] text-[10px] appearance-none cursor-pointer outline-none focus:ring-1 focus:ring-blue-500 bg-white"
                      >
                        <option value="Helvetica">Sans (Helvetica)</option>
                        <option value="Times-Roman">Serif (Times)</option>
                        <option value="Courier">Mono (Courier)</option>
                        <option value="Arial">Arial</option>
                        <option value="Georgia">Georgia</option>
                        <option value="Verdana">Verdana</option>
                        <option value="Trebuchet MS">Trebuchet</option>
                      </select>
                    </div>
                </div>
              )}
            </div>

            {/* Erase Tool & Properties */}
            <div className="flex flex-col items-center gap-4 w-full">
              <ToolButton 
                active={tool === 'whiteout' || (tool === 'brush' && !isOverPage && !selectedModId)} 
                onClick={() => {
                  setSelectedModId(null);
                  setTool((tool === 'whiteout' || tool === 'brush') ? 'select' : 'whiteout');
                }} 
                icon={<Eraser size={22} />} 
                label="Erase" 
              />
              {(tool === 'whiteout' || (tool === 'brush' && modifications.find(m => m.id === selectedModId)?.type === 'brush' && modifications.find(m => m.id === selectedModId)?.color === '#FFFFFF') || modifications.find(m => m.id === selectedModId)?.type === 'whiteout') && (
                <div className="flex flex-col gap-5 p-3 bg-[#F5F5F7] rounded-2xl border border-[#D2D2D7] w-full">
                  <div className="flex gap-1 p-1 bg-white rounded-xl border border-[#D2D2D7] w-full items-stretch">
                    <button 
                      onClick={() => { 
                        setTool('whiteout'); setWhiteoutShape('square');
                      }}
                      className={cn("flex-1 py-1.5 px-1 rounded-lg flex items-center justify-center transition-all", (tool === 'whiteout' && whiteoutShape === 'square') ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                    >
                      <Square size={14} />
                    </button>
                    <button 
                      onClick={() => setTool('brush')}
                      className={cn("flex-1 py-1.5 px-1 rounded-lg flex items-center justify-center transition-all", tool === 'brush' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                    >
                      <Brush size={14} />
                    </button>
                  </div>
                  
                  {/* Brush Size */}
                  {(tool === 'brush' || modifications.find(m => m.id === selectedModId)?.type === 'brush') && (
                    <div className="flex flex-col gap-1 w-full">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider">Size</span>
                      <input 
                        type="number"
                        value={selectedModId ? (modifications.find(m => m.id === selectedModId)?.width || brushSize) : brushSize}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 2;
                            setBrushSize(val);
                            if (selectedModId) {
                              updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, width: val } : mod));
                            }
                          }}
                        className="w-full text-center py-1.5 rounded-lg border border-[#D2D2D7] text-xs outline-none focus:ring-1 focus:ring-blue-500"
                        min="1"
                        max="100"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Draw Tool & Properties */}
            <div className="flex flex-col items-center gap-4 w-full">
              <ToolButton 
                active={tool === 'draw'} 
                onClick={() => {
                  setSelectedModId(null);
                  setTool(tool === 'draw' ? 'select' : 'draw');
                }} 
                icon={<Pencil size={22} />} 
                label="Draw" 
              />
              {(tool === 'draw' || modifications.find(m => m.id === selectedModId)?.type === 'shape' || (modifications.find(m => m.id === selectedModId)?.type === 'brush' && modifications.find(m => m.id === selectedModId)?.color !== '#FFFFFF')) && (
                <div className="flex flex-col gap-5 p-3 bg-[#F5F5F7] rounded-2xl border border-[#D2D2D7] w-full">
                  <div className="grid grid-cols-2 gap-1 p-1 bg-white rounded-xl border border-[#D2D2D7] w-full items-stretch">
                    <button 
                      onClick={() => setDrawShape('brush')}
                      className={cn("py-1.5 px-1 rounded-lg flex items-center justify-center transition-all", drawShape === 'brush' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                    >
                      <Brush size={14} />
                    </button>
                    <button 
                      onClick={() => setDrawShape('arrow')}
                      className={cn("py-1.5 px-1 rounded-lg flex items-center justify-center transition-all", drawShape === 'arrow' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                    >
                      <ArrowRight size={14} />
                    </button>
                    <button 
                      onClick={() => setDrawShape('square')}
                      className={cn("py-1.5 px-1 rounded-lg flex items-center justify-center transition-all", drawShape === 'square' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                    >
                      <Square size={14} />
                    </button>
                    <button 
                      onClick={() => setDrawShape('circle')}
                      className={cn("py-1.5 px-1 rounded-lg flex items-center justify-center transition-all", drawShape === 'circle' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                    >
                      <Circle size={14} />
                    </button>
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">Color</span>
                    <div className="flex flex-wrap gap-1 justify-center">
                      {['#000000', '#FF3B30', '#007AFF', '#34C759', '#FF9500'].map(c => (
                        <button 
                          key={c}
                          onClick={() => {
                            if (drawShape === 'brush') {
                              setSelectedBrushColor(c);
                            } else {
                              setSelectedColor(c);
                            }
                            if (selectedModId) {
                               updateModifications(modifications.map(m => m.id === selectedModId ? { ...m, color: c } : m));
                            }
                          }}
                          className={cn(
                            "w-5 h-5 rounded-full border border-gray-200 transition-all hover:scale-110", 
                            ((selectedModId && modifications.find(m => m.id === selectedModId)?.color === c) || (!selectedModId && (drawShape === 'brush' ? selectedBrushColor === c : selectedColor === c))) ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                          )}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 w-full">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider">Size</span>
                    <input 
                      type="number"
                      value={selectedModId ? (modifications.find(m => m.id === selectedModId)?.width || brushSize) : brushSize}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 2;
                        setBrushSize(val);
                        if (selectedModId) {
                          updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, width: val } : mod));
                        }
                      }}
                      className="w-full text-center py-1.5 rounded-lg border border-[#D2D2D7] text-xs outline-none focus:ring-1 focus:ring-blue-500"
                      min="1"
                      max="100"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Highlighter Tool & Properties */}
            <div className="flex flex-col items-center gap-4 w-full">
              <ToolButton 
                active={tool === 'highlighter'} 
                onClick={() => {
                  setSelectedModId(null);
                  setTool(tool === 'highlighter' ? 'select' : 'highlighter');
                }} 
                icon={<Highlighter size={22} />} 
                label="Marker" 
              />
              {(tool === 'highlighter' || (selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'highlighter')) && (
                <div className="flex flex-col gap-5 p-3 bg-[#F5F5F7] rounded-2xl border border-[#D2D2D7] w-full">
                  <div className="flex flex-col items-center gap-2">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">Color</span>
                    <div className="flex flex-wrap gap-1 justify-center">
                      {['#FFFF00', '#FFCC00', '#34C759', '#007AFF', '#FF3B30'].map(c => (
                        <button 
                          key={c}
                          onClick={() => {
                            setSelectedHighlighterColor(c);
                            if (selectedModId) {
                              updateModifications(modifications.map(m => m.id === selectedModId ? { ...m, color: c } : m));
                            }
                          }}
                          className={cn(
                            "w-5 h-5 rounded-full border border-gray-200 transition-all hover:scale-110", 
                            ((selectedModId && modifications.find(m => m.id === selectedModId)?.color === c) || (!selectedModId && selectedHighlighterColor === c)) ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                          )}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 w-full">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">Opacity</span>
                      <span className="text-[10px] font-bold text-blue-600">{Math.round((selectedModId ? (modifications.find(m => m.id === selectedModId)?.opacity || highlighterOpacity) : highlighterOpacity) * 100)}%</span>
                    </div>
                    <input 
                      type="range"
                      min="0.1"
                      max="0.9"
                      step="0.05"
                      value={selectedModId ? (modifications.find(m => m.id === selectedModId)?.opacity || highlighterOpacity) : highlighterOpacity}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setHighlighterOpacity(val);
                        if (selectedModId) {
                          updateModifications(modifications.map(m => m.id === selectedModId ? { ...m, opacity: val } : m));
                        }
                      }}
                      className="w-full"
                    />
                  </div>

                  <div className="flex flex-col gap-1 w-full">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider">Size</span>
                    <input 
                      type="number"
                      value={selectedModId ? (modifications.find(m => m.id === selectedModId)?.width || brushSize * 1.5) : brushSize * 1.5}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 2;
                        setBrushSize(val);
                        if (selectedModId) {
                          updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, width: val } : mod));
                        }
                      }}
                      className="w-full text-center py-1.5 rounded-lg border border-[#D2D2D7] text-xs outline-none focus:ring-1 focus:ring-blue-500"
                      min="1"
                      max="100"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Image Tool & Properties */}
            <div className="flex flex-col items-center gap-4 w-full">
              <ToolButton 
                active={tool === 'image'} 
                onClick={() => {
                  setSelectedModId(null);
                  setTool(tool === 'image' ? 'select' : 'image');
                }} 
                icon={<ImageIcon size={22} />} 
                label="Image" 
              />
              {(modifications.find(m => m.id === selectedModId)?.type === 'image') && (
                <div className="flex flex-col gap-3 w-full bg-[#F5F5F7] p-2 rounded-xl border border-[#D2D2D7]">
                  <div className="grid grid-cols-1 gap-2 w-full">
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider">W</span>
                      <input 
                        type="number"
                        value={Math.round(modifications.find(m => m.id === selectedModId)?.width ?? 100)}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          if (!isNaN(val)) {
                            setModifications(prev => prev.map(mod => mod.id === selectedModId ? { ...mod, width: val } : mod));
                          }
                        }}
                        className="w-full text-center py-1 rounded-lg border border-[#D2D2D7] text-[10px] focus:ring-1 focus:ring-blue-500 outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider">H</span>
                      <input 
                        type="number"
                        value={Math.round(modifications.find(m => m.id === selectedModId)?.height ?? 20)}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          if (!isNaN(val)) {
                            setModifications(prev => prev.map(mod => mod.id === selectedModId ? { ...mod, height: val } : mod));
                          }
                        }}
                        className="w-full text-center py-1 rounded-lg border border-[#D2D2D7] text-[10px] focus:ring-1 focus:ring-blue-500 outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Delete Selected (Sticky) */}
            {selectedModId && (
              <div className="w-full px-2 mt-auto">
                <button 
                  onClick={() => deleteModification(selectedModId)}
                  className="p-3 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl transition-all shadow-sm w-full flex items-center justify-center gap-2 font-medium text-[10px] uppercase tracking-wider"
                >
                  <Trash2 size={16} />
                  Delete
                </button>
              </div>
            )}

            <div className="flex flex-col items-center gap-4 py-8 w-full border-t border-[#D2D2D7] mt-4">
              <ToolButton 
                active={tool === 'select'} 
                onClick={() => setTool('select')} 
                icon={<ChevronRight size={22} className="rotate-[-45deg]" />} 
                label="Select" 
              />
              <div className="h-px w-10 bg-gray-200 my-2" />
              <div className="flex flex-col items-center gap-2">
                <button onClick={() => setScale(s => Math.min(3, s + 0.2))} className="p-2 hover:bg-[#F5F5F7] rounded-lg transition-colors" title="Zoom In">
                  <Plus size={20} />
                </button>
                <span className="text-[10px] font-bold text-[#86868B]">{Math.round(scale * 100)}%</span>
                <button onClick={() => setScale(s => Math.max(0.5, s - 0.2))} className="p-2 hover:bg-[#F5F5F7] rounded-lg transition-colors" title="Zoom Out">
                  <Minus size={20} />
                </button>
              </div>
            </div>
          </div>
        </aside>

        <section 
          className="flex-1 overflow-auto bg-[#E8E8ED] p-8 flex flex-col items-center relative"
          onMouseMove={(e) => setMousePos({ x: e.clientX, y: e.clientY })}
          onMouseEnter={() => setIsOverPage(true)}
          onMouseLeave={() => setIsOverPage(false)}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedModId(null);
              setTool('select');
            }
          }}
        >
          {tool === 'brush' && isOverPage && (
            <div 
              className="fixed pointer-events-none rounded-full border-2 border-white ring-1 ring-blue-600 bg-blue-500/10 z-[100] flex items-center justify-center opacity-80"
              style={{
                left: mousePos.x,
                top: mousePos.y,
                width: brushSize * scale,
                height: brushSize * scale,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <div className="w-1 h-1 bg-blue-600 rounded-full" />
            </div>
          )}
          {!file ? (
            <div className="w-full flex flex-col items-center justify-center gap-6">
              <div 
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  const uploadedFiles = Array.from(e.dataTransfer.files) as File[];
                  processUploadedFiles(uploadedFiles);
                }}
                className={cn(
                  "w-full max-w-2xl aspect-[3/4] bg-white rounded-3xl border-2 border-dashed flex flex-col items-center justify-center gap-6 cursor-pointer transition-all group relative",
                  isDragOver 
                    ? "border-blue-500 bg-blue-50/20 scale-[1.01] shadow-2xl" 
                    : "border-[#D2D2D7] hover:border-blue-500 hover:bg-blue-50/10"
                )}
              >
                {activeMainView === 'word-to-pdf' && (
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveMainView('pdf');
                    }}
                    className="absolute top-6 right-6 p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600 transition-all"
                  >
                    <X size={24} />
                  </button>
                )}
                <div className="w-20 h-20 bg-[#F5F5F7] rounded-2xl flex items-center justify-center text-[#86868B] group-hover:text-blue-600 group-hover:bg-blue-50 transition-all">
                  {activeMainView === 'word-to-pdf' ? <FileText size={40} /> : <Upload size={40} />}
                </div>
                <div className="text-center">
                  <h2 className="text-xl font-semibold mb-2">
                    {activeMainView === 'word-to-pdf' ? 'Drop your Word document here' : 
                     activeMainView === 'pdf-to-word' ? 'Drop your PDF here for conversion' : 
                     'Drop your PDF here'}
                  </h2>
                  <p className="text-[#86868B]">
                    {activeMainView === 'word-to-pdf' ? 'Or click to browse Word files' : 'Or click to browse from your computer'}
                  </p>
                </div>
              </div>

              {activeMainView === 'pdf-to-word' && (
                <div className="w-full max-w-2xl flex flex-col gap-4">
                  {/* Card 1: AI Layout Engine */}
                  <div className="w-full bg-white p-5 rounded-2xl border border-[#D2D2D7] shadow-sm flex items-center justify-between gap-6 pointer-events-auto">
                    <div className="flex-1 text-left">
                      <h4 className="text-sm font-semibold text-gray-900 mb-1 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                        AI-Powered Layout Preservation (Beta)
                      </h4>
                      <p className="text-xs text-[#86868B] leading-relaxed">
                        Deeply analyze PDF layouts, positions, styles, columns, and side-by-side elements via multi-modal AI. Fallbacks to lightning-fast local converter on model spikes.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUseAiEngine(!useAiEngine);
                      }}
                      className={cn(
                        "w-12 h-7 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 shrink-0",
                        useAiEngine ? "bg-blue-600 justify-end" : "bg-gray-300 justify-start"
                      )}
                      aria-label="Toggle AI Parser"
                    >
                      <motion.div 
                        layout 
                        className="w-5 h-5 bg-white rounded-full shadow-md" 
                      />
                    </button>
                  </div>

                  {/* Card 2: Visual Logo Preservation settings */}
                  <div className="w-full bg-white p-5 rounded-2xl border border-[#D2D2D7] shadow-sm flex flex-col gap-4 text-left pointer-events-auto">
                    <div className="flex items-center justify-between gap-6">
                      <div className="flex-1">
                        <h4 className="text-sm font-semibold text-gray-900 mb-1 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          Visual Logo & Colored Header Capture
                        </h4>
                        <p className="text-xs text-[#86868B] leading-relaxed">
                          Captures custom colored logos, styled text headers, and letterheads as sharp visual picture runs inside Word. This saves them from being flattened or misaligned.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreserveLogoAsImage(!preserveLogoAsImage);
                        }}
                        className={cn(
                          "w-12 h-7 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 shrink-0",
                          preserveLogoAsImage ? "bg-emerald-600 justify-end" : "bg-gray-300 justify-start"
                        )}
                        aria-label="Toggle Logo Capture"
                      >
                        <motion.div 
                          layout 
                          className="w-5 h-5 bg-white rounded-full shadow-md" 
                        />
                      </button>
                    </div>

                    {preserveLogoAsImage && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E8E8ED]">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-gray-700">Logo Bounding Box Height</label>
                          <select
                            value={logoCaptureHeight}
                            onChange={(e) => setLogoCaptureHeight(Number(e.target.value))}
                            className="text-xs bg-gray-50 border border-[#D2D2D7] rounded-xl p-2 font-sans text-gray-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          >
                            <option value={100}>Logo Slim (1.0 inch / 100 pt)</option>
                            <option value={140}>Logo Medium (1.4 inches / 140 pt - Recommended)</option>
                            <option value={180}>Logo Tall (1.8 inches / 180 pt)</option>
                            <option value={240}>Banner Graphic (2.4 inches / 240 pt)</option>
                          </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-gray-700">Target Pages for Logo</label>
                          <select
                            value={logoPageRange}
                            onChange={(e) => setLogoPageRange(e.target.value as 'first' | 'all')}
                            className="text-xs bg-gray-50 border border-[#D2D2D7] rounded-xl p-2 font-sans text-gray-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          >
                            <option value="first">First Page Only (Invoices / Letterheads)</option>
                            <option value="all">Every Single Page</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card 3: Intelligent OCR Character Recognition settings */}
                  <div className="w-full bg-white p-5 rounded-2xl border border-[#D2D2D7] shadow-sm flex flex-col gap-4 text-left pointer-events-auto">
                    <div className="flex items-center justify-between gap-6">
                      <div className="flex-1">
                        <h4 className="text-sm font-semibold text-gray-900 mb-1 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                          Intelligent OCR Character Recognition
                        </h4>
                        <p className="text-xs text-[#86868B] leading-relaxed">
                          Enables client-side character recognition on non-selectable, scanned or photographed PDF pages, outputting editable native text instead of static images.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setUseOcr(!useOcr);
                        }}
                        className={cn(
                          "w-12 h-7 flex items-center rounded-full p-1 cursor-pointer transition-all duration-300 shrink-0",
                          useOcr ? "bg-purple-600 justify-end" : "bg-gray-300 justify-start"
                        )}
                        aria-label="Toggle OCR"
                      >
                        <motion.div 
                          layout 
                          className="w-5 h-5 bg-white rounded-full shadow-md" 
                        />
                      </button>
                    </div>

                    {useOcr && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E8E8ED]">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-gray-700">Recognition Strategy</label>
                          <select
                            value={ocrMode}
                            onChange={(e) => setOcrMode(e.target.value as 'auto' | 'force')}
                            className="text-xs bg-gray-50 border border-[#D2D2D7] rounded-xl p-2 font-sans text-gray-700 focus:outline-none focus:ring-1 focus:ring-purple-500"
                          >
                            <option value="auto">Auto-detect scanned pages (Recommended)</option>
                            <option value="force">Force OCR on all pages (Scanned layout capture)</option>
                          </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-gray-700">Document Languages</label>
                          <select
                            value={ocrLanguage}
                            onChange={(e) => setOcrLanguage(e.target.value)}
                            className="text-xs bg-gray-50 border border-[#D2D2D7] rounded-xl p-2 font-sans text-gray-700 focus:outline-none focus:ring-1 focus:ring-purple-500"
                          >
                            <option value="eng">English (eng)</option>
                            <option value="spa">Spanish (spa)</option>
                            <option value="fra">French (fra)</option>
                            <option value="deu">German (deu)</option>
                            <option value="por">Portuguese (por)</option>
                            <option value="chi_sim">Chinese Simplified (chi_sim)</option>
                            <option value="jpn">Japanese (jpn)</option>
                            <option value="ara">Arabic (ara)</option>
                            <option value="ita">Italian (ita)</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="relative flex flex-col items-center gap-8">
              {/* Pagination */}
              <div className="sticky top-0 z-40 bg-white/90 backdrop-blur shadow-sm px-4 py-2 rounded-full flex items-center gap-4 border border-[#D2D2D7]">
                <button 
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="p-1 hover:bg-[#F5F5F7] rounded-full disabled:opacity-30"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="text-sm font-medium">
                  Page {currentPage} of {numPages}
                </span>
                <button 
                  disabled={currentPage === numPages}
                  onClick={() => setCurrentPage(p => Math.min(numPages, p + 1))}
                  className="p-1 hover:bg-[#F5F5F7] rounded-full disabled:opacity-30"
                >
                  <ChevronRight size={20} />
                </button>
              </div>

              {/* Page Canvas */}
              <div className="relative shadow-2xl rounded-sm overflow-hidden bg-white">
                <PdfPage 
                  pdfDoc={pdfDoc} 
                  pageNumber={currentPage} 
                  scale={scale} 
                  onPageMouseDown={handlePageMouseDown}
                  onPageMouseMove={handlePageMouseMove}
                  onPageMouseUp={handlePageMouseUp}
                  modifications={modifications.filter(m => m.pageIndex === currentPage - 1)}
                  onUpdateMod={(id, updates) => {
                    setModifications(modifications.map(m => m.id === id ? { ...m, ...updates } : m));
                  }}
                  onFinishUpdateMod={(id, updates) => {
                    updateModifications(modifications.map(m => m.id === id ? { ...m, ...updates } : m));
                  }}
                  onDeleteMod={deleteModification}
                  selectedModId={selectedModId}
                  onSelectMod={setSelectedModId}
                  onSetTool={setTool}
                  currentTool={tool}
                  isDrawing={isDrawing}
                />
              </div>
            </div>
          )}
        </section>

        {/* Right Sidebar - Bonus Features */}
        <aside className="w-64 bg-white border-left border-[#D2D2D7] p-6 hidden lg:flex flex-col gap-6">
          <h3 className="text-sm font-semibold text-[#86868B] uppercase tracking-wider">Quick Actions</h3>
          
          <div className="grid gap-3">
            <ActionButton 
              icon={<Pencil size={18} />} 
              label="Edit PDF" 
              onClick={() => {
                setFile(null);
                setPdfDoc(null);
                setModifications([]);
                setActiveMainView('pdf');
              }} 
            />
            <ActionButton icon={<Combine size={18} />} label="Merge PDFs" onClick={handleMergePdfs} />
            <ActionButton icon={<Scissors size={18} />} label="Split Pages" onClick={handleSplitPdf} />
            <ActionButton icon={<RotateCw size={18} />} label="Rotate PDF" onClick={handleRotatePdf} />
            <div className="h-px bg-[#D2D2D7] my-2" />
            <ActionButton icon={<Layers size={18} />} label="PDF to Word" onClick={handlePdfToWord} />
            <ActionButton 
              icon={<FileText size={18} />} 
              label="Word to PDF" 
              onClick={() => {
                if (file) {
                   fileInputRef.current?.click();
                } else {
                   setActiveMainView('word-to-pdf');
                }
              }} 
            />
            
            <div className="mt-1 p-3 bg-gray-50 rounded-2xl border border-[#E8E8ED] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-700">AI Layout Engine</span>
                <button
                  type="button"
                  onClick={() => setUseAiEngine(!useAiEngine)}
                  className={cn(
                    "w-9 h-5 flex items-center rounded-full p-0.5 cursor-pointer transition-all duration-300",
                    useAiEngine ? "bg-blue-600 justify-end" : "bg-gray-300 justify-start"
                  )}
                  aria-label="Toggle AI Layout Engine"
                >
                  <motion.div 
                    layout 
                    className="w-4 h-4 bg-white rounded-full shadow-sm" 
                  />
                </button>
              </div>
              <p className="text-[10px] text-[#86868B] leading-snug font-sans">
                {useAiEngine 
                  ? "Uses Gemini AI to preserve tables, spacing, and side-by-side structures."
                  : "Bypasses server queues. Standard flow converts instantly offline."}
              </p>
            </div>

            <div className="mt-1 p-3 bg-gray-50 rounded-2xl border border-[#E8E8ED] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-700 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Preserve Logo Image
                </span>
                <button
                  type="button"
                  onClick={() => setPreserveLogoAsImage(!preserveLogoAsImage)}
                  className={cn(
                    "w-9 h-5 flex items-center rounded-full p-0.5 cursor-pointer transition-all duration-300",
                    preserveLogoAsImage ? "bg-emerald-600 justify-end" : "bg-gray-300 justify-start"
                  )}
                  aria-label="Toggle Logo Preservation"
                >
                  <motion.div 
                    layout 
                    className="w-4 h-4 bg-white rounded-full shadow-sm" 
                  />
                </button>
              </div>

              {preserveLogoAsImage && (
                <div className="flex flex-col gap-2 border-t border-[#E8E8ED] pt-2">
                  <div className="flex flex-col gap-0.5">
                    <label className="text-[9px] uppercase font-bold text-gray-400 tracking-wider">Logo Height</label>
                    <select
                      value={logoCaptureHeight}
                      onChange={(e) => setLogoCaptureHeight(Number(e.target.value))}
                      className="text-[10px] bg-white border border-[#D2D2D7] rounded-lg p-1 font-sans text-gray-600 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value={100}>Slim (1.0 in / 100 pt)</option>
                      <option value={140}>Medium (1.4 in / 140 pt)</option>
                      <option value={180}>Tall (1.8 in / 180 pt)</option>
                      <option value={240}>Banner (2.4 in / 240 pt)</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <label className="text-[9px] uppercase font-bold text-gray-400 tracking-wider">Page Range</label>
                    <select
                      value={logoPageRange}
                      onChange={(e) => setLogoPageRange(e.target.value as 'first' | 'all')}
                      className="text-[10px] bg-white border border-[#D2D2D7] rounded-lg p-1 font-sans text-gray-600 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="first">First Page Only</option>
                      <option value="all">Every Single Page</option>
                    </select>
                  </div>
                </div>
              )}
              <p className="text-[10px] text-[#86868B] leading-snug font-sans">
                Captures colorful visual logos/headers inside the Word document.
              </p>
            </div>

            <div className="mt-1 p-3 bg-gray-50 rounded-2xl border border-[#E8E8ED] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-700 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />
                  Intelligent OCR Scan
                </span>
                <button
                  type="button"
                  onClick={() => setUseOcr(!useOcr)}
                  className={cn(
                    "w-9 h-5 flex items-center rounded-full p-0.5 cursor-pointer transition-all duration-300",
                    useOcr ? "bg-purple-600 justify-end" : "bg-gray-300 justify-start"
                  )}
                  aria-label="Toggle OCR Scan"
                >
                  <motion.div 
                    layout 
                    className="w-4 h-4 bg-white rounded-full shadow-sm" 
                  />
                </button>
              </div>

              {useOcr && (
                <div className="flex flex-col gap-2 border-t border-[#E8E8ED] pt-2">
                  <div className="flex flex-col gap-0.5">
                    <label className="text-[9px] uppercase font-bold text-gray-400 tracking-wider">Strategy</label>
                    <select
                      value={ocrMode}
                      onChange={(e) => setOcrMode(e.target.value as 'auto' | 'force')}
                      className="text-[10px] bg-white border border-[#D2D2D7] rounded-lg p-1 font-sans text-gray-600 focus:outline-none focus:ring-1 focus:ring-purple-500"
                    >
                      <option value="auto">Auto-detect Scanned</option>
                      <option value="force">Force OCR All Pages</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <label className="text-[9px] uppercase font-bold text-gray-400 tracking-wider">Language</label>
                    <select
                      value={ocrLanguage}
                      onChange={(e) => setOcrLanguage(e.target.value)}
                      className="text-[10px] bg-white border border-[#D2D2D7] rounded-lg p-1 font-sans text-gray-600 focus:outline-none focus:ring-1 focus:ring-purple-500"
                    >
                      <option value="eng">English (eng)</option>
                      <option value="spa">Spanish (spa)</option>
                      <option value="fra">French (fra)</option>
                      <option value="deu">German (deu)</option>
                      <option value="por">Portuguese (por)</option>
                      <option value="chi_sim">Chinese (chi_sim)</option>
                      <option value="jpn">Japanese (jpn)</option>
                      <option value="ara">Arabic (ara)</option>
                      <option value="ita">Italian (ita)</option>
                    </select>
                  </div>
                </div>
              )}
              <p className="text-[10px] text-[#86868B] leading-snug font-sans">
                Character recognition for non-selectable text or photos.
              </p>
            </div>
          </div>

          <div className="mt-auto p-4 bg-blue-50 rounded-2xl border border-blue-100">
            <p className="text-xs text-blue-800 font-medium leading-relaxed">
              Tip: Click anywhere on the page to insert text or images when the tool is active.
            </p>
          </div>
        </aside>
      </main>

      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileUpload} 
        accept="application/pdf,.docx" 
        className="hidden" 
      />
    </div>
  );
}

function ToolButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button 
      onClick={onClick}
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        "flex flex-col items-center gap-1 group transition-all",
        active ? "text-blue-600" : "text-[#86868B] hover:text-[#1D1D1F]"
      )}
    >
      <div className={cn(
        "w-12 h-12 rounded-xl flex items-center justify-center transition-all",
        active ? "bg-blue-50 shadow-inner" : "bg-transparent group-hover:bg-[#F5F5F7]"
      )}>
        {icon}
      </div>
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  );
}

function ActionButton({ icon, label, onClick }: { icon: React.ReactNode, label: string, onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 w-full p-3 rounded-xl hover:bg-[#F5F5F7] transition-all text-sm font-medium text-[#424245]">
      <div className="text-blue-600">{icon}</div>
      {label}
    </button>
  );
}

function PdfPage({ 
  pdfDoc, 
  pageNumber, 
  scale, 
  onPageMouseDown,
  onPageMouseMove,
  onPageMouseUp,
  modifications,
  onUpdateMod,
  onFinishUpdateMod,
  onDeleteMod,
  selectedModId,
  onSelectMod,
  onSetTool,
  currentTool,
  isDrawing
}: { 
  pdfDoc: pdfjsLib.PDFDocumentProxy | null, 
  pageNumber: number, 
  scale: number,
  onPageMouseDown: (e: React.MouseEvent<HTMLDivElement>) => void,
  onPageMouseMove: (e: React.MouseEvent<HTMLDivElement>) => void,
  onPageMouseUp: () => void,
  modifications: PDFModification[],
  onUpdateMod: (id: string, updates: Partial<PDFModification>) => void,
  onFinishUpdateMod?: (id: string, updates: Partial<PDFModification>) => void,
  onDeleteMod: (id: string) => void,
  selectedModId: string | null,
  onSelectMod: (id: string | null) => void,
  onSetTool?: (tool: any) => void,
  currentTool?: Tool,
  isDrawing?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  useEffect(() => {
    let renderTask: any = null;

    const renderPage = async () => {
      if (!pdfDoc || pageNumber < 1 || pageNumber > pdfDoc.numPages) return;
      
      try {
        const page = await pdfDoc.getPage(pageNumber);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.height = viewport.height;
        canvas.width = viewport.width;
        setDimensions({ width: viewport.width, height: viewport.height });

        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        };
        
        if (renderTask) {
          renderTask.cancel();
        }

        renderTask = page.render(renderContext);
        await renderTask.promise;
      } catch (err: any) {
        if (err && err.name !== 'RenderingCancelledException') {
          console.error('PDF Render Error:', err);
        }
      }
    };

    renderPage();

    return () => {
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div 
      className="relative cursor-crosshair" 
      onMouseDown={onPageMouseDown}
      onMouseMove={onPageMouseMove}
      onMouseUp={onPageMouseUp}
      style={{ width: dimensions.width, height: dimensions.height }}
    >
      <canvas ref={canvasRef} className="block" />
      
      {/* Modifications Layer */}
      <div className="absolute inset-0 pointer-events-none">
        {modifications.map((mod) => (
          <ModificationItem 
            key={mod.id} 
            mod={mod} 
            scale={scale} 
            onUpdate={(updates) => onUpdateMod(mod.id, updates)}
            onFinishUpdate={(updates) => onFinishUpdateMod?.(mod.id, updates)}
            onDelete={() => onDeleteMod(mod.id)}
            isSelected={selectedModId === mod.id}
            onSelect={onSelectMod}
            onSetTool={onSetTool}
            currentTool={currentTool}
            appIsDrawing={isDrawing}
          />
        ))}
      </div>
    </div>
  );
}

function ModificationItem({ 
  mod, 
  scale, 
  onUpdate, 
  onFinishUpdate,
  onDelete,
  isSelected,
  onSelect,
  onSetTool,
  currentTool,
  appIsDrawing
}: { 
  mod: PDFModification, 
  scale: number,
  onUpdate: (updates: Partial<PDFModification>) => void,
  onFinishUpdate?: (updates: Partial<PDFModification>) => void,
  onDelete: () => void,
  isSelected: boolean,
  onSelect: (id: string | null) => void,
  onSetTool?: (tool: any) => void,
  currentTool?: Tool,
  appIsDrawing?: boolean,
  key?: string
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [resizeDir, setResizeDir] = useState<string | null>(null);
  const [isRotating, setIsRotating] = useState(false);
  const [movingPoint, setMovingPoint] = useState<'start' | 'end' | null>(null);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0, modX: 0, modY: 0, modW: 0, modH: 0, modRot: 0, modSX: 0, modSY: 0, modEX: 0, modEY: 0 });
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isSelected && mod.type === 'text' && textareaRef.current && !isFocused) {
      textareaRef.current.focus();
      setIsFocused(true);
    }
    if (!isSelected) {
      setIsFocused(false);
    }
  }, [isSelected, mod.type, isFocused]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(mod.id);
    if (currentTool !== 'whiteout' && currentTool !== 'brush') {
      onSetTool?.('select');
    }
    setIsDragging(true);
    setDragStart({ 
      x: e.clientX, 
      y: e.clientY, 
      modX: mod.x, 
      modY: mod.y,
      modW: mod.width || (mod.type === 'text' ? 150 : 100),
      modH: mod.height || (mod.type === 'text' ? 30 : 20),
      modRot: mod.rotation || 0,
      modSX: mod.startX || 0,
      modSY: mod.startY || 0,
      modEX: mod.endX || 0,
      modEY: mod.endY || 0,
    });
  };

  const handleResizeStart = (e: React.MouseEvent, dir: string) => {
    e.stopPropagation();
    onSelect(mod.id);
    if (currentTool !== 'whiteout' && currentTool !== 'brush') {
      onSetTool?.('select');
    }
    setResizeDir(dir);
    setDragStart({ 
      x: e.clientX, 
      y: e.clientY, 
      modX: mod.x, 
      modY: mod.y,
      modW: mod.width || (mod.type === 'text' ? 150 : 100),
      modH: mod.height || (mod.type === 'text' ? 30 : 20),
      modRot: mod.rotation || 0,
      modSX: mod.startX || 0,
      modSY: mod.startY || 0,
      modEX: mod.endX || 0,
      modEY: mod.endY || 0,
    });
  };

  const handlePointDragStart = (e: React.MouseEvent, type: 'start' | 'end') => {
    e.stopPropagation();
    onSelect(mod.id);
    setMovingPoint(type);
    setDragStart({ 
      x: e.clientX, 
      y: e.clientY, 
      modX: mod.x, 
      modY: mod.y,
      modW: mod.width,
      modH: mod.height,
      modRot: mod.rotation || 0,
      modSX: mod.startX || 0,
      modSY: mod.startY || 0,
      modEX: mod.endX || 0,
      modEY: mod.endY || 0,
    });
  };

  const handleRotateStart = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(mod.id);
    setIsRotating(true);
    
    // Calculate center of element
    const rect = e.currentTarget.parentElement?.getBoundingClientRect();
    if (rect) {
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      setDragStart(prev => ({ ...prev, x: centerX, y: centerY, modRot: mod.rotation || 0 }));
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(mod.id);
    if (currentTool !== 'whiteout' && currentTool !== 'brush') {
      onSetTool?.('select');
    }
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const dx = (e.clientX - dragStart.x) / scale;
        const dy = (e.clientY - dragStart.y) / scale;
        onUpdate({
          x: dragStart.modX + dx,
          y: dragStart.modY + dy
        });
      } else if (resizeDir) {
        const dx = (e.clientX - dragStart.x) / scale;
        const dy = (e.clientY - dragStart.y) / scale;
        
        let newX = mod.x;
        let newY = mod.y;
        let newW = mod.width || (mod.type === 'text' ? 150 : 100);
        let newH = mod.height || (mod.type === 'text' ? 30 : 20);

        if (resizeDir.includes('e')) newW = Math.max(2, dragStart.modW + dx);
        if (resizeDir.includes('s')) newH = Math.max(2, dragStart.modH + dy);
        if (resizeDir.includes('w')) {
          const possibleW = Math.max(2, dragStart.modW - dx);
          newX = dragStart.modX + (dragStart.modW - possibleW);
          newW = possibleW;
        }
        if (resizeDir.includes('n')) {
          const possibleH = Math.max(2, dragStart.modH - dy);
          newY = dragStart.modY + (dragStart.modH - possibleH);
          newH = possibleH;
        }

        onUpdate({ x: newX, y: newY, width: newW, height: newH });
      } else if (isRotating) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        // Add 90 because the handle is at the top
        onUpdate({ rotation: (angle + 90) % 360 });
      } else if (movingPoint) {
        const dx = (e.clientX - dragStart.x) / scale;
        const dy = (e.clientY - dragStart.y) / scale;
        
        let newSX = dragStart.modSX;
        let newSY = dragStart.modSY;
        let newEX = dragStart.modEX;
        let newEY = dragStart.modEY;

        if (movingPoint === 'start') {
          newSX += dx;
          newSY += dy;
        } else {
          newEX += dx;
          newEY += dy;
        }

        // Snapping for manual adjustments
        const threshold = 10;
        if (!e.shiftKey) {
          if (Math.abs(newSX - newEX) < threshold) newSX = newEX;
          if (Math.abs(newSY - newEY) < threshold) newSY = newEY;
        }

        onUpdate({ 
          startX: newSX, 
          startY: newSY, 
          endX: newEX, 
          endY: newEY,
          x: Math.min(newSX, newEX),
          y: Math.min(newSY, newEY),
          width: Math.abs(newSX - newEX),
          height: Math.abs(newSY - newEY)
        });
      }
    };

    const handleMouseUp = () => {
      if (isDragging || resizeDir || isRotating || movingPoint) {
        onFinishUpdate?.({});
      }
      setIsDragging(false);
      setResizeDir(null);
      setIsRotating(false);
      setMovingPoint(null);
    };

    if (isDragging || resizeDir || isRotating || movingPoint) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, resizeDir, isRotating, movingPoint, dragStart, scale, onUpdate, mod.x, mod.y, mod.width, mod.height, mod.type, mod.rotation, mod.startX, mod.startY, mod.endX, mod.endY]);

  const style: React.CSSProperties = {
    position: 'absolute',
    left: mod.x * scale,
    top: mod.y * scale,
    pointerEvents: 'auto',
    cursor: isDragging ? 'grabbing' : 'grab',
    border: isSelected ? '2px solid #2563eb' : '1px solid transparent',
    zIndex: isSelected ? 50 : 10,
    width: (mod.width || (mod.type === 'text' ? 150 : 100)) * scale,
    height: (mod.height || (mod.type === 'text' ? 30 : 20)) * scale,
    transform: `rotate(${mod.rotation || 0}deg)`,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    boxSizing: 'border-box',
  };

  const ResizeHandle = ({ dir }: { dir: string }) => {
    if (!isSelected) return null;
    const posClasses: Record<string, string> = {
      nw: "-top-1.5 -left-1.5 cursor-nw-resize",
      ne: "-top-1.5 -right-1.5 cursor-ne-resize",
      sw: "-bottom-1.5 -left-1.5 cursor-sw-resize",
      se: "-bottom-1.5 -right-1.5 cursor-se-resize",
    };
    return (
      <div 
        onMouseDown={(e) => handleResizeStart(e, dir)}
        className={cn(
          "absolute w-3 h-3 bg-white border-2 border-blue-600 rounded-full z-[60]",
          posClasses[dir]
        )}
      />
    );
  };

  const RotateHandle = () => {
    if (!isSelected) return null;
    return (
      <div 
        onMouseDown={handleRotateStart}
        className="absolute -top-8 left-1/2 -translate-x-1/2 w-4 h-4 bg-white border-2 border-green-600 rounded-full cursor-alias z-[60] flex items-center justify-center group"
      >
        <RotateCw size={10} className="text-green-600" />
        <div className="absolute top-4 left-1/2 -translate-x-1/2 w-0.5 h-4 bg-green-600" />
      </div>
    );
  };

  const PointHandle = ({ type, x, y }: { type: 'start' | 'end', x: number, y: number }) => {
    if (!isSelected) return null;
    return (
      <div 
        onMouseDown={(e) => handlePointDragStart(e, type)}
        className="absolute w-4 h-4 bg-white border-2 border-blue-600 rounded-full z-[70] -translate-x-1/2 -translate-y-1/2 cursor-crosshair flex items-center justify-center"
        style={{ left: x, top: y }}
        title={type === 'start' ? 'Arrow Start' : 'Arrow Tip'}
      >
        <div className="w-1.5 h-1.5 bg-blue-600 rounded-full" />
      </div>
    );
  };

  if (mod.type === 'text') {
    return (
      <div 
        style={{
          ...style,
          backgroundColor: mod.backgroundColor === 'transparent' ? 'transparent' : (mod.backgroundColor || 'white'),
          borderRadius: mod.shape === 'circle' ? '50%' : '0',
        }} 
        onMouseDown={handleMouseDown}
        onClick={handleClick} 
        className="group hover:border-blue-200 transition-colors"
      >
        <div className="relative w-full h-full flex items-center px-1">
          <textarea 
            ref={textareaRef}
            value={mod.content}
            onChange={(e) => onUpdate({ content: e.target.value })}
            onMouseDown={(e) => { e.stopPropagation(); onSelect(mod.id); }}
            onClick={(e) => { e.stopPropagation(); onSelect(mod.id); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onFinishUpdate?.({});
                onSelect(null);
                onSetTool?.('select');
              }
            }}
            onBlur={() => {
              if (isSelected) {
                onFinishUpdate?.({});
                onSelect(null);
              }
            }}
            className="bg-transparent border-none outline-none focus:ring-0 p-1 w-full h-full text-center resize-none overflow-hidden"
            style={{ 
              fontSize: (mod.fontSize || 12) * scale, 
              color: mod.color,
              lineHeight: 1.2,
              fontWeight: mod.bold ? 'bold' : 'normal',
              fontStyle: mod.italic ? 'italic' : 'normal',
              fontFamily: mod.fontFamily === 'Courier' ? 'monospace' : 
                          mod.fontFamily === 'Times-Roman' ? 'serif' : 
                          mod.fontFamily === 'Arial' ? 'Arial, sans-serif' :
                          mod.fontFamily === 'Georgia' ? 'Georgia, serif' :
                          mod.fontFamily === 'Verdana' ? 'Verdana, sans-serif' :
                          mod.fontFamily === 'Trebuchet MS' ? '"Trebuchet MS", sans-serif' :
                          'sans-serif',
            }}
          />
          {isSelected && (
            <button 
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
              onMouseDown={(e) => e.preventDefault()}
              className="absolute -top-10 left-1/2 -translate-x-1/2 bg-red-500 text-white p-1.5 rounded-full shadow-lg hover:bg-red-600 transition-all z-[70]"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
        <ResizeHandle dir="nw" />
        <ResizeHandle dir="ne" />
        <ResizeHandle dir="sw" />
        <ResizeHandle dir="se" />
        <RotateHandle />
      </div>
    );
  }

  if (mod.type === 'whiteout' || mod.type === 'shape') {
    const isArrow = mod.shape === 'arrow';
    return (
      <div 
        tabIndex={0}
        style={{ 
          ...style, 
          backgroundColor: mod.type === 'whiteout' ? (mod.color || 'white') : (isArrow ? 'transparent' : (mod.backgroundColor || 'transparent')),
          border: mod.type === 'shape' && !isArrow ? `2px solid ${mod.color || '#000000'}` : (isSelected ? '1px dashed #2563eb' : 'none'),
          outline: 'none',
          borderRadius: mod.shape === 'circle' ? '50%' : '0',
          overflow: 'visible',
          pointerEvents: (currentTool !== 'select' && !isSelected && !appIsDrawing) ? 'none' : 'auto'
        }} 
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            onFinishUpdate?.({});
            onSelect(null);
            // Don't switch to select if we have a drawing tool active
            const isDrawingTool = ['draw', 'text', 'whiteout', 'brush', 'highlighter'].includes(currentTool || 'select');
            if (!isDrawingTool) {
              onSetTool?.('select');
            }
          } else if (e.key === 'Delete' || e.key === 'Backspace') {
            onDelete();
            onSetTool?.('select');
          }
        }}
        className={cn("group transition-colors cursor-move", isSelected ? "" : (isArrow ? "hover:border-blue-300 hover:border-dashed" : "hover:border-blue-200"))}
      >
        {isArrow && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
            {(() => {
              const hasPoints = mod.startX !== undefined;
              
              const x1 = hasPoints ? (mod.startX - mod.x) * scale : (mod.isFlippedX ? mod.width * scale : 0);
              const y1 = hasPoints ? (mod.startY - mod.y) * scale : (mod.isFlippedY ? mod.height * scale : 0);
              const x2 = hasPoints ? (mod.endX - mod.x) * scale : (mod.isFlippedX ? 0 : mod.width * scale);
              const y2 = hasPoints ? (mod.endY - mod.y) * scale : (mod.isFlippedY ? 0 : mod.height * scale);

              const dx = x2 - x1;
              const dy = y2 - y1;
              const angle = Math.atan2(dy, dx);
              const headLen = 14; 
              const headAngle = Math.PI / 8;

              const p1 = { x: x2, y: y2 };
              const p2 = { 
                x: x2 - headLen * Math.cos(angle - headAngle), 
                y: y2 - headLen * Math.sin(angle - headAngle) 
              };
              const p3 = { 
                x: x2 - headLen * Math.cos(angle + headAngle), 
                y: y2 - headLen * Math.sin(angle + headAngle) 
              };

              return (
                <g>
                  <line 
                    x1={x1} y1={y1} 
                    x2={x2} y2={y2} 
                    stroke={mod.color || '#000000'} 
                    strokeWidth={2} 
                    strokeLinecap="round"
                  />
                  <path 
                    d={`M ${p1.x} ${p1.y} L ${p2.x} ${p2.y} L ${p3.x} ${p3.y} Z`} 
                    fill={mod.color || '#000000'} 
                  />
                  {isSelected && hasPoints && (
                    <>
                      <foreignObject x={x1 - 15} y={y1 - 15} width="30" height="30" className="overflow-visible pointer-events-auto">
                         <PointHandle type="start" x={15} y={15} />
                      </foreignObject>
                      <foreignObject x={x2 - 15} y={y2 - 15} width="30" height="30" className="overflow-visible pointer-events-auto">
                         <PointHandle type="end" x={15} y={15} />
                      </foreignObject>
                    </>
                  )}
                </g>
              );
            })()}
          </svg>
        )}
        {isSelected && (
          <button 
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            onMouseDown={(e) => e.preventDefault()}
            className="absolute -top-10 left-1/2 -translate-x-1/2 bg-red-500 text-white p-1.5 rounded-full shadow-lg hover:bg-red-600 transition-all z-[70]"
          >
            <Trash2 size={14} />
          </button>
        )}
        {isSelected && !isArrow && (
          <>
            <ResizeHandle dir="nw" />
            <ResizeHandle dir="ne" />
            <ResizeHandle dir="sw" />
            <ResizeHandle dir="se" />
          </>
        )}
        {isSelected && <RotateHandle />}
      </div>
    );
  }

  if (mod.type === 'brush' || mod.type === 'highlighter') {
    return (
      <div 
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: '100%',
          height: '100%',
          pointerEvents: isSelected ? 'auto' : 'none',
          zIndex: isSelected ? 50 : 10,
        }}
        onClick={handleClick}
      >
        <svg 
          style={{ width: '100%', height: '100%', overflow: 'visible' }}
        >
          <polyline
            points={mod.points?.map(p => `${p.x * scale},${p.y * scale}`).join(' ')}
            fill="none"
            stroke={mod.color || (mod.type === 'highlighter' ? '#FFFF00' : 'white')}
            strokeWidth={(mod.width || (mod.type === 'highlighter' ? 15 : 10)) * scale}
            strokeOpacity={mod.opacity !== undefined ? mod.opacity : 1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {isSelected && (
          <button 
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            onMouseDown={(e) => e.preventDefault()}
            className="absolute bg-red-500 text-white p-1.5 rounded-full shadow-lg hover:bg-red-600 transition-all z-[70]"
            style={{ 
              left: (mod.points?.[0].x || 0) * scale, 
              top: ((mod.points?.[0].y || 0) * scale) - 30 
            }}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    );
  }

  if (mod.type === 'image' && mod.dataUrl) {
    return (
      <div 
        style={style} 
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        className="group hover:border-blue-200 transition-colors"
      >
        <img 
          src={mod.dataUrl} 
          alt="User modification" 
          className="w-full h-full object-contain pointer-events-none"
          referrerPolicy="no-referrer"
        />
        {isSelected && (
          <button 
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            onMouseDown={(e) => e.preventDefault()}
            className="absolute -top-10 left-1/2 -translate-x-1/2 bg-red-500 text-white p-1.5 rounded-full shadow-lg hover:bg-red-600 transition-all z-[70]"
          >
            <Trash2 size={14} />
          </button>
        )}
        <ResizeHandle dir="nw" />
        <ResizeHandle dir="ne" />
        <ResizeHandle dir="sw" />
        <ResizeHandle dir="se" />
        <RotateHandle />
      </div>
    );
  }

  return null;
}
