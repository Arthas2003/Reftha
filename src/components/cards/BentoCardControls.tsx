import React, { useState, useRef } from 'react';
import type { BentoShape, CardAccentColor, BoxStyleMode } from '../../types';
import { Pencil, Lock } from 'lucide-react';
import { CardColorPickerMenu } from './CardColorPickerMenu';
import { ACCENT_COLOR_MAP, hexToRgba } from '../../utils/bentoTheme';
import { useLiquidGlass } from '../../utils/liquidGlass';

interface Props {
  currentShape?: BentoShape;
  onSelectShape: (shape: BentoShape, dimensions?: { width: number; height: number }) => void;
  showControls?: boolean;
  locked?: boolean;
  uiScale?: number;
}

/**
 * dashersw/liquid-glass-js Inspired Multi-Layer Specular Rim, Fresnel Edge & Corner Caustic Overlay
 */
export const LiquidGlassOverlay: React.FC<{
  isGlass?: boolean;
  baseHex?: string;
  opacity?: number;
}> = ({ baseHex = '#8b5cf6', opacity = 65 }) => {
  const { isLiquidGlass } = useLiquidGlass();
  if (!isLiquidGlass) return null;
  // Calm glass: one faint top highlight only. No colored rims or caustic glows.
  void baseHex;
  void opacity;
  return (
    <div className="pointer-events-none absolute inset-x-6 top-0 h-px z-0 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
  );
};

/**
 * In-Card Header Controls:
 * Circular button with Pencil icon in the center that opens the Liquid Surface Studio menu.
 */
export const CardHeaderStyleButtons: React.FC<{
  currentAccent?: CardAccentColor;
  boxStyleMode?: BoxStyleMode;
  glassOpacity?: number;
  customColor?: string;
  uiScale?: number;
  onUpdateStyle: (updates: {
    boxStyleMode: BoxStyleMode;
    glassOpacity: number;
    customColor: string;
    accentColor: CardAccentColor;
  }) => void;
}> = ({
  currentAccent = 'default',
  boxStyleMode = 'glass',
  glassOpacity = 65,
  customColor,
  uiScale = 1,
  onUpdateStyle
}) => {
  const [openMenu, setOpenMenu] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const resolvedHex =
    customColor || (currentAccent && ACCENT_COLOR_MAP[currentAccent]) || '#8b5cf6';
  const mode: BoxStyleMode = boxStyleMode || 'glass';
  const opacity = glassOpacity !== undefined ? glassOpacity : 65;

  return (
    <div
      ref={menuContainerRef}
      data-no-drag="true"
      data-no-zoom="true"
      className="relative flex items-center"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Circular Button with Pencil Icon in Center */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpenMenu((prev) => !prev);
        }}
        title="Warna & Tinta Kartu (Liquid Glass)"
        className={`rounded-full flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0 ${
          openMenu ? 'ring-1 ring-white/40' : 'hover:ring-1 hover:ring-white/25'
        }`}
        style={{
          width: Math.round(28 * uiScale),
          height: Math.round(28 * uiScale),
          background: hexToRgba(resolvedHex, 0.85),
          border: '1px solid rgba(255,255,255,0.18)'
        }}
      >
        <Pencil
          style={{
            width: Math.round(13 * uiScale),
            height: Math.round(13 * uiScale)
          }}
          className="text-white/95"
        />
      </button>

      {/* Popover Menu */}
      <CardColorPickerMenu
        isOpen={openMenu}
        onClose={() => setOpenMenu(false)}
        anchorRef={menuContainerRef}
        currentMode={mode}
        currentOpacity={opacity}
        currentColor={resolvedHex}
        currentAccent={currentAccent}
        align="right"
        onChange={onUpdateStyle}
      />
    </div>
  );
};

export const BentoCardControls: React.FC<Props> = ({
  locked = false,
  uiScale = 1
}) => {
  const cornerHit = Math.round(18 * uiScale);
  const seSize = Math.round(22 * uiScale);
  const seSvg = Math.round(11 * uiScale);
  if (locked) {
    return (
      <div
        data-no-drag="true"
        className="pointer-events-none absolute -top-3 right-4 z-40 flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/90 text-neutral-950 text-[10px] font-bold shadow-lg border border-amber-300/60"
      >
        <Lock className="w-2.5 h-2.5" />
        <span>Terkunci</span>
      </div>
    );
  }

  return (
    <>

      {/* 4 Corner Resize Handles */}
      <div
        data-resize-handle="nw"
        style={{ width: cornerHit, height: cornerHit }}
        className="absolute -top-1.5 -left-1.5 cursor-nw-resize z-30 flex items-center justify-center group/nw"
        title="Tarik sudut kiri-atas"
      />
      <div
        data-resize-handle="ne"
        style={{ width: cornerHit, height: cornerHit }}
        className="absolute -top-1.5 -right-1.5 cursor-ne-resize z-30 flex items-center justify-center group/ne"
        title="Tarik sudut kanan-atas"
      />
      <div
        data-resize-handle="sw"
        style={{ width: cornerHit, height: cornerHit }}
        className="absolute -bottom-1.5 -left-1.5 cursor-sw-resize z-30 flex items-center justify-center group/sw"
        title="Tarik sudut kiri-bawah"
      />
      <div
        data-resize-handle="se"
        style={{ width: seSize, height: seSize }}
        title="Tarik sudut kanan-bawah (Snapping otomatis)"
        className="absolute -bottom-1 -right-1 z-30 flex items-center justify-center cursor-se-resize text-white/60 hover:text-white active:text-indigo-300 transition-colors group/resize"
      >
        <svg
          width={seSvg}
          height={seSvg}
          viewBox="0 0 10 10"
          className="fill-current opacity-70 group-hover/resize:opacity-100"
        >
          <circle cx="8" cy="8" r="1.2" />
          <circle cx="8" cy="4" r="1.2" />
          <circle cx="4" cy="8" r="1.2" />
          <circle cx="8" cy="0" r="1.2" />
          <circle cx="4" cy="4" r="1.2" />
          <circle cx="0" cy="8" r="1.2" />
        </svg>
      </div>

      {/* 4 Edge Resize Bars (Top, Bottom, Left, Right) */}
      <div
        data-resize-handle="n"
        className="absolute -top-1 left-4 right-4 h-2 cursor-n-resize hover:bg-white/30 active:bg-white/50 rounded transition-colors z-20"
        title="Tarik ke atas"
      />
      <div
        data-resize-handle="s"
        className="absolute -bottom-1 left-4 right-4 h-2 cursor-s-resize hover:bg-white/30 active:bg-white/50 rounded transition-colors z-20"
        title="Tarik ke bawah"
      />
      <div
        data-resize-handle="w"
        className="absolute -left-1 top-4 bottom-4 w-2 cursor-w-resize hover:bg-white/30 active:bg-white/50 rounded transition-colors z-20"
        title="Tarik ke kiri"
      />
      <div
        data-resize-handle="e"
        className="absolute -right-1 top-4 bottom-4 w-2 cursor-e-resize hover:bg-white/30 active:bg-white/50 rounded transition-colors z-20"
        title="Tarik ke kanan"
      />
    </>
  );
};
