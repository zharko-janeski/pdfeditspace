import React, { useRef, useEffect, useState } from 'react';
import { pdfjsLib, type PDFDocumentProxy } from '../lib/pdfjsSetup';
import type { PDFModification, Tool } from '../types/pdf';
import { ModificationItem } from './ModificationItem';

export function PdfPage({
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
  isDrawing,
  drawingModId,
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy | null,
  pageNumber: number,
  scale: number,
  onPageMouseDown: (e: React.PointerEvent<HTMLDivElement>) => void,
  onPageMouseMove: (e: React.PointerEvent<HTMLDivElement>) => void,
  onPageMouseUp: () => void,
  modifications: PDFModification[],
  onUpdateMod: (id: string, updates: Partial<PDFModification>) => void,
  onFinishUpdateMod?: (id: string, updates: Partial<PDFModification>) => void,
  onDeleteMod: (id: string) => void,
  selectedModId: string | null,
  onSelectMod: (id: string | null) => void,
  onSetTool?: (tool: any) => void,
  currentTool?: Tool,
  isDrawing?: boolean,
  drawingModId?: string | null,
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
          canvas,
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
      className="relative cursor-crosshair touch-none"
      onPointerDown={(e) => {
        if (e.pointerType === 'touch' || e.pointerType === 'pen') e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        onPageMouseDown(e);
      }}
      onPointerMove={onPageMouseMove}
      onPointerUp={() => onPageMouseUp()}
      onPointerCancel={() => onPageMouseUp()}
      style={{ width: dimensions.width, height: dimensions.height }}
    >
      <canvas ref={canvasRef} className="block" />
      
      {/* Modifications Layer */}
      <div className="absolute inset-0 pointer-events-none">
        {modifications.map((mod, index) => (
          <ModificationItem 
            key={mod.id} 
            mod={mod}
            stackIndex={index}
            scale={scale} 
            onUpdate={(updates) => onUpdateMod(mod.id, updates)}
            onFinishUpdate={(updates) => onFinishUpdateMod?.(mod.id, updates)}
            onDelete={() => onDeleteMod(mod.id)}
            isSelected={selectedModId === mod.id}
            isDrawingThis={drawingModId === mod.id}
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
