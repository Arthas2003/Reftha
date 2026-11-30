import React, { useState, useRef, useEffect } from 'react';
import type { Board, CanvasTool, CardType } from '../types';
import {
  Plus,
  Search,
  ZoomIn,
  ZoomOut,
  FolderOpen,
  Download,
  MousePointer2,
  Hand,
  Type,
  Video,
  Image as ImageIcon,
  RotateCcw,
  RotateCw,
  GripVertical,
  ChevronLeft,
  LayoutGrid
} from 'lucide-react';
import { useLiquidGlass } from '../utils/liquidGlass';
import { CardThumb } from './CardThumb';
import { GlassSelect } from './GlassSelect';

interface Props {
  onGoHome?: () => void;
  boards: Board[];
  activeBoardId: string;
  onSelectBoard: (id: string) => void;
  onCreateBoard: (name: string) => void;
  onOpenAddModal: (tab: CardType) => void;
  activeTool: CanvasTool;
  onSelectTool: (tool: CanvasTool) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onExportData: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

export const Toolbar: React.FC<Props> = ({
  onGoHome,
  boards,
  activeBoardId,
  onSelectBoard,
  onCreateBoard,
  onOpenAddModal,
  activeTool,
  onSelectTool,
  searchQuery,
  onSearchChange,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onExportData,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false
}) => {
  const {
    updateSettings,
    isLiquidGlass,
    getSurfaceStyle
  } = useLiquidGlass();

  const [isCreatingBoard, setIsCreatingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);

  const addMenuRef = useRef<HTMLDivElement>(null);

  const handleCreateBoardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newBoardName.trim()) {
      onCreateBoard(newBoardName.trim());
      setNewBoardName('');
      setIsCreatingBoard(false);
    }
  };

  // Close menus when clicking outside (Capture phase so stopPropagation never blocks it) or pressing Escape
  useEffect(() => {
    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (addMenuRef.current && !addMenuRef.current.contains(target)) {
        setIsAddMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDownOutside, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDownOutside, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  interface DockPosition {
    x: number;
    y: number;
  }

  interface TooltipInfo {
    name: string;
    desc: string;
    shortcut: string;
    x: number;
    y: number;
    placement: 'top' | 'bottom';
  }

  const [dockPos, setDockPos] = useState<DockPosition>(() => {
    try {
      const saved = localStorage.getItem('reftha_toolbox_pos_v3');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          return parsed;
        }
      }
    } catch {}
    return {
      x: typeof window !== 'undefined' ? (window.innerWidth - 226) / 2 : 500,
      y: typeof window !== 'undefined' ? window.innerHeight - 78 : 700
    };
  });

  const [isDraggingDock, setIsDraggingDock] = useState(false);
  const dragStartRef = useRef<{ startX: number; startY: number; dockStartX: number; dockStartY: number }>({
    startX: 0,
    startY: 0,
    dockStartX: 0,
    dockStartY: 0
  });
  const dockRef = useRef<HTMLElement>(null);

  // 0.5-Second Hover Tooltip State & Timer
  const [tooltipInfo, setTooltipInfo] = useState<TooltipInfo | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleDockPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, textarea, [data-context-menu]')) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingDock(true);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      dockStartX: dockPos.x,
      dockStartY: dockPos.y
    };
  };

  // Ensure toolbox stays within screen when window resizes
  useEffect(() => {
    const handleResize = () => {
      setDockPos((prev) => {
        const dockEl = dockRef.current;
        const dockW = dockEl?.offsetWidth || 226;
        const dockH = dockEl?.offsetHeight || 54;
        const screenW = window.innerWidth;
        const screenH = window.innerHeight;
        const TOP_MIN = 68;
        const BOTTOM_MAX = screenH - dockH - 24;
        const LEFT_MIN = 24;
        const RIGHT_MAX = screenW - dockW - 24;

        const nextX = Math.max(LEFT_MIN, Math.min(prev.x, RIGHT_MAX));
        const nextY = Math.max(TOP_MIN, Math.min(prev.y, BOTTOM_MAX));
        return { x: Math.round(nextX), y: Math.round(nextY) };
      });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Dragging & edge snapping listener for the toolbox
  useEffect(() => {
    if (!isDraggingDock) return;

    const handlePointerMove = (e: PointerEvent) => {
      const deltaX = e.clientX - dragStartRef.current.startX;
      const deltaY = e.clientY - dragStartRef.current.startY;
      let rawX = dragStartRef.current.dockStartX + deltaX;
      let rawY = dragStartRef.current.dockStartY + deltaY;

      const screenW = window.innerWidth;
      const screenH = window.innerHeight;
      const dockEl = dockRef.current;
      const dockW = dockEl?.offsetWidth || 226;
      const dockH = dockEl?.offsetHeight || 54;

      const TOP_MIN = 68;
      const BOTTOM_MAX = screenH - dockH - 24;
      const LEFT_MIN = 24;
      const RIGHT_MAX = screenW - dockW - 24;
      const CENTER_X = (screenW - dockW) / 2;

      const SNAP_DIST = 36;

      // Magnetic snap to bottom
      if (rawY >= BOTTOM_MAX - SNAP_DIST) {
        rawY = BOTTOM_MAX;
      }
      // Magnetic snap to top
      else if (rawY <= TOP_MIN + SNAP_DIST) {
        rawY = TOP_MIN;
      }

      // Magnetic snap to left
      if (rawX <= LEFT_MIN + SNAP_DIST) {
        rawX = LEFT_MIN;
      }
      // Magnetic snap to right
      else if (rawX >= RIGHT_MAX - SNAP_DIST) {
        rawX = RIGHT_MAX;
      }
      // Magnetic snap to horizontal center
      else if (Math.abs(rawX - CENTER_X) < 45) {
        rawX = CENTER_X;
      }

      // Strict boundary clamping so it never cuts off
      rawX = Math.max(LEFT_MIN, Math.min(rawX, RIGHT_MAX));
      rawY = Math.max(TOP_MIN, Math.min(rawY, BOTTOM_MAX));

      setDockPos({ x: Math.round(rawX), y: Math.round(rawY) });
    };

    const handlePointerUp = () => {
      setIsDraggingDock(false);
      try {
        setDockPos((curr) => {
          localStorage.setItem('reftha_toolbox_pos_v3', JSON.stringify(curr));
          return curr;
        });
      } catch {}
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isDraggingDock]);

  // Clean hover timer on unmount
  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  const handleToolMouseEnter = (
    e: React.MouseEvent,
    toolKey: 'add' | 'select' | 'hand' | 'text'
  ) => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
    }
    const target = e.currentTarget as HTMLElement;
    hoverTimerRef.current = setTimeout(() => {
      const rect = target.getBoundingClientRect();
      const isTop = dockPos.y < 160;
      const placement: 'top' | 'bottom' = isTop ? 'bottom' : 'top';
      const x = rect.left + rect.width / 2;
      const y = isTop ? rect.bottom + 12 : rect.top - 12;

      const toolsData = {
        add: {
          name: 'Tambah Referensi Card',
          desc: 'Tambah card referensi Video YouTube (shot timestamp) atau Gambar (ekstraksi palette warna) ke kanvas.',
          shortcut: 'Tombol [+]'
        },
        select: {
          name: 'Cursor Seleksi Box',
          desc: 'Pilih & pindahkan box atau drag area kanvas untuk multi-seleksi. Klik kanan untuk Group, Ungroup, dan Lock.',
          shortcut: 'V'
        },
        hand: {
          name: 'Handtool Kanvas',
          desc: 'Geser dan navigasi kanvas secara bebas tanpa memilih atau memindahkan box.',
          shortcut: 'H  / Spasi'
        },
        text: {
          name: 'Teks Kanvas',
          desc: 'Klik di mana saja pada kanvas untuk membuat teks baru dengan font & ukuran custom.',
          shortcut: 'T'
        }
      };

      setTooltipInfo({
        ...toolsData[toolKey],
        x,
        y,
        placement
      });
    }, 500); // 0.5 detik (500ms)
  };

  const handleToolMouseLeave = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setTooltipInfo(null);
  };

  const dockGlassStyle = getSurfaceStyle({ tintHex: '#6366f1' });

  return (
    <>
      {/* Top Header Bar: Solid Dark Matte Studio Header (Bukan Liquid Glass) */}
      <header
        data-no-drag="true"
        data-no-zoom="true"
        className="fixed top-0 left-0 right-0 z-40 h-14 bg-[#0e0e10] border-b border-white/[0.07] px-4 flex items-center justify-between select-none"
      >
        {/* Brand & Board Selector */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onGoHome}
            title="Kembali ke beranda"
            className="flex items-center gap-2 pr-3 mr-0.5 border-r border-white/10 h-8 rounded-lg text-neutral-300 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="text-[15px] font-semibold tracking-tight text-neutral-100">Reftha</span>
          </button>

          {/* Board switcher */}
          <div className="flex items-center gap-2">
            <GlassSelect
              value={activeBoardId}
              placeholder="Pilih Koleksi"
              headerTitle="Koleksi Kanvas"
              showCount
              align="left"
              leadingIcon={<FolderOpen className="w-3.5 h-3.5 text-indigo-300" />}
              trailingBadge={(() => {
                const cur = boards.find((b) => b.id === activeBoardId);
                return cur ? (
                  <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-mono text-neutral-400">
                    {cur.cards.length}
                  </span>
                ) : null;
              })()}
              triggerClassName="h-8 max-w-[240px] px-3 rounded-full text-xs font-medium"
              menuWidthClass="w-72"
              options={boards.map((b) => ({
                value: b.id,
                label: b.name,
                sublabel: `${b.cards.length} referensi`,
                leading: (
                  <div className="grid h-7 w-7 place-items-center overflow-hidden rounded-lg border border-white/10 bg-white/[0.04]">
                    {b.cards[0] ? (
                      <CardThumb card={b.cards[0]} className="h-full w-full" />
                    ) : (
                      <LayoutGrid className="h-3.5 w-3.5 text-neutral-500" />
                    )}
                  </div>
                )
              }))}
              onChange={onSelectBoard}
            />

            {isCreatingBoard ? (
              <form onSubmit={handleCreateBoardSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  autoFocus
                  placeholder="Nama Board..."
                  value={newBoardName}
                  onChange={(e) => setNewBoardName(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-black/50 border border-indigo-400 text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg text-xs bg-indigo-600 text-white font-semibold cursor-pointer"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreatingBoard(false)}
                  className="px-1.5 py-1 text-xs text-neutral-300 hover:text-white cursor-pointer"
                >
                  ✕
                </button>
              </form>
            ) : (
              <button
                onClick={() => setIsCreatingBoard(true)}
                className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-neutral-200 hover:text-white transition-colors cursor-pointer"
                title="Buat Board Baru"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Center: Search */}
        <div className="flex items-center gap-2.5 max-w-md w-full mx-4">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-300" />
            <input
              type="text"
              placeholder="Cari shot, channel (Dave2D/MKBHD), tag, atau teks..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/35 border border-white/20 text-xs text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-indigo-400 shadow-inner"
            />
            {searchQuery && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Right: Color / Glass Toggle, Zoom Controls & Export */}
        <div className="flex items-center gap-2">
          {/* Simple Sliding Color / Glass Toggle */}
          <button
            type="button"
            onClick={() =>
              updateSettings({ mode: isLiquidGlass ? 'solid-matte' : 'liquid-glass' })
            }
            title="Ubah tampilan antara Color (Solid) dan Glass"
            className="relative flex items-center h-8 p-1 rounded-full bg-white/[0.04] border border-white/12 cursor-pointer select-none"
          >
            <span
              className="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full bg-white/[0.14] border border-white/15 transition-transform duration-200"
              style={{
                transform: isLiquidGlass ? 'translateX(100%)' : 'translateX(0%)'
              }}
            />
            <span
              className={`relative z-10 w-14 text-center text-[11px] font-medium transition-colors ${
                !isLiquidGlass ? 'text-white' : 'text-neutral-400'
              }`}
            >
              Color
            </span>
            <span
              className={`relative z-10 w-14 text-center text-[11px] font-medium transition-colors ${
                isLiquidGlass ? 'text-white' : 'text-neutral-400'
              }`}
            >
              Glass
            </span>
          </button>

          <div className="flex items-center bg-black/35 border border-white/20 rounded-xl p-0.5 text-xs text-neutral-200">
            <button
              onClick={onZoomOut}
              className="p-1.5 rounded-lg hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              title="Zoom Out (-)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onResetZoom}
              className="px-2 py-0.5 font-mono text-[11px] text-neutral-100 hover:text-white cursor-pointer"
              title="Reset Zoom (100%)"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={onZoomIn}
              className="p-1.5 rounded-lg hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              title="Zoom In (+)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Undo & Redo Quick Buttons */}
          <div className="flex items-center bg-black/35 border border-white/20 rounded-xl p-0.5 text-xs text-neutral-200">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                canUndo ? 'hover:text-white hover:bg-white/15 text-neutral-200' : 'opacity-30 cursor-not-allowed text-neutral-500'
              }`}
              title="Undo (Ctrl+Z)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                canRedo ? 'hover:text-white hover:bg-white/15 text-neutral-200' : 'opacity-30 cursor-not-allowed text-neutral-500'
              }`}
              title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={onExportData}
            className="p-2 rounded-xl bg-black/35 border border-white/20 text-neutral-200 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
            title="Backup / Export Data JSON"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Canvas Floating Toolbar (Draggable, Snapping ke Kanan/Kiri/Atas/Bawah, Icon-Only, 0.5-Detik Tooltip Info) */}
      <nav
        ref={dockRef}
        aria-label="Canvas Toolbar"
        data-no-zoom="true"
        onPointerDown={handleDockPointerDown}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          ...dockGlassStyle,
          left: dockPos.x,
          top: dockPos.y,
          touchAction: 'none',
          transition: isDraggingDock ? 'none' : 'box-shadow 0.2s, border-color 0.2s'
        }}
        className={`fixed z-40 p-1.5 rounded-3xl border select-none cursor-grab active:cursor-grabbing flex items-center gap-1.5 ${
          isDraggingDock ? 'ring-2 ring-indigo-400/60 shadow-[0_0_30px_rgba(99,102,241,0.5)]' : 'shadow-2xl'
        }`}
      >
        {/* Drag Handle Grip (Snapping ke pinggir layar) */}
        <div
          onPointerDown={handleDockPointerDown}
          className="flex items-center justify-center p-1 h-full px-1.5 rounded-2xl text-white/40 hover:text-white/90 hover:bg-white/10 cursor-grab active:cursor-grabbing transition-colors"
          title="Drag untuk memindahkan toolbox (Snapping ke pinggir layar)"
        >
          <GripVertical className="w-4 h-4" />
        </div>

        <div className="w-px h-6 bg-white/20 mx-0.5" />

        {/* 1. Tombol Tambah (Icon-Only + Popover Video / Image) */}
        <div ref={addMenuRef} className="relative">
          {isAddMenuOpen && (
            <div
              data-no-drag="true"
              data-no-zoom="true"
              style={getSurfaceStyle({ elevated: true, tintHex: '#6366f1' })}
              className={`absolute z-50 w-56 p-2 rounded-2xl border shadow-2xl flex flex-col gap-1 ${
                dockPos.y < 220 ? 'top-full left-0 mt-3' : 'bottom-full left-0 mb-3'
              }`}
            >
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-300">
                Tambah Referensi Card
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddMenuOpen(false);
                  handleToolMouseLeave();
                  onOpenAddModal('youtube');
                }}
                className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-neutral-100 hover:bg-white/15 transition-colors cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-red-500/25 border border-red-400/45 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Video className="w-4 h-4 text-red-300" />
                </div>
                <div>
                  <span className="block font-semibold text-white">Card Video</span>
                  <span className="block text-[10px] text-neutral-300">YouTube Shot & Timestamp</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsAddMenuOpen(false);
                  handleToolMouseLeave();
                  onOpenAddModal('image');
                }}
                className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-neutral-100 hover:bg-white/15 transition-colors cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-emerald-500/25 border border-emerald-400/45 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <ImageIcon className="w-4 h-4 text-emerald-300" />
                </div>
                <div>
                  <span className="block font-semibold text-white">Card Image</span>
                  <span className="block text-[10px] text-neutral-300">Gambar & Auto Color Palette</span>
                </div>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setIsAddMenuOpen((prev) => !prev);
              handleToolMouseLeave();
            }}
            onMouseEnter={(e) => handleToolMouseEnter(e, 'add')}
            onMouseLeave={handleToolMouseLeave}
            aria-label="1. Tambah Referensi Card"
            className={`relative w-10 h-10 rounded-2xl flex items-center justify-center bg-neutral-100 text-neutral-900 border border-white/25 transition-transform cursor-pointer shadow-sm ${
              isAddMenuOpen ? 'scale-105 ring-2 ring-white/40' : 'hover:scale-105 hover:bg-white'
            }`}
          >
            <Plus className={`w-4 h-4 transition-transform duration-200 ${isAddMenuOpen ? 'rotate-45' : ''}`} />
          </button>
        </div>

        {/* 2. Cursor (Select Tool - Single & Drag Multi-Selection + Right Click Group/Ungroup/Lock) */}
        <button
          type="button"
          onClick={() => {
            onSelectTool('select');
            handleToolMouseLeave();
          }}
          onMouseEnter={(e) => handleToolMouseEnter(e, 'select')}
          onMouseLeave={handleToolMouseLeave}
          aria-label="2. Cursor Seleksi Box (V)"
          style={
            activeTool === 'select'
              ? {
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(240,242,255,0.9) 100%)',
                  boxShadow:
                    'inset 0 1.5px 2px rgba(255,255,255,1), 0 4px 14px rgba(255,255,255,0.3)'
                }
              : undefined
          }
          className={`relative w-10 h-10 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
            activeTool === 'select'
              ? 'text-neutral-950 border border-white scale-105 shadow-md'
              : 'text-neutral-200 hover:text-white hover:bg-white/15 border border-transparent'
          }`}
        >
          <MousePointer2 className="w-4 h-4" />
        </button>

        {/* 3. Handtool (Pan & Navigate Canvas) */}
        <button
          type="button"
          onClick={() => {
            onSelectTool('hand');
            handleToolMouseLeave();
          }}
          onMouseEnter={(e) => handleToolMouseEnter(e, 'hand')}
          onMouseLeave={handleToolMouseLeave}
          aria-label="3. Handtool Geser Kanvas (H)"
          style={
            activeTool === 'hand'
              ? {
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(240,242,255,0.9) 100%)',
                  boxShadow:
                    'inset 0 1.5px 2px rgba(255,255,255,1), 0 4px 14px rgba(255,255,255,0.3)'
                }
              : undefined
          }
          className={`relative w-10 h-10 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
            activeTool === 'hand'
              ? 'text-neutral-950 border border-white scale-105 shadow-md'
              : 'text-neutral-200 hover:text-white hover:bg-white/15 border border-transparent'
          }`}
        >
          <Hand className="w-4 h-4" />
        </button>

        {/* 4. Text (Add Text on Canvas) */}
        <button
          type="button"
          onClick={() => {
            onSelectTool('text');
            handleToolMouseLeave();
          }}
          onMouseEnter={(e) => handleToolMouseEnter(e, 'text')}
          onMouseLeave={handleToolMouseLeave}
          aria-label="4. Tambah Teks di Kanvas (T)"
          style={
            activeTool === 'text'
              ? {
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(240,242,255,0.9) 100%)',
                  boxShadow:
                    'inset 0 1.5px 2px rgba(255,255,255,1), 0 4px 14px rgba(255,255,255,0.3)'
                }
              : undefined
          }
          className={`relative w-10 h-10 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
            activeTool === 'text'
              ? 'text-neutral-950 border border-white scale-105 shadow-md'
              : 'text-neutral-200 hover:text-white hover:bg-white/15 border border-transparent'
          }`}
        >
          <Type className="w-4 h-4" />
        </button>
      </nav>

      {/* 2-Second Hover Tooltip Popup (Nama, Fungsi & Shortcut) */}
      {tooltipInfo && (
        <div
          data-no-drag="true"
          data-no-zoom="true"
          style={{
            ...getSurfaceStyle({ elevated: true, tintHex: '#6366f1' }),
            position: 'fixed',
            left: tooltipInfo.x,
            top: tooltipInfo.y,
            transform:
              tooltipInfo.placement === 'top'
                ? 'translate(-50%, -100%)'
                : tooltipInfo.placement === 'bottom'
                ? 'translate(-50%, 0)'
                : tooltipInfo.placement === 'left'
                ? 'translate(-100%, -50%)'
                : 'translate(0, -50%)',
            pointerEvents: 'none',
            zIndex: 9999
          }}
          className="w-60 p-3 rounded-2xl border border-white/25 shadow-[0_20px_50px_rgba(0,0,0,0.85)] text-left select-none animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-bold text-white tracking-tight flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]" />
              {tooltipInfo.name}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-white/15 text-[10px] font-mono font-bold text-indigo-200 border border-white/20">
              {tooltipInfo.shortcut}
            </span>
          </div>
          <p className="text-[11px] text-neutral-300 leading-relaxed font-normal">
            {tooltipInfo.desc}
          </p>
        </div>
      )}
    </>
  );
};
