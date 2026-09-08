import React, { useState, useRef, useEffect } from 'react';
import { Trash2, RotateCw } from 'lucide-react';
import { cn, normalizePdfFontFamily } from '../lib/utils';
import type { PDFModification, Tool } from '../types/pdf';

/**
 * Last edit on top: higher stackIndex paints above older mods.
 * The selected band stays below modal overlays (z-9999) so dialogs are never
 * covered by the annotation being edited.
 */
function getStackZIndex(stackIndex: number, isSelected: boolean, isDrawingThis?: boolean): number {
  if (isSelected || isDrawingThis) return 5000 + stackIndex;
  return 10 + stackIndex;
}

/** Only Select can grab existing objects; drawing tools pass through to the page. */
function canInteractWithMod(currentTool?: Tool, isDrawingThis?: boolean): boolean {
  if (isDrawingThis) return true;
  return currentTool === 'select' || currentTool == null;
}

export function ModificationItem({
  mod,
  scale,
  stackIndex = 0,
  onUpdate, 
  onFinishUpdate,
  onDelete,
  isSelected,
  isDrawingThis,
  onSelect,
  onSetTool,
  currentTool,
  appIsDrawing
}: { 
  mod: PDFModification, 
  scale: number,
  stackIndex?: number,
  onUpdate: (updates: Partial<PDFModification>) => void,
  onFinishUpdate?: (updates: Partial<PDFModification>) => void,
  onDelete: () => void,
  isSelected: boolean,
  isDrawingThis?: boolean,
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
  const [textPendingDrag, setTextPendingDrag] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const textPointerStart = useRef({ x: 0, y: 0 });
  const interactingRef = useRef(false);

  const focusTextarea = () => {
    setIsFocused(true);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  useEffect(() => {
    if (!isSelected) {
      setIsFocused(false);
      return;
    }
    if (mod.type === 'text' && isDrawingThis) {
      focusTextarea();
    }
  }, [isSelected, isDrawingThis, mod.type]);

  useEffect(() => {
    if (!textPendingDrag || mod.type !== 'text') return;

    const handleMove = (e: PointerEvent) => {
      const dx = e.clientX - textPointerStart.current.x;
      const dy = e.clientY - textPointerStart.current.y;
      if (Math.hypot(dx, dy) > 4) {
        setTextPendingDrag(false);
        setIsFocused(false);
        setIsDragging(true);
      }
    };

    const handleUp = () => {
      setTextPendingDrag((pending) => {
        if (pending) focusTextarea();
        return false;
      });
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [textPendingDrag, mod.type]);

  const handleMouseDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    onSelect(mod.id);
    if (mod.type === 'text') {
      if (currentTool === 'text') {
        focusTextarea();
        return;
      }
      e.preventDefault();
      textPointerStart.current = { x: e.clientX, y: e.clientY };
      setTextPendingDrag(true);
      setDragStart({ 
        x: e.clientX, 
        y: e.clientY, 
        modX: mod.x, 
        modY: mod.y,
        modW: mod.width || 150,
        modH: mod.height || 30,
        modRot: mod.rotation || 0,
        modSX: mod.startX || 0,
        modSY: mod.startY || 0,
        modEX: mod.endX || 0,
        modEY: mod.endY || 0,
      });
      return;
    }
    if (currentTool !== 'whiteout' && currentTool !== 'brush') {
      onSetTool?.('select');
    }
    setIsDragging(true);
    setDragStart({ 
      x: e.clientX, 
      y: e.clientY, 
      modX: mod.x, 
      modY: mod.y,
      modW: mod.width || 100,
      modH: mod.height || 20,
      modRot: mod.rotation || 0,
      modSX: mod.startX || 0,
      modSY: mod.startY || 0,
      modEX: mod.endX || 0,
      modEY: mod.endY || 0,
    });
  };

  const handleResizeStart = (e: React.PointerEvent, dir: string) => {
    e.stopPropagation();
    e.preventDefault();
    interactingRef.current = true;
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

  const handlePointDragStart = (e: React.PointerEvent, type: 'start' | 'end') => {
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

  const handleRotateStart = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    interactingRef.current = true;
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
    const handleMouseMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = (e.clientX - dragStart.x) / scale;
        const dy = (e.clientY - dragStart.y) / scale;
        const isArrow = mod.type === 'shape' && mod.shape === 'arrow' && mod.startX !== undefined;
        if (isArrow) {
          onUpdate({
            x: dragStart.modX + dx,
            y: dragStart.modY + dy,
            startX: dragStart.modSX + dx,
            startY: dragStart.modSY + dy,
            endX: dragStart.modEX + dx,
            endY: dragStart.modEY + dy,
          });
        } else {
          onUpdate({
            x: dragStart.modX + dx,
            y: dragStart.modY + dy,
          });
        }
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

        // Hold Shift to snap endpoints to horizontal or vertical
        if (e.shiftKey) {
          const threshold = 10;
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
      requestAnimationFrame(() => {
        interactingRef.current = false;
      });
    };

    if (isDragging || resizeDir || isRotating || movingPoint) {
      window.addEventListener('pointermove', handleMouseMove);
      window.addEventListener('pointerup', handleMouseUp);
      window.addEventListener('pointercancel', handleMouseUp);
    }

    return () => {
      window.removeEventListener('pointermove', handleMouseMove);
      window.removeEventListener('pointerup', handleMouseUp);
      window.removeEventListener('pointercancel', handleMouseUp);
    };
  }, [isDragging, resizeDir, isRotating, movingPoint, dragStart, scale, onUpdate, mod.x, mod.y, mod.width, mod.height, mod.type, mod.shape, mod.rotation, mod.startX, mod.startY, mod.endX, mod.endY]);

  const interactive = canInteractWithMod(currentTool, isDrawingThis);

  const style: React.CSSProperties = {
    position: 'absolute',
    left: mod.x * scale,
    top: mod.y * scale,
    pointerEvents: interactive ? 'auto' : 'none',
    touchAction: 'none',
    cursor: isDragging ? 'grabbing' : 'grab',
    border: isSelected ? '2px solid #2563eb' : '1px solid transparent',
    zIndex: getStackZIndex(stackIndex, isSelected, isDrawingThis),
    width: (mod.width || (mod.type === 'text' ? 150 : 100)) * scale,
    height: (mod.height || (mod.type === 'text' ? 30 : 20)) * scale,
    transform: mod.type === 'shape' && mod.shape === 'arrow' ? undefined : `rotate(${mod.rotation || 0}deg)`,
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
        onPointerDown={(e) => handleResizeStart(e, dir)}
        className={cn(
          "absolute w-4 h-4 bg-white border-2 border-blue-600 rounded-full z-[60] touch-none",
          posClasses[dir]
        )}
      />
    );
  };

  const RotateHandle = () => {
    if (!isSelected) return null;
    return (
      <div 
        onPointerDown={handleRotateStart}
        className="absolute -top-8 left-1/2 -translate-x-1/2 w-5 h-5 bg-white border-2 border-green-600 rounded-full cursor-alias z-[60] flex items-center justify-center group touch-none"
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
        onPointerDown={(e) => handlePointDragStart(e, type)}
        className="absolute w-5 h-5 bg-white border-2 border-blue-600 rounded-full z-[70] -translate-x-1/2 -translate-y-1/2 cursor-crosshair flex items-center justify-center touch-none"
        style={{ left: x, top: y }}
        title={type === 'start' ? 'Arrow Start' : 'Arrow Tip'}
      >
        <div className="w-1.5 h-1.5 bg-blue-600 rounded-full" />
      </div>
    );
  };

  if (mod.type === 'text') {
    const finishTextEdit = () => {
      setIsFocused(false);
      onFinishUpdate?.({ backgroundColor: 'transparent' });
    };
    const isTyping = isFocused || !!isDrawingThis || (isSelected && currentTool === 'text');
    const isFormatSelected = isSelected && !isFocused && !isDrawingThis;
    const showTextChrome = isTyping || isFormatSelected;

    const startTextMove = (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();
      interactingRef.current = true;
      setTextPendingDrag(false);
      onSelect(mod.id);
      setIsDragging(true);
      setDragStart({
        x: e.clientX,
        y: e.clientY,
        modX: mod.x,
        modY: mod.y,
        modW: mod.width || 150,
        modH: mod.height || 30,
        modRot: mod.rotation || 0,
        modSX: mod.startX || 0,
        modSY: mod.startY || 0,
        modEX: mod.endX || 0,
        modEY: mod.endY || 0,
      });
    };

    const startTextResize = (e: React.PointerEvent, dir: string) => {
      e.stopPropagation();
      e.preventDefault();
      interactingRef.current = true;
      setTextPendingDrag(false);
      onSelect(mod.id);
      setResizeDir(dir);
      setDragStart({
        x: e.clientX,
        y: e.clientY,
        modX: mod.x,
        modY: mod.y,
        modW: mod.width || 150,
        modH: mod.height || 30,
        modRot: mod.rotation || 0,
        modSX: mod.startX || 0,
        modSY: mod.startY || 0,
        modEX: mod.endX || 0,
        modEY: mod.endY || 0,
      });
    };

    const TextMoveEdge = ({ className }: { className: string }) => (
      <div
        className={cn(
          'absolute z-[55] touch-none',
          isDragging ? 'cursor-grabbing' : 'cursor-grab',
          className,
        )}
        onPointerDown={startTextMove}
      />
    );

    const TextResizeHandle = ({ dir }: { dir: string }) => {
      const posClasses: Record<string, string> = {
        nw: '-top-2 -left-2 cursor-nw-resize',
        ne: '-top-2 -right-2 cursor-ne-resize',
        sw: '-bottom-2 -left-2 cursor-sw-resize',
        se: '-bottom-2 -right-2 cursor-se-resize',
      };
      return (
        <div
          onPointerDown={(e) => startTextResize(e, dir)}
          className={cn(
            'absolute w-5 h-5 bg-white border-2 border-blue-600 rounded-full z-[65] touch-none',
            posClasses[dir],
          )}
        />
      );
    };

    return (
      <div 
        style={{
          position: 'absolute',
          left: mod.x * scale,
          top: mod.y * scale,
          pointerEvents: interactive ? 'auto' : 'none',
          zIndex: getStackZIndex(stackIndex, isSelected, isDrawingThis),
          width: (mod.width || 150) * scale,
          height: (mod.height || 30) * scale,
          minWidth: 40 * scale,
          minHeight: 20 * scale,
          transform: `rotate(${mod.rotation || 0}deg)`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          boxSizing: 'border-box',
          touchAction: 'none',
          backgroundColor: showTextChrome ? (isTyping ? 'rgba(0, 122, 255, 0.14)' : 'rgba(0, 122, 255, 0.06)') : 'transparent',
          border: isTyping
            ? '2px dotted #007AFF'
            : isFormatSelected
              ? '1px dashed rgba(0, 122, 255, 0.55)'
              : '2px solid transparent',
          borderRadius: '4px',
          boxShadow: isTyping ? '0 0 0 1px rgba(0, 122, 255, 0.25)' : 'none',
          transition: 'background-color 0.15s, border-color 0.15s, box-shadow 0.15s',
        }}
        onPointerDown={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          onSelect(mod.id);
          if (!isTyping) {
            focusTextarea();
          }
        }}
      >
        {showTextChrome && (
          <>
            <TextMoveEdge className="left-4 right-4 top-0 h-5" />
            <TextMoveEdge className="left-4 right-4 bottom-0 h-5" />
            <TextMoveEdge className="left-0 top-4 bottom-4 w-5" />
            <TextMoveEdge className="right-0 top-4 bottom-4 w-5" />
            <TextResizeHandle dir="nw" />
            <TextResizeHandle dir="ne" />
            <TextResizeHandle dir="sw" />
            <TextResizeHandle dir="se" />
          </>
        )}
        <div className="relative w-full h-full flex items-center px-2 py-2">
          <textarea 
            ref={textareaRef}
            value={mod.content}
            placeholder={isTyping ? 'Type here…' : undefined}
            onChange={(e) => onUpdate({ content: e.target.value })}
            onMouseDown={(e) => {
              e.stopPropagation();
              onSelect(mod.id);
              focusTextarea();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(mod.id);
              focusTextarea();
            }}
            onFocus={() => setIsFocused(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                finishTextEdit();
                onSelect(null);
                onSetTool?.('select');
              }
            }}
            onBlur={() => {
              requestAnimationFrame(() => {
                if (interactingRef.current) return;
                if (isSelected) {
                  finishTextEdit();
                }
              });
            }}
            className="border-none outline-none focus:ring-0 p-1 w-full h-full resize-none overflow-y-auto placeholder:text-blue-500/70 cursor-text"
            style={{ 
              background: 'transparent',
              fontSize: (mod.fontSize || 12) * scale, 
              color: mod.color,
              lineHeight: 1.2,
              textAlign: 'left',
              fontWeight: mod.bold ? 'bold' : 'normal',
              fontStyle: mod.italic ? 'italic' : 'normal',
              fontFamily: (() => {
                const family = normalizePdfFontFamily(mod.fontFamily);
                return family === 'Courier'
                  ? 'Courier, monospace'
                  : family === 'Times-Roman'
                    ? '"Times New Roman", Times, serif'
                    : 'Helvetica, Arial, sans-serif';
              })(),
            }}
          />
          {showTextChrome && (
            <button 
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
              onMouseDown={(e) => e.preventDefault()}
              className="absolute -top-10 left-1/2 -translate-x-1/2 bg-red-500 text-white p-1.5 rounded-full shadow-lg hover:bg-red-600 transition-all z-[70]"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
        {isTyping && !mod.content && (
          <p
            className="absolute left-0 w-full text-center text-[10px] text-blue-600/80 pointer-events-none z-[60] whitespace-nowrap"
            style={{ top: '100%', marginTop: 4 * scale }}
          >
            Enter to finish · Shift+Enter for new line
          </p>
        )}
        {showTextChrome && <RotateHandle />}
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
          pointerEvents: interactive ? 'auto' : 'none',
        }} 
        onPointerDown={handleMouseDown}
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
        {isSelected && !isArrow && <RotateHandle />}
      </div>
    );
  }

  if (mod.type === 'brush' || mod.type === 'highlighter') {
    const isHighlighter = mod.type === 'highlighter';
    return (
      <div 
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: '100%',
          height: '100%',
          pointerEvents: interactive && isSelected ? 'auto' : 'none',
          zIndex: getStackZIndex(stackIndex, isSelected, isDrawingThis),
        }}
        onClick={handleClick}
      >
        <svg 
          style={{
            width: '100%',
            height: '100%',
            overflow: 'visible',
            mixBlendMode: isHighlighter ? 'multiply' : undefined,
          }}
        >
          <polyline
            points={mod.points?.map(p => `${p.x * scale},${p.y * scale}`).join(' ')}
            fill="none"
            stroke={mod.color || (isHighlighter ? '#FFFF00' : 'white')}
            strokeWidth={(mod.width || (isHighlighter ? 15 : 10)) * scale}
            strokeOpacity={isHighlighter ? (mod.opacity !== undefined ? mod.opacity : 0.35) : (mod.opacity !== undefined ? mod.opacity : 1)}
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
        onPointerDown={handleMouseDown}
        onClick={handleClick}
        className="group hover:border-blue-200 transition-colors touch-none"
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
