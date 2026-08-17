import { saveAs } from 'file-saver';
import Tesseract from 'tesseract.js';
import type { PDFDocumentProxy } from './pdfjsSetup';
import type { ConversionPhase } from '../types/pdf';
import { shouldCaptureLogoFromPixels } from './pdfToWordLayout';

export interface PdfToWordCallbacks {
  setIsConverting: (value: boolean) => void;
  setPhase: (phase: ConversionPhase) => void;
  setProgress: (value: number) => void;
  setMessage: (message: string) => void;
}

export async function convertPdfToWord(
  docToConvert: PDFDocumentProxy,
  originalName: string,
  callbacks: PdfToWordCallbacks,
): Promise<void> {
  callbacks.setIsConverting(true);
  callbacks.setPhase('parsing');
  callbacks.setProgress(5);
  callbacks.setMessage('Preparing document pages...');

  try {
    callbacks.setProgress(10);
    callbacks.setMessage('Starting PDF to Word conversion...');
    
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

    const LOGO_CAPTURE_HEIGHT = 140;
    const OCR_LANGUAGE = 'eng';

    const getPageTopRegionImageRef = async (
      page: any,
      limitHeight: number,
      textItems: any[],
      pageHeight: number,
    ): Promise<ArrayBuffer | null> => {
      try {
        const scaleMultiplier = 2.0;
        const viewport2x = page.getViewport({ scale: scaleMultiplier });

        const canvas = document.createElement('canvas');
        canvas.width = viewport2x.width;
        canvas.height = viewport2x.height;
        const context = canvas.getContext('2d');
        if (!context) return null;

        context.fillStyle = '#FFFFFF';
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: context, viewport: viewport2x, canvas }).promise;

        const croppedCanvas = document.createElement('canvas');
        croppedCanvas.width = viewport2x.width;
        const cropHeight = Math.min(viewport2x.height, Math.round(limitHeight * scaleMultiplier));
        croppedCanvas.height = cropHeight;

        const croppedContext = croppedCanvas.getContext('2d');
        if (!croppedContext) return null;

        croppedContext.drawImage(
          canvas,
          0, 0, canvas.width, cropHeight,
          0, 0, croppedCanvas.width, cropHeight,
        );

        const topTextItemCount = textItems.filter((item: any) => {
          if (!item?.transform || !item.str?.trim()) return false;
          return item.transform[5] > pageHeight - limitHeight;
        }).length;

        const imageData = croppedContext.getImageData(0, 0, croppedCanvas.width, croppedCanvas.height);
        if (!shouldCaptureLogoFromPixels(imageData, topTextItemCount)) {
          return null;
        }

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
        console.error('Failed to crop layout header:', e);
        return null;
      }
    };

    let logoCapturedOnPage1 = false;

    callbacks.setMessage('Preserving tables, headings & editable text...');

    for (let i = 1; i <= totalPages; i++) {
        const percentage = Math.round(20 + (i / totalPages) * 65);
        callbacks.setProgress(percentage);
    
        const page = await docToConvert.getPage(i);
        const pageViewport = page.getViewport({ scale: 1.0 });
    
        const textContent = await page.getTextContent();
        const items = textContent.items as any[];
    
        const pageChildren: any[] = [];
    
        const shouldRunOcr = items.length === 0;
        let ocrText = '';
        let isOcrApplied = false;
    
        if (shouldRunOcr) {
          callbacks.setMessage(`Running high-precision OCR on Page ${i}/${totalPages}...`);
          try {
            const viewport2x = page.getViewport({ scale: 2.0 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport2x.width;
            canvas.height = viewport2x.height;
            const context = canvas.getContext('2d');
            if (context) {
              context.fillStyle = '#FFFFFF';
              context.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: context, viewport: viewport2x, canvas }).promise;
    
              const imgUrl = canvas.toDataURL('image/jpeg', 0.90);
              
              // We race Tesseract.recognize with an 8-second timeout to prevent getting stuck
              const ocrPromise = Tesseract.recognize(
                imgUrl,
                  OCR_LANGUAGE,
                { 
                  logger: m => {
                    if (m && m.status === 'recognizing text') {
                      const percent = Math.round(m.progress * 100);
                      callbacks.setMessage(`Page ${i}/${totalPages}: OCR scanning... ${percent}%`);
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
          // Document logo header if visual content detected on page 1
          if (i === 1) {
            const logoBytes = await getPageTopRegionImageRef(
              page,
              LOGO_CAPTURE_HEIGHT,
              items,
              pageViewport.height,
            );
            if (logoBytes) {
              logoCapturedOnPage1 = true;
              pageChildren.push(
                new Paragraph({
                  alignment: 'center',
                  spacing: { before: 0, after: 120 },
                  children: [
                    new ImageRun({
                      data: logoBytes,
                      transformation: {
                        width: pageViewport.width,
                        height: LOGO_CAPTURE_HEIGHT,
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
            await page.render({ canvasContext: context, viewport: viewport2x, canvas }).promise;
    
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
          // First, extract visual logo/header on page 1 only when it looks like a graphic
          if (i === 1) {
            const logoBytes = await getPageTopRegionImageRef(
              page,
              LOGO_CAPTURE_HEIGHT,
              items,
              pageViewport.height,
            );
            if (logoBytes) {
              logoCapturedOnPage1 = true;
              pageChildren.push(
                new Paragraph({
                  alignment: 'center',
                  spacing: { before: 0, after: 120 },
                  children: [
                    new ImageRun({
                      data: logoBytes,
                      transformation: {
                        width: pageViewport.width,
                        height: LOGO_CAPTURE_HEIGHT,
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
    
            // Skip text inside captured logo band to avoid duplicates
            if (i === 1 && logoCapturedOnPage1) {
              if (itemY > pageViewport.height - LOGO_CAPTURE_HEIGHT) {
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

          // Group parsedLines into editable blocks (Table or Paragraphs) — pre-Phase-1 logic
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
    
    callbacks.setPhase('structuring');
    callbacks.setProgress(90);
    callbacks.setMessage('Composing final layout preservation layers...');
    
    const doc = new Document({
      sections: sections,
    });
    
    callbacks.setPhase('generating');
    callbacks.setProgress(95);
    callbacks.setMessage('Compiling Microsoft Word file binary...');
    
    const blob = await Packer.toBlob(doc);
    
    callbacks.setPhase('done');
    callbacks.setProgress(100);
    callbacks.setMessage('Conversion complete! Fully editable tables, orientations, and fonts converted. Downloading...');
    
    const wordTitle = `${originalName.replace(/\.pdf$/i, '')}.docx`;
    saveAs(blob, wordTitle);
    
    setTimeout(() => {
      callbacks.setIsConverting(false);
      callbacks.setPhase('idle');
    }, 1500);
  } catch (error) {
    console.error('High fidelity PDF to Word Conversion Engine failure:', error);
    alert(`Conversion Failed: ${error instanceof Error ? error.message : 'An error occurred during layout preservation'}`);
    callbacks.setIsConverting(false);
    callbacks.setPhase('idle');
  }
}

