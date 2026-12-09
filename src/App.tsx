/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload, Download, Type, Image as ImageIcon, Eraser, Plus, Minus,
  ChevronLeft, ChevronRight, Trash2, FileText, Layers, RotateCw,
  Scissors, Combine, X, Pencil, Bold, Italic, Undo2, Redo2, FilePlus,
  Type as TypeIcon, Brush, Circle, Square, ArrowRight, Highlighter, Ellipsis,
} from 'lucide-react';
import { cn, normalizePdfFontFamily } from './lib/utils';
import { pdfjsLib } from './lib/pdfjsSetup';
import { convertPdfToWord } from './lib/pdfToWord';
import {
  PDF_TO_WORD_MAX_PAGES,
  checkPdfToWordFileSize,
  checkPdfToWordPageCount,
  formatFileSizeMb,
  type PdfToWordLimitHit,
} from './lib/pdfToWordLimits';
import { convertWordToPdf } from './lib/wordToPdf';
import { buildEditedPdfBytes, exportEditedPdf } from './lib/pdfExport';
import { mergePdfs, splitPdf, rotatePdf } from './lib/pdfOperations';
import { ToolButton } from './components/ToolButton';
import { ActionButton } from './components/ActionButton';
import { PdfPage } from './components/PdfPage';
import { InfoPageView, InfoFooterLinks, type InfoPageId } from './components/InfoPages';
import { SeoPageLayout } from './components/SeoPageLayout';
import { BlogIndexPage } from './components/BlogIndex';
import { NotFoundPage } from './components/NotFoundPage';
import { HomeSeoIntro } from './components/HomeSeoIntro';
import { AdSlot } from './components/AdSlot';
import { CookieConsent } from './components/CookieConsent';
import { hasAnalyticsConsent } from './lib/cookieConsent';
import { trackPageView } from './lib/analytics';
import { applyDocumentMeta } from './lib/seo';
import {
  metaForRoute,
  parseToolQuery,
  resolveRoute,
  type AppRoute,
} from './lib/routes';
import type { CtaAction } from './content/seoPages';
import type { PDFModification, PdfToWordMode, Tool } from './types/pdf';

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? resolveRoute(window.location.pathname) : { kind: 'home' },
  );
  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.5);
  const [tool, setTool] = useState<Tool>('select');
  const [selectedColor, setSelectedColor] = useState('#000000');
  const [selectedDrawColor, setSelectedDrawColor] = useState('#FF3B30');
  const [selectedBrushColor, setSelectedBrushColor] = useState('#000000');
  const [selectedHighlighterColor, setSelectedHighlighterColor] = useState('#FFFF00');
  const [modifications, setModifications] = useState<PDFModification[]>([]);
  const [history, setHistory] = useState<PDFModification[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyIndexRef = useRef(historyIndex);
  const modificationsRef = useRef<PDFModification[]>(modifications);
  const selectedModIdRef = useRef<string | null>(null);

  useEffect(() => {
    historyIndexRef.current = historyIndex;
  }, [historyIndex]);

  useEffect(() => {
    modificationsRef.current = modifications;
  }, [modifications]);

  // Helper to update modifications with history
  const updateModifications = useCallback((newMods: PDFModification[]) => {
    if (newMods.length > 0) setSessionDirty(true);
    setModifications(newMods);
    setHistory(prev => {
      const idx = historyIndexRef.current;
      const next = prev.slice(0, idx + 1);
      next.push(newMods);
      const truncated = next.slice(-50);
      setHistoryIndex(truncated.length - 1);
      return truncated;
    });
  }, []);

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

  useEffect(() => {
    selectedModIdRef.current = selectedModId;
  }, [selectedModId]);

  const patchTextMod = useCallback((updates: Partial<PDFModification> | ((mod: PDFModification) => Partial<PDFModification>)) => {
    const id = selectedModIdRef.current;
    if (!id) return;
    updateModifications(
      modificationsRef.current.map(m => {
        if (m.id !== id) return m;
        const patch = typeof updates === 'function' ? updates(m) : updates;
        return { ...m, ...patch };
      }),
    );
  }, [updateModifications]);

  const selectedTextMod = modifications.find(m => m.id === selectedModId && m.type === 'text');
  const selectedMod = modifications.find(m => m.id === selectedModId);
  const isSelectedEraseBrush = !!(
    selectedMod?.type === 'brush' &&
    (selectedMod.isErase === true || (selectedMod.isErase == null && (selectedMod.color || '').toUpperCase() === '#FFFFFF'))
  );
  const isSelectedDrawBrush = !!(
    selectedMod?.type === 'brush' && !isSelectedEraseBrush
  );

  const [pageViewports, setPageViewports] = useState<Record<number, pdfjsLib.PageViewport>>({});
  const [activeMainView, setActiveMainView] = useState<'pdf' | 'word-to-pdf' | 'pdf-to-word'>('pdf');
  const [isDrawing, setIsDrawing] = useState(false);
  const [whiteoutShape, setWhiteoutShape] = useState<'square' | 'circle'>('square');
  const [drawShape, setDrawShape] = useState<'square' | 'circle' | 'brush' | 'arrow'>('arrow');
  const [highlighterOpacity, setHighlighterOpacity] = useState(0.35);
  const [highlighterSize, setHighlighterSize] = useState(15);
  const [brushSize, setBrushSize] = useState(10);
  const [whiteoutSize, setWhiteoutSize] = useState(40);
  const [eraseColor, setEraseColor] = useState('#FFFFFF');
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
  const [sessionDirty, setSessionDirty] = useState(false);
  const [newPdfModal, setNewPdfModal] = useState<'none' | 'save' | 'confirm'>('none');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [proLimitHit, setProLimitHit] = useState<PdfToWordLimitHit | null>(null);
  const [pendingWordConversion, setPendingWordConversion] = useState<
    { doc: pdfjsLib.PDFDocumentProxy; name: string } | null
  >(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncFromPath = () => setRoute(resolveRoute(window.location.pathname));
    window.addEventListener('popstate', syncFromPath);
    return () => window.removeEventListener('popstate', syncFromPath);
  }, []);

  const navigateTo = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    setRoute(resolveRoute(path));
  }, []);

  const openInfoPage = useCallback((id: InfoPageId) => {
    navigateTo(`/${id}`);
  }, [navigateTo]);

  const closeOverlay = useCallback(() => {
    window.history.pushState({}, '', '/');
    setRoute({ kind: 'home' });
  }, []);

  const [pendingToolAction, setPendingToolAction] = useState<CtaAction | null>(null);

  const queueToolAction = useCallback((action: CtaAction) => {
    closeOverlay();
    setPendingToolAction(action);
  }, [closeOverlay]);

  useEffect(() => {
    applyDocumentMeta(metaForRoute(route));
  }, [route]);

  useEffect(() => {
    if (!hasAnalyticsConsent()) return;
    trackPageView(window.location.pathname, document.title);
  }, [route]);

  // Deep-link: /?tool=merge etc.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const action = parseToolQuery(window.location.search);
    if (!action) return;
    window.history.replaceState({}, '', window.location.pathname || '/');
    setPendingToolAction(action);
  }, []);

  const resetPdfSession = useCallback(() => {
    setFile(null);
    setPdfDoc(null);
    setNumPages(0);
    setCurrentPage(1);
    setModifications([]);
    setHistory([]);
    setHistoryIndex(-1);
    setSelectedModId(null);
    setActiveMainView('pdf');
    setSessionDirty(false);
    setNewPdfModal('none');
  }, []);

  const runPdfToWordConversion = async (
    docToConvert: pdfjsLib.PDFDocumentProxy,
    originalName: string,
    sourceFile?: File | null,
  ) => {
    const activeFile = sourceFile || file;
    const sizeHit = activeFile ? checkPdfToWordFileSize(activeFile) : null;
    if (sizeHit) {
      setProLimitHit(sizeHit);
      return;
    }
    const pageHit = checkPdfToWordPageCount(docToConvert.numPages, activeFile);
    if (pageHit) {
      setProLimitHit(pageHit);
      return;
    }

    setPendingWordConversion({ doc: docToConvert, name: originalName });
  };

  const startPdfToWordConversion = async (mode: PdfToWordMode) => {
    const pending = pendingWordConversion;
    if (!pending || isConvertingPdfToWord) return;

    setPendingWordConversion(null);
    let editedLoadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;

    try {
      let docToConvert = pending.doc;

      if (file && modifications.length > 0) {
        setIsConvertingPdfToWord(true);
        setConversionPhase('parsing');
        setConversionProgress(2);
        setConversionMessage('Applying your PDF edits before conversion...');

        const editedBytes = await buildEditedPdfBytes(file, modifications, pageViewports);
        editedLoadingTask = pdfjsLib.getDocument({ data: editedBytes });
        docToConvert = await editedLoadingTask.promise;
      }

      await convertPdfToWord(
        docToConvert,
        pending.name,
        {
          setIsConverting: setIsConvertingPdfToWord,
          setPhase: setConversionPhase,
          setProgress: setConversionProgress,
          setMessage: setConversionMessage,
        },
        { mode, modifications },
      );
    } catch (error) {
      console.error('Could not prepare edited PDF for Word conversion:', error);
      alert(`PDF to Word conversion failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setIsConvertingPdfToWord(false);
      setConversionPhase('idle');
    } finally {
      await editedLoadingTask?.destroy();
    }
  };

  const handleAndConvertPdf = async (pdfFile: File) => {
    try {
      const sizeHit = checkPdfToWordFileSize(pdfFile);
      if (sizeHit) {
        setProLimitHit(sizeHit);
        return;
      }

      setFile(pdfFile);
      setFiles([pdfFile]);
      setModifications([]);
      setCurrentPage(1);

      const arrayBuffer = await pdfFile.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      setPdfDoc(pdf);
      setNumPages(pdf.numPages);

      const viewports: Record<number, pdfjsLib.PageViewport> = {};
      for (let i = 1; i <= pdf.numPages; i++) {
        const p = await pdf.getPage(i);
        viewports[i - 1] = p.getViewport({ scale: 1.0 });
      }
      setPageViewports(viewports);

      await runPdfToWordConversion(pdf, pdfFile.name, pdfFile);
    } catch (e) {
      console.error('Failed to load for auto-conversion:', e);
      alert('Failed to load the PDF file. Please try a different PDF.');
    }
  };

  const processUploadedFiles = (uploadedFiles: File[]) => {
    if (uploadedFiles.length === 0) return;

    const pdfFiles = uploadedFiles.filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    const docxFiles = uploadedFiles.filter(f => {
      const name = f.name.toLowerCase();
      return name.endsWith('.docx')
        || f.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    });
    const legacyDocFiles = uploadedFiles.filter(f => {
      const name = f.name.toLowerCase();
      return name.endsWith('.doc') && !name.endsWith('.docx');
    });

    // File type wins over sticky view mode (fixes Word→PDF after PDF→Word left view stuck)
    if (docxFiles.length > 0) {
      handleWordToPdf(docxFiles[0]);
      return;
    }
    if (legacyDocFiles.length > 0) {
      alert('Please use a .docx Word file (older .doc format is not supported).');
      return;
    }

    if (activeMainView === 'pdf-to-word') {
      if (pdfFiles.length > 0) {
        handleAndConvertPdf(pdfFiles[0]);
      } else {
        alert('Please drop a valid PDF document to convert to Word.');
      }
      return;
    }

    if (activeMainView === 'word-to-pdf') {
      alert('Please drop a valid Microsoft Word (.docx) document to convert to PDF.');
      return;
    }

    if (pdfFiles.length > 0) {
      setFile(pdfFiles[0]);
      setFiles(pdfFiles);
      setModifications([]);
      setCurrentPage(1);
      setActiveMainView('pdf');
      loadPdf(pdfFiles[0]);
    } else {
      alert('Please drop a PDF or Word (.docx) file.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = Array.from(e.target.files || []) as File[];
    processUploadedFiles(uploadedFiles);
  };

  const handleWordToPdf = async (wordFile: File) => {
    try {
      const convertedFile = await convertWordToPdf(wordFile);
      setFile(convertedFile);
      setFiles([convertedFile]);
      setModifications([]);
      setCurrentPage(1);
      setActiveMainView('pdf');
      await loadPdf(convertedFile);
    } catch (error) {
      console.error('Word to PDF conversion failed:', error);
      const detail = error instanceof Error ? error.message : 'Unknown error';
      alert(`Failed to convert Word to PDF.\n\n${detail}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };


  const loadPdf = async (file: File) => {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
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

  // Opening any dialog finishes the edit in progress, so nothing stays "active" behind it.
  const overlayOpen = route.kind !== 'home';
  useEffect(() => {
    if (!selectedModId) return;
    const dialogOpen =
      !!pendingWordConversion ||
      !!proLimitHit ||
      overlayOpen ||
      isConvertingPdfToWord ||
      mobileMoreOpen ||
      newPdfModal !== 'none';
    if (dialogOpen) setSelectedModId(null);
  }, [
    selectedModId,
    pendingWordConversion,
    proLimitHit,
    overlayOpen,
    isConvertingPdfToWord,
    mobileMoreOpen,
    newPdfModal,
  ]);

  useEffect(() => {
    const handleWindowMouseUp = () => {
      if (!isDrawing) return;

      let nextMods = modificationsRef.current;
      if (drawingModId) {
        const m = nextMods.find(mod => mod.id === drawingModId);
        if (m && m.width !== undefined && m.height !== undefined && (m.width < 5 || m.height < 5)) {
          const isArrow = m.shape === 'arrow';
          nextMods = nextMods.map(mod => mod.id === drawingModId ? {
            ...mod,
            width: mod.type === 'text' ? 150 : (isArrow ? 50 : (mod.type === 'whiteout' ? whiteoutSize : 40)),
            height: mod.type === 'text' ? 30 : (isArrow ? 30 : (mod.type === 'whiteout' ? whiteoutSize : 40))
          } : mod);
          setModifications(nextMods);
        }
        updateModifications(nextMods);
      }

      setIsDrawing(false);
      setDrawingModId(null);
    };

    window.addEventListener('pointerup', handleWindowMouseUp);
    window.addEventListener('pointercancel', handleWindowMouseUp);
    return () => {
      window.removeEventListener('pointerup', handleWindowMouseUp);
      window.removeEventListener('pointercancel', handleWindowMouseUp);
    };
  }, [isDrawing, drawingModId, updateModifications, whiteoutSize]);

  const handlePageMouseDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // If clicking on the page background, manage selection
    if (e.target === e.currentTarget) {
      if (selectedModId) {
        setModifications(prev => prev.map(m =>
          m.id === selectedModId && m.type === 'text'
            ? { ...m, backgroundColor: 'transparent' }
            : m
        ));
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
        content: tool === 'text' ? '' : '',
        fontSize: 12,
        fontFamily: 'Helvetica',
        color: tool === 'draw' ? selectedDrawColor : (tool === 'text' ? selectedColor : eraseColor),
        backgroundColor: tool === 'whiteout' ? eraseColor : 'transparent',
        shape: tool === 'draw' ? drawShape as any : (tool === 'whiteout' ? whiteoutShape : undefined),
        isErase: tool === 'whiteout' ? true : undefined,
        startX: tool === 'draw' && drawShape === 'arrow' ? x : undefined,
        startY: tool === 'draw' && drawShape === 'arrow' ? y : undefined,
        endX: tool === 'draw' && drawShape === 'arrow' ? x : undefined,
        endY: tool === 'draw' && drawShape === 'arrow' ? y : undefined,
      };
      setSessionDirty(true);
      setModifications([...modifications, newMod]);
      setDrawingModId(id);
      setSelectedModId(id);
    } else if (tool === 'brush' || (tool === 'draw' && drawShape === 'brush') || tool === 'highlighter') {
      setIsDrawing(true);
      const id = Math.random().toString(36).substr(2, 9);
      const isDrawingBrush = tool === 'draw' && drawShape === 'brush';
      const isEraseBrush = tool === 'brush';
      const color = tool === 'highlighter'
        ? selectedHighlighterColor
        : (isDrawingBrush ? selectedBrushColor : eraseColor);
      const opacity = tool === 'highlighter' ? highlighterOpacity : 1; 
      
      const newMod: PDFModification = {
        id,
        type: tool === 'highlighter' ? 'highlighter' : 'brush',
        pageIndex: currentPage - 1,
        x, y,
        points: [{ x, y }],
        color,
        width: tool === 'highlighter' ? highlighterSize : brushSize,
        opacity,
        isErase: isEraseBrush || undefined,
      };
      setSessionDirty(true);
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

  const handlePageMouseMove = (e: React.PointerEvent<HTMLDivElement>) => {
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
      
      // Handle arrow drawing — hold Shift to snap angle
      if (currentMod?.shape === 'arrow') {
        let finalX = x;
        let finalY = y;

        if (e.shiftKey) {
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
          finalX = drawStart.x + dist * Math.cos(snappedAngle);
          finalY = drawStart.y + dist * Math.sin(snappedAngle);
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

  const handleMergePdfs = () => mergePdfs(file, () => setSessionDirty(true));

  const handleSplitPdf = async () => {
    if (!file) return;
    const ok = await splitPdf(file);
    if (ok) setSessionDirty(true);
  };

  const handleRotatePdf = async () => {
    if (!file) return;
    try {
      const result = await rotatePdf(file, pageViewports, modifications);
      setFile(result.file);
      setModifications(result.modifications);
      setSessionDirty(true);
      loadPdf(result.file);
    } catch (error) {
      console.error('Rotate failed:', error);
      alert('Failed to rotate PDF.');
    }
  };

  const handlePdfToWord = async () => {
    if (!pdfDoc) { setActiveMainView('pdf-to-word'); return; }
    await runPdfToWordConversion(pdfDoc, file?.name || 'converted.pdf', file || undefined);
  };

  const openWordToPdfPicker = () => {
    setActiveMainView('word-to-pdf');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const exportPdf = async (): Promise<boolean> => {
    if (!file) return false;
    setIsExporting(true);
    try {
      await exportEditedPdf(file, modifications, pageViewports);
      return true;
    } catch (error) {
      console.error('Export critical failure:', error);
      alert(`Download failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return false;
    } finally { setIsExporting(false); }
  };

  const hasSessionChanges = sessionDirty || modifications.length > 0;

  const handleNewPdfClick = () => {
    if (!file) {
      resetPdfSession();
      return;
    }
    setNewPdfModal(hasSessionChanges ? 'save' : 'confirm');
  };

  const handleNewPdfDownload = async () => {
    const ok = await exportPdf();
    if (ok) {
      resetPdfSession();
    }
  };

  const handleNewPdfSkip = () => {
    resetPdfSession();
  };

  const handleNewPdfConfirmYes = () => {
    resetPdfSession();
  };

  const dismissNewPdfModal = () => {
    setNewPdfModal('none');
  };

  // Consume CTAs / ?tool= deep-links after handlers exist.
  useEffect(() => {
    if (!pendingToolAction) return;
    const action = pendingToolAction;
    setPendingToolAction(null);

    if (action === 'edit') {
      setActiveMainView('pdf');
      setTool('text');
      fileInputRef.current?.click();
      return;
    }
    if (action === 'merge') {
      handleMergePdfs();
      return;
    }
    if (action === 'split') {
      void handleSplitPdf();
      return;
    }
    if (action === 'rotate') {
      void handleRotatePdf();
      return;
    }
    if (action === 'pdf-to-word') {
      void handlePdfToWord();
      return;
    }
    if (action === 'word-to-pdf') {
      openWordToPdfPicker();
    }
    // Handlers are stable enough for this one-shot queue; intentionally omit from deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingToolAction]);

  return (
    <div className="h-screen overflow-hidden bg-[#F5F5F7] text-[#1D1D1F] font-sans flex flex-col" onMouseUp={handlePageMouseUp}>
      {route.kind === 'info' && (
        <InfoPageView pageId={route.id} onClose={closeOverlay} />
      )}
      {route.kind === 'seo' && (
        <SeoPageLayout
          page={route.page}
          onClose={closeOverlay}
          onCta={queueToolAction}
        />
      )}
      {route.kind === 'blog-index' && (
        <BlogIndexPage onClose={closeOverlay} onOpenPost={navigateTo} />
      )}
      {route.kind === 'not-found' && (
        <NotFoundPage onClose={closeOverlay} onNavigate={navigateTo} />
      )}
      {/* PDF to Word Progress Overlay */}
      {isConvertingPdfToWord && (
        <div className="fixed inset-0 bg-black/35 z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-lg border border-[#D2D2D7] flex flex-col text-left">
            <div className="w-10 h-10 bg-[#F5F5F7] text-[#1D1D1F] rounded-md flex items-center justify-center mb-4">
              <FileText size={20} />
            </div>
            <h3 className="text-base font-semibold text-[#1D1D1F] mb-1">Converting PDF to Word</h3>
            <p className="text-sm text-[#86868B] mb-5 min-h-[40px] leading-relaxed">
              {conversionMessage}
            </p>
            <div className="w-full bg-[#E8E8ED] h-1.5 rounded-full overflow-hidden mb-3">
              <div 
                className="bg-[#1D1D1F] h-full rounded-full transition-all duration-300 ease-out"
                style={{ width: `${conversionProgress}%` }}
              />
            </div>
            <div className="flex justify-between w-full text-[11px] text-[#86868B]">
              <span className="uppercase tracking-wide">{conversionPhase}</span>
              <span>{conversionProgress}%</span>
            </div>
          </div>
        </div>
      )}
      {/* PDF to Word output style picker */}
      {pendingWordConversion && !isConvertingPdfToWord && (
        <div className="fixed inset-0 bg-black/35 z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-lg border border-[#D2D2D7]">
            <h3 className="text-base font-semibold text-[#1D1D1F] mb-1">Choose your Word file style</h3>
            <p className="text-sm text-[#86868B] mb-5 leading-relaxed">
              Converted files usually need a little editing in Word. Pick what matters most to you.
            </p>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => startPdfToWordConversion('layout')}
                className="w-full text-left border border-[#D2D2D7] hover:border-[#1D1D1F] hover:bg-[#F5F5F7] rounded-md p-4 transition-colors"
              >
                <span className="block text-sm font-medium text-[#1D1D1F] mb-1">
                  Keep layout
                </span>
                <span className="block text-[13px] text-[#86868B] leading-relaxed">
                  Looks like the original. Best for invoices, forms and certificates.
                  Text sits in fixed boxes, so you may need to move them while editing.
                </span>
              </button>
              <button
                type="button"
                onClick={() => startPdfToWordConversion('flow')}
                className="w-full text-left border border-[#D2D2D7] hover:border-[#1D1D1F] hover:bg-[#F5F5F7] rounded-md p-4 transition-colors"
              >
                <span className="block text-sm font-medium text-[#1D1D1F] mb-1">
                  Editable text
                </span>
                <span className="block text-[13px] text-[#86868B] leading-relaxed">
                  Normal paragraphs that reflow as you type. Best for letters, CVs and
                  reports you plan to rewrite. Looks plainer than the original.
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPendingWordConversion(null)}
                className="w-full text-[#86868B] hover:text-[#1D1D1F] py-2 text-sm font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* PDF to Word limit modal */}
      {proLimitHit && (
        <div className="fixed inset-0 bg-black/35 z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-lg border border-[#D2D2D7]">
            <h3 className="text-base font-semibold text-[#1D1D1F] mb-2">File too large for conversion</h3>
            <p className="text-sm text-[#86868B] mb-4 leading-relaxed">
              {proLimitHit.reason === 'page_limit' ? (
                <>
                  This PDF has <span className="font-medium text-[#1D1D1F]">{proLimitHit.pages} pages</span>.
                  PDF to Word on this website supports up to{' '}
                  <span className="font-medium text-[#1D1D1F]">{PDF_TO_WORD_MAX_PAGES} pages</span> per file.
                </>
              ) : (
                <>
                  This file is{' '}
                  <span className="font-medium text-[#1D1D1F]">
                    {formatFileSizeMb(proLimitHit.fileSizeBytes || 0)} MB
                  </span>
                  . PDF to Word on this website supports files up to{' '}
                  <span className="font-medium text-[#1D1D1F]">20 MB</span>.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setProLimitHit(null)}
              className="w-full bg-[#1D1D1F] hover:bg-black text-white py-2.5 rounded-md text-sm font-medium transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}
      {/* New PDF confirmation modals */}
      {newPdfModal !== 'none' && (
        <div className="fixed inset-0 bg-black/35 z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-lg border border-[#D2D2D7]">
            {newPdfModal === 'save' ? (
              <>
                <h3 className="text-base font-semibold text-[#1D1D1F] mb-2">Leave this PDF?</h3>
                <p className="text-sm text-[#86868B] mb-5 leading-relaxed">
                  You have edits that aren&apos;t downloaded.
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={handleNewPdfDownload}
                    disabled={isExporting}
                    className="w-full bg-[#1D1D1F] hover:bg-black text-white py-2.5 rounded-md text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    {isExporting ? 'Downloading...' : 'Download'}
                  </button>
                  <button
                    onClick={handleNewPdfSkip}
                    className="w-full border border-[#D2D2D7] hover:bg-[#F5F5F7] text-[#1D1D1F] py-2.5 rounded-md text-sm font-medium transition-colors"
                  >
                    Don&apos;t save
                  </button>
                  <button
                    onClick={dismissNewPdfModal}
                    className="w-full text-[#86868B] hover:text-[#1D1D1F] py-2 text-sm font-medium transition-colors"
                  >
                    Keep editing
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-base font-semibold text-[#1D1D1F] mb-2">Start a new PDF?</h3>
                <p className="text-sm text-[#86868B] mb-5 leading-relaxed">
                  Are you sure you want to close this PDF and open a new one?
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={dismissNewPdfModal}
                    className="flex-1 border border-[#D2D2D7] hover:bg-[#F5F5F7] text-[#1D1D1F] py-2.5 rounded-md text-sm font-medium transition-colors"
                  >
                    No
                  </button>
                  <button
                    onClick={handleNewPdfConfirmYes}
                    className="flex-1 bg-[#1D1D1F] hover:bg-black text-white py-2.5 rounded-md text-sm font-medium transition-colors"
                  >
                    Yes
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-50 shrink-0 bg-white/80 backdrop-blur-md border-b border-[#D2D2D7] px-6 py-4 flex items-center justify-between">
        <div 
          className="flex items-center gap-3 cursor-pointer shrink-0" 
          onClick={resetPdfSession}
        >
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white">
            <FileText size={24} />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">PDF EditSpace</h1>
            <p className="text-xs text-[#86868B]">Professional PDF Editor</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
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
                onClick={handleNewPdfClick}
                className="text-[#86868B] hover:text-[#1D1D1F] p-2 transition-colors"
                title="Close PDF"
              >
                <Trash2 size={20} />
              </button>
            </div>
          )}
          <InfoFooterLinks
            className="hidden sm:flex items-center text-[10px] text-[#86868B] ml-1"
            onNavigate={openInfoPage}
            onNavigatePath={navigateTo}
          />
        </div>
      </header>

      <main className="flex flex-1 min-h-0 overflow-hidden">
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
              {(selectedTextMod || (tool === 'text' && !selectedModId)) && (
                <div className="flex flex-col items-center gap-5 w-full bg-[#F5F5F7] p-3 rounded-2xl border border-[#D2D2D7]">
                  <div className="flex flex-col items-center gap-2">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">Color</span>
                    <div className="flex flex-wrap gap-2 justify-center">
                      {[ '#000000', '#FF3B30', '#007AFF', '#34C759' ].map(c => (
                        <button 
                          key={c}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            if (selectedModId) patchTextMod({ color: c });
                            else setSelectedColor(c);
                          }}
                          className={cn(
                            "w-5 h-5 rounded-full border transition-all",
                            (selectedTextMod?.color || selectedColor) === c
                              ? "border-blue-500 scale-110 shadow-sm ring-1 ring-blue-500" 
                              : "border-gray-300"
                          )}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                      <div className="relative group">
                        <input 
                          type="color" 
                          value={selectedTextMod?.color || selectedColor}
                          onMouseDown={(e) => e.preventDefault()}
                          onChange={(e) => {
                            if (selectedModId) patchTextMod({ color: e.target.value });
                            else setSelectedColor(e.target.value);
                          }}
                          className="w-5 h-5 rounded-full cursor-pointer border-none p-0 overflow-hidden ring-1 ring-gray-300"
                        />
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex gap-1 w-full justify-center">
                    <button 
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (!selectedModId) return;
                        patchTextMod(m => ({ bold: !m.bold }));
                      }}
                      disabled={!selectedModId}
                      className={cn(
                        "p-2 rounded-lg border transition-all flex-1 flex items-center justify-center disabled:opacity-40",
                        selectedTextMod?.bold 
                          ? "bg-blue-600 border-blue-600 text-white shadow-sm" 
                          : "bg-white border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      )}
                    >
                      <Bold size={16} />
                    </button>
                    <button 
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (!selectedModId) return;
                        patchTextMod(m => ({ italic: !m.italic }));
                      }}
                      disabled={!selectedModId}
                      className={cn(
                        "p-2 rounded-lg border transition-all flex-1 flex items-center justify-center disabled:opacity-40",
                        selectedTextMod?.italic 
                          ? "bg-blue-600 border-blue-600 text-white shadow-sm" 
                          : "bg-white border-[#D2D2D7] text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      )}
                    >
                      <Italic size={16} />
                    </button>
                  </div>
                  
                  <div className="flex flex-col gap-1 w-full">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider px-1">Size</span>
                    <div className="flex items-center gap-1 w-full">
                      <button
                        type="button"
                        disabled={!selectedModId}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          if (!selectedModId) return;
                          const next = Math.max(6, (selectedTextMod?.fontSize || 12) - 1);
                          patchTextMod({ fontSize: next });
                        }}
                        className="flex-1 p-2 rounded-lg border border-[#D2D2D7] bg-white hover:bg-[#F5F5F7] disabled:opacity-40 flex items-center justify-center"
                        aria-label="Decrease font size"
                      >
                        <Minus size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={!selectedModId}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          if (!selectedModId) return;
                          const next = Math.min(72, (selectedTextMod?.fontSize || 12) + 1);
                          patchTextMod({ fontSize: next });
                        }}
                        className="flex-1 p-2 rounded-lg border border-[#D2D2D7] bg-white hover:bg-[#F5F5F7] disabled:opacity-40 flex items-center justify-center"
                        aria-label="Increase font size"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <span className="text-sm font-semibold text-[#1D1D1F] text-center tabular-nums">
                      {selectedTextMod?.fontSize || 12}
                    </span>
                  </div>

                    <div className="flex flex-col gap-1 w-full px-1">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase text-center tracking-wider">Font</span>
                      <select 
                        value={normalizePdfFontFamily(selectedTextMod?.fontFamily)}
                        disabled={!selectedModId}
                        onMouseDown={(e) => e.preventDefault()}
                        onChange={(e) => {
                          if (!selectedModId) return;
                          patchTextMod({ fontFamily: e.target.value as PDFModification['fontFamily'] });
                        }}
                        className="w-full text-center py-1.5 rounded-lg border border-[#D2D2D7] text-[10px] appearance-none cursor-pointer outline-none focus:ring-1 focus:ring-blue-500 bg-white disabled:opacity-40"
                      >
                        <option value="Helvetica">Helvetica (Sans)</option>
                        <option value="Times-Roman">Times New Roman (Serif)</option>
                        <option value="Courier">Courier (Mono)</option>
                      </select>
                    </div>
                </div>
              )}
            </div>

            {/* Erase Tool & Properties */}
            <div className="flex flex-col items-center gap-4 w-full">
              <ToolButton 
                active={tool === 'whiteout' || tool === 'brush'} 
                onClick={() => {
                  setSelectedModId(null);
                  setTool((tool === 'whiteout' || tool === 'brush') ? 'select' : 'brush');
                }} 
                icon={<Eraser size={22} />}
                label="Erase"
                hint="Covers text - doesn't delete it"
                tipOnceOnMainClick
              />
              {(tool === 'whiteout' || tool === 'brush' || selectedMod?.type === 'whiteout' || isSelectedEraseBrush) && (
                <div className="flex flex-col gap-3 p-3 bg-[#F5F5F7] rounded-2xl border border-[#D2D2D7] w-full">
                  <div className="flex gap-1 p-1 bg-white rounded-xl border border-[#D2D2D7] w-full items-stretch">
                    <button 
                      onClick={() => setTool('brush')}
                      className={cn("flex-1 py-2 px-1 rounded-lg flex items-center justify-center transition-all", tool === 'brush' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                      title="Brush erase"
                    >
                      <Brush size={16} />
                    </button>
                    <button 
                      onClick={() => { 
                        setTool('whiteout'); setWhiteoutShape('square');
                      }}
                      className={cn("flex-1 py-2 px-1 rounded-lg flex items-center justify-center transition-all", tool === 'whiteout' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                      title="Square erase"
                    >
                      <Square size={16} />
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5 w-full items-center">
                    <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider text-center">Cover</span>
                    {(() => {
                      const activeCover =
                        selectedModId && (selectedMod?.type === 'whiteout' || isSelectedEraseBrush)
                          ? (selectedMod?.color || eraseColor)
                          : eraseColor;
                      const applyCover = (c: string) => {
                        setEraseColor(c);
                        if (selectedModId) {
                          const sel = modifications.find(m => m.id === selectedModId);
                          if (sel?.type === 'whiteout' || (sel?.type === 'brush' && sel.isErase)) {
                            updateModifications(modifications.map(mod =>
                              mod.id === selectedModId
                                ? { ...mod, color: c, backgroundColor: mod.type === 'whiteout' ? c : mod.backgroundColor }
                                : mod
                            ));
                          }
                        }
                      };
                      return (
                        <div className="flex flex-col items-center gap-2">
                          <button
                            type="button"
                            onClick={() => applyCover('#FFFFFF')}
                            className={cn(
                              'w-5 h-5 rounded-full border transition-all',
                              activeCover.toUpperCase() === '#FFFFFF'
                                ? 'border-blue-500 scale-110 ring-1 ring-blue-500'
                                : 'border-gray-300'
                            )}
                            style={{ backgroundColor: '#FFFFFF' }}
                            title="White"
                          />
                          <input
                            type="color"
                            value={activeCover}
                            onChange={(e) => applyCover(e.target.value)}
                            className="w-5 h-5 rounded-md cursor-pointer border border-gray-300 p-0 overflow-hidden bg-white"
                            title="Choose cover color"
                          />
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex flex-col gap-1.5 w-full">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">Size</span>
                      <span className="text-[10px] font-bold text-blue-600">
                        {tool === 'whiteout'
                          ? (selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'whiteout'
                            ? Math.round(modifications.find(m => m.id === selectedModId)?.width || whiteoutSize)
                            : whiteoutSize)
                          : (selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'brush'
                            ? Math.round(modifications.find(m => m.id === selectedModId)?.width || brushSize)
                            : brushSize)}
                      </span>
                    </div>
                    <input 
                      type="range"
                      min={tool === 'whiteout' ? '10' : '2'}
                      max={tool === 'whiteout' ? '120' : '80'}
                      step="1"
                      value={tool === 'whiteout'
                        ? (selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'whiteout'
                          ? (modifications.find(m => m.id === selectedModId)?.width || whiteoutSize)
                          : whiteoutSize)
                        : (selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'brush'
                          ? (modifications.find(m => m.id === selectedModId)?.width || brushSize)
                          : brushSize)}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 2;
                        if (tool === 'whiteout') {
                          setWhiteoutSize(val);
                          if (selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'whiteout') {
                            updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, width: val, height: val } : mod));
                          }
                        } else {
                          setBrushSize(val);
                          if (selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'brush') {
                            updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, width: val } : mod));
                          }
                        }
                      }}
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Draw Tool & Properties */}
            <div className="flex flex-col items-center gap-4 w-full">
              <ToolButton 
                active={tool === 'draw'} 
                onClick={() => {
                  setSelectedModId(null);
                  if (tool === 'draw') {
                    setTool('select');
                  } else {
                    setDrawShape('arrow');
                    setSelectedDrawColor('#FF3B30');
                    setTool('draw');
                  }
                }} 
                icon={<Pencil size={22} />} 
                label="Draw" 
              />
              {(tool === 'draw' || selectedMod?.type === 'shape' || isSelectedDrawBrush) && (
                <div className="flex flex-col gap-5 p-3 bg-[#F5F5F7] rounded-2xl border border-[#D2D2D7] w-full">
                  <div className="grid grid-cols-2 gap-1 p-1 bg-white rounded-xl border border-[#D2D2D7] w-full items-stretch">
                    <button 
                      onClick={() => {
                        setDrawShape('arrow');
                        setSelectedDrawColor('#FF3B30');
                      }}
                      className={cn("py-2 px-1 rounded-lg flex items-center justify-center transition-all", drawShape === 'arrow' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                      title="Arrow"
                    >
                      <ArrowRight size={16} />
                    </button>
                    <button 
                      onClick={() => setDrawShape('brush')}
                      className={cn("py-2 px-1 rounded-lg flex items-center justify-center transition-all", drawShape === 'brush' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                      title="Freehand"
                    >
                      <Brush size={16} />
                    </button>
                    <button 
                      onClick={() => setDrawShape('square')}
                      className={cn("py-2 px-1 rounded-lg flex items-center justify-center transition-all", drawShape === 'square' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                      title="Rectangle"
                    >
                      <Square size={16} />
                    </button>
                    <button 
                      onClick={() => setDrawShape('circle')}
                      className={cn("py-2 px-1 rounded-lg flex items-center justify-center transition-all", drawShape === 'circle' ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-100")}
                      title="Circle"
                    >
                      <Circle size={16} />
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
                              setSelectedDrawColor(c);
                            }
                            if (selectedModId) {
                               updateModifications(modifications.map(m => m.id === selectedModId ? { ...m, color: c } : m));
                            }
                          }}
                          className={cn(
                            "w-5 h-5 rounded-full border border-gray-200 transition-all hover:scale-110", 
                            ((selectedModId && modifications.find(m => m.id === selectedModId)?.color === c) || (!selectedModId && (drawShape === 'brush' ? selectedBrushColor === c : selectedDrawColor === c))) ? 'ring-2 ring-blue-500 ring-offset-1' : ''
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

                  <div className="flex flex-col gap-1.5 w-full">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">Size</span>
                      <span className="text-[10px] font-bold text-blue-600">
                        {Math.round(
                          selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'highlighter'
                            ? (modifications.find(m => m.id === selectedModId)?.width || highlighterSize)
                            : highlighterSize
                        )}
                      </span>
                    </div>
                    <input 
                      type="range"
                      min="4"
                      max="60"
                      step="1"
                      value={
                        selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'highlighter'
                          ? (modifications.find(m => m.id === selectedModId)?.width || highlighterSize)
                          : highlighterSize
                      }
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 4;
                        setHighlighterSize(val);
                        if (selectedModId && modifications.find(m => m.id === selectedModId)?.type === 'highlighter') {
                          updateModifications(modifications.map(mod => mod.id === selectedModId ? { ...mod, width: val } : mod));
                        }
                      }}
                      className="w-full accent-blue-600"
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
          className="flex-1 overflow-auto bg-[#D2D2D7] p-8 flex flex-col items-center relative"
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
              className="fixed pointer-events-none rounded-full border border-black/20 z-[100]"
              style={{
                left: mousePos.x,
                top: mousePos.y,
                width: brushSize * scale,
                height: brushSize * scale,
                transform: 'translate(-50%, -50%)',
                backgroundColor: eraseColor,
                boxShadow: '0 0 0 1px rgba(0,0,0,0.15)',
              }}
            />
          )}
          {tool === 'highlighter' && isOverPage && (
            <div 
              className="fixed pointer-events-none z-[100]"
              style={{
                left: mousePos.x,
                top: mousePos.y,
                width: highlighterSize * scale * 1.4,
                height: highlighterSize * scale * 0.55,
                transform: 'translate(-50%, -50%)',
                borderRadius: highlighterSize * scale * 0.25,
                backgroundColor: selectedHighlighterColor,
                opacity: highlighterOpacity,
                mixBlendMode: 'multiply',
                border: '1px solid rgba(255,255,255,0.5)',
                boxShadow: '0 0 0 1px rgba(0,0,0,0.08)',
              }}
            />
          )}
          {!file ? (
            <div className="w-full flex flex-col items-center justify-center gap-8 py-4">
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
                  "w-full max-w-2xl min-h-[320px] sm:min-h-[420px] bg-white rounded-3xl border-2 border-dashed flex flex-col items-center justify-center gap-6 cursor-pointer transition-all group relative px-6",
                  isDragOver 
                    ? "border-blue-500 bg-blue-50/20 scale-[1.01] shadow-2xl" 
                    : "border-[#D2D2D7] hover:border-blue-500 hover:bg-blue-50/10"
                )}
              >
                { (activeMainView === 'word-to-pdf' || activeMainView === 'pdf-to-word') && (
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
                  {activeMainView === 'pdf-to-word' && (
                    <p className="text-xs text-[#86868B] mt-3">
                      Free plan: up to {PDF_TO_WORD_MAX_PAGES} pages · 20 MB max
                    </p>
                  )}
                </div>
              </div>
              {activeMainView === 'pdf' && <HomeSeoIntro onNavigate={navigateTo} />}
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
                    setModifications(prev => prev.map(m => m.id === id ? { ...m, ...updates } : m));
                  }}
                  onFinishUpdateMod={(id, updates) => {
                    setModifications(prev => {
                      const idx = prev.findIndex(m => m.id === id);
                      if (idx === -1) return prev;
                      const updated = { ...prev[idx], ...updates };
                      // Last edit on top: move finished item to end of the stack
                      const next = [...prev.slice(0, idx), ...prev.slice(idx + 1), updated];
                      updateModifications(next);
                      return next;
                    });
                  }}
                  onDeleteMod={deleteModification}
                  selectedModId={selectedModId}
                  onSelectMod={setSelectedModId}
                  onSetTool={setTool}
                  currentTool={tool}
                  isDrawing={isDrawing}
                  drawingModId={drawingModId}
                />
              </div>
            </div>
          )}
        </section>

        {/* Right Sidebar - Bonus Features */}
        <aside className="w-64 bg-white border-l border-[#D2D2D7] p-6 hidden lg:flex flex-col gap-4 min-h-0 overflow-hidden">
          <h3 className="text-sm font-semibold text-[#86868B] uppercase tracking-wider shrink-0">Quick Actions</h3>
          
          <div className="grid gap-3 min-h-0 overflow-y-auto">
            <ActionButton 
              icon={<FilePlus size={18} />} 
              label="New PDF" 
              onClick={handleNewPdfClick} 
            />
            <ActionButton icon={<Combine size={18} />} label="Merge PDFs" onClick={handleMergePdfs} />
            <ActionButton icon={<Scissors size={18} />} label="Split Pages" onClick={handleSplitPdf} />
            <ActionButton icon={<RotateCw size={18} />} label="Rotate PDF" onClick={handleRotatePdf} />
            <div className="h-px bg-[#D2D2D7] my-2" />
            <ActionButton icon={<Layers size={18} />} label="PDF to Word" badge="beta" onClick={handlePdfToWord} />
            <ActionButton 
              icon={<FileText size={18} />} 
              label="Word to PDF"
              badge="beta"
              onClick={openWordToPdfPicker} 
            />
          </div>

          <div className="h-px bg-[#D2D2D7] shrink-0" />

          <div className="flex-1 min-h-0">
            <AdSlot />
          </div>
        </aside>
      </main>

      {mobileMoreOpen && (
        <div className="lg:hidden fixed inset-0 z-[90]">
          <button
            type="button"
            className="absolute inset-0 bg-black/35"
            aria-label="Close more tools"
            onClick={() => setMobileMoreOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-[72px] mx-3 mb-2 rounded-lg border border-[#D2D2D7] bg-white p-2 shadow-lg">
            <ActionButton
              icon={<FilePlus size={18} />}
              label="New PDF"
              onClick={() => {
                setMobileMoreOpen(false);
                handleNewPdfClick();
              }}
            />
            <ActionButton
              icon={<Layers size={18} />}
              label="PDF to Word"
              badge="beta"
              onClick={() => {
                setMobileMoreOpen(false);
                handlePdfToWord();
              }}
            />
            <ActionButton
              icon={<FileText size={18} />}
              label="Word to PDF"
              badge="beta"
              onClick={() => {
                setMobileMoreOpen(false);
                openWordToPdfPicker();
              }}
            />
          </div>
        </div>
      )}

      <footer className="lg:hidden shrink-0 border-t border-[#D2D2D7] bg-white">
        <div className="grid grid-cols-4">
          {[
            { icon: <Combine size={18} />, label: 'Merge', onClick: handleMergePdfs },
            { icon: <Scissors size={18} />, label: 'Split', onClick: handleSplitPdf },
            { icon: <RotateCw size={18} />, label: 'Rotate', onClick: handleRotatePdf },
            { icon: <Ellipsis size={18} />, label: 'More', onClick: () => setMobileMoreOpen(open => !open) },
          ].map(item => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="flex flex-col items-center justify-center gap-0.5 py-2.5 text-[#424245] hover:bg-[#F5F5F7]"
            >
              <span className="text-blue-600">{item.icon}</span>
              <span className="text-[10px] font-medium">{item.label}</span>
            </button>
          ))}
        </div>
        <div className="border-t border-[#F5F5F7] px-4 py-1.5 flex justify-center">
          <InfoFooterLinks
            className="text-[10px] text-[#86868B]"
            onNavigate={openInfoPage}
            onNavigatePath={navigateTo}
          />
        </div>
      </footer>

      <CookieConsent onNavigatePrivacy={() => openInfoPage('privacy')} />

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

