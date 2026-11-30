import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FlipHorizontal2,
  ExternalLink,
  Check,
  StickyNote
} from 'lucide-react';
import { useLiquidGlass } from '../utils/liquidGlass';

export interface ImageViewerTarget {
  cardId: string;
  imageUrl: string;
  title: string;
  subtitle?: string;
  palette?: string[];
  sourceUrl?: string;
  notes?: string;
}

interface Props {
  target: ImageViewerTarget | null;
  onClose: () => void;
  onOpenNotes?: (cardId: string) => void;
}

/**
 * Full-screen reference image viewer window opened on double-click of a card's image.
 * Supports zoom, pan, horizontal flip, color palette copying, and quick jump to notes.
 */
export const ImageViewerModal: React.FC<Props> = ({ target, onClose, onOpenNotes }) => {
  const { getSurfaceStyle } = useLiquidGlass();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [flipped, setFlipped] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFlipped(false);
    setNaturalSize(null);
    setCopiedHex(null);
  }, [target?.cardId, target?.imageUrl]);

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(z * 1.2, 5));
      } else if (e.key === '-') {
        setZoom((z) => {
          const next = Math.max(z / 1.2, 0.5);
          if (next <= 1) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [target, onClose]);

  if (!target) return null;

  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => {
      const next = Math.min(Math.max(z * factor, 0.5), 5);
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || zoom <= 1) return;
    e.stopPropagation();
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const copyHex = (hex: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1500);
  };

  return createPortal(
    <div
      data-no-drag="true"
      data-no-zoom="true"
      onWheel={handleWheel}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex flex-col bg-black/88 backdrop-blur-xl select-none"
    >
      {/* Top Bar */}
      <header
        onClick={(e) => e.stopPropagation()}
        style={getSurfaceStyle({ elevated: true })}
        className="mx-4 mt-4 px-4 py-2.5 rounded-2xl border flex items-center justify-between gap-4 shrink-0"
      >
        <div className="min-w-0 flex items-center gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white truncate">{target.title}</h2>
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              {target.subtitle && <span className="truncate">{target.subtitle}</span>}
              {naturalSize && (
                <>
                  {target.subtitle && <span>·</span>}
                  <span className="font-mono text-neutral-300">
                    {naturalSize.w} × {naturalSize.h} px
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenNotes && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNotes(target.cardId);
              }}
              title="Buka Notes di Side Box"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-xs font-medium transition-colors cursor-pointer"
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span>Notes</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            title="Flip Horizontal"
            className={`p-2 rounded-xl border transition-colors cursor-pointer ${
              flipped
                ? 'bg-indigo-500/25 border-indigo-400/40 text-indigo-200'
                : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <FlipHorizontal2 className="w-4 h-4" />
          </button>

          <div className="flex items-center bg-black/40 border border-white/15 rounded-xl p-0.5 text-xs text-neutral-200">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => {
                  const next = Math.max(z / 1.25, 0.5);
                  if (next <= 1) setPan({ x: 0, y: 0 });
                  return next;
                })
              }
              title="Zoom Out (-)"
              className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Reset Zoom (0)"
              className="px-2 py-0.5 font-mono text-[11px] hover:text-white cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(z * 1.25, 5))}
              title="Zoom In (+)"
              className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {(zoom !== 1 || pan.x !== 0 || pan.y !== 0 || flipped) && (
            <button
              type="button"
              onClick={() => {
                resetView();
                setFlipped(false);
              }}
              title="Reset Tampilan"
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          {target.sourceUrl && (
            <a
              href={target.sourceUrl}
              target="_blank"
              rel="noreferrer"
              title="Buka sumber asli"
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Tutup (Esc)"
            className="p-2 rounded-xl bg-white/5 border border-white/10 text-neutral-300 hover:bg-red-500/20 hover:border-red-400/30 hover:text-red-300 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Image Stage */}
      <div
        className={`flex-1 flex items-center justify-center p-6 overflow-hidden ${
          zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
        }`}
      >
        <img
          src={target.imageUrl}
          alt={target.title}
          draggable={false}
          referrerPolicy="no-referrer"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={handleMouseDown}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (zoom > 1.05) {
              resetView();
            } else {
              setZoom(2);
            }
          }}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth > 0 && e.currentTarget.naturalHeight > 0) {
              setNaturalSize({
                w: e.currentTarget.naturalWidth,
                h: e.currentTarget.naturalHeight
              });
            }
          }}
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${flipped ? -zoom : zoom}, ${zoom})`,
            transition: isDragging ? 'none' : 'transform 140ms cubic-bezier(0.2, 0.8, 0.2, 1)'
          }}
          className="max-w-full max-h-full object-contain rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.85)] border border-white/10"
        />
      </div>

      {/* Bottom Palette Bar (if available) */}
      {target.palette && target.palette.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={getSurfaceStyle({ elevated: true })}
          className="mx-auto mb-4 px-3 py-2 rounded-2xl border flex items-center gap-2 shrink-0"
        >
          <span className="text-[11px] font-medium text-neutral-400 pr-1">Palette</span>
          {target.palette.map((color, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => copyHex(color, e)}
              title={`Copy ${color}`}
              className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] font-mono text-neutral-200 transition-colors cursor-pointer"
            >
              <span
                className="w-3.5 h-3.5 rounded-md border border-white/20"
                style={{ backgroundColor: color }}
              />
              <span>{copiedHex === color ? <Check className="w-3 h-3 text-emerald-400" /> : color}</span>
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  );
};
