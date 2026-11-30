import React, { useState } from 'react';
import type { ColorCardData, BentoShape, CardAccentColor, BoxStyleMode } from '../../types';
import { Palette, Trash2, Check } from 'lucide-react';
import {
  BentoCardControls,
  CardHeaderStyleButtons,
  LiquidGlassOverlay
} from './BentoCardControls';
import { getCardTheme, hexToRgba } from '../../utils/bentoTheme';
import { useLiquidGlass } from '../../utils/liquidGlass';
import { getCardUiScale } from '../../utils/cardUiScale';

interface Props {
  card: ColorCardData;
  onUpdate: (updated: ColorCardData) => void;
  onDelete: (id: string) => void;
  isSelected?: boolean;
  viewportZoom?: number;
}

export const ColorSwatchCard: React.FC<Props> = ({
  card,
  onUpdate,
  onDelete,
  isSelected,
  viewportZoom = 1
}) => {
  const { settings } = useLiquidGlass();
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  const theme = getCardTheme({
    accentColor: card.accentColor,
    boxStyleMode: card.boxStyleMode || 'glass',
    glassOpacity: card.glassOpacity ?? 65,
    customColor: card.customColor,
    globalSettings: settings
  });

  const copyHex = (hex: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1500);
  };

  const handleSelectShape = (
    shape: BentoShape,
    dimensions?: { width: number; height: number }
  ) => {
    onUpdate({
      ...card,
      bentoShape: shape,
      width: dimensions ? dimensions.width : card.width,
      height: dimensions ? dimensions.height : undefined
    });
  };

  const handleUpdateStyle = (updates: {
    boxStyleMode: BoxStyleMode;
    glassOpacity: number;
    customColor: string;
    accentColor: CardAccentColor;
  }) => {
    onUpdate({
      ...card,
      ...updates
    });
  };

  const uiScale = getCardUiScale(card.width || 280, viewportZoom, 175);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`group relative flex flex-col rounded-3xl border ${theme.container} ${
        isSelected ? 'ring-2 ring-white/80' : ''
      }`}
      style={{
        width: card.width || 280,
        height: card.height ? card.height : undefined,
        ...theme.style
      }}
    >
      {/* Liquid Glass Specular Rim & Bloom */}
      <LiquidGlassOverlay
        isGlass={theme.isGlass}
        baseHex={theme.baseHex}
        opacity={theme.opacity}
      />

      {/* Floating Bento Controls */}
      <BentoCardControls
        currentShape={card.bentoShape}
        onSelectShape={handleSelectShape}
        showControls={isHovered || isSelected}
        locked={card.locked}
        uiScale={uiScale}
      />

      {/* Top Header Bar */}
      <div
        className={`relative z-20 flex items-center justify-between gap-2 border-b rounded-t-3xl handle ${
          card.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        } ${theme.header}`}
        style={{
          ...theme.headerStyle,
          padding: `${Math.round(10 * uiScale)}px ${Math.round(14 * uiScale)}px`
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="flex items-center justify-center rounded-full border shrink-0"
            style={{
              width: Math.round(26 * uiScale),
              height: Math.round(26 * uiScale),
              backgroundColor: hexToRgba(theme.baseHex, 0.22),
              borderColor: 'rgba(255,255,255,0.12)'
            }}
          >
            <Palette
              style={{
                width: Math.round(14 * uiScale),
                height: Math.round(14 * uiScale)
              }}
              className="text-white"
            />
          </div>
          <span
            style={{ fontSize: Math.round(12 * uiScale) }}
            className={`font-bold truncate ${theme.title}`}
          >
            {card.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <CardHeaderStyleButtons
            currentAccent={card.accentColor}
            boxStyleMode={card.boxStyleMode || 'glass'}
            glassOpacity={card.glassOpacity ?? 65}
            customColor={card.customColor}
            uiScale={uiScale}
            onUpdateStyle={handleUpdateStyle}
          />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(card.id);
            }}
            style={{
              width: Math.round(28 * uiScale),
              height: Math.round(28 * uiScale)
            }}
            className="flex items-center justify-center rounded-lg opacity-70 hover:opacity-100 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            title="Hapus Swatch"
          >
            <Trash2
              style={{
                width: Math.round(15 * uiScale),
                height: Math.round(15 * uiScale)
              }}
            />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="relative z-10 p-3.5 space-y-3 flex-1 flex flex-col justify-between rounded-b-3xl overflow-hidden">
        {/* Swatches preview */}
        <div
          className="grid grid-cols-5 gap-1.5 h-16 rounded-2xl overflow-hidden p-1.5 bg-black/40 border"
          style={{
            borderColor: 'rgba(255,255,255,0.08)'
          }}
        >
          {card.hexColors.map((color, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => copyHex(color, e)}
              className="group/item relative h-full rounded-xl transition-transform hover:scale-105 flex items-center justify-center focus:outline-none cursor-pointer border border-white/15"
              style={{ backgroundColor: color }}
              title={`Copy ${color}`}
            >
              {copiedHex === color && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 rounded-xl">
                  <Check className="w-3 h-3 text-emerald-400" />
                </div>
              )}
            </button>
          ))}
        </div>

        {/* Hex codes listed */}
        <div className={`flex justify-between items-center text-[10px] font-mono px-1 ${theme.subtext}`}>
          {card.hexColors.map((color, idx) => (
            <span key={idx}>{color.toUpperCase()}</span>
          ))}
        </div>

        {card.description && (
          <p className={`text-xs leading-relaxed italic line-clamp-2 ${theme.subtext}`}>
            {card.description}
          </p>
        )}
      </div>
    </div>
  );
};
