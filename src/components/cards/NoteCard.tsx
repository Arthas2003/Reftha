import React, { useState } from 'react';
import type { NoteCardData, BentoShape, CardAccentColor, BoxStyleMode } from '../../types';
import { StickyNote, Trash2 } from 'lucide-react';
import {
  BentoCardControls,
  CardHeaderStyleButtons,
  LiquidGlassOverlay
} from './BentoCardControls';
import { getCardTheme, hexToRgba } from '../../utils/bentoTheme';
import { useLiquidGlass } from '../../utils/liquidGlass';
import { getCardUiScale } from '../../utils/cardUiScale';

interface Props {
  card: NoteCardData;
  onUpdate: (updated: NoteCardData) => void;
  onDelete: (id: string) => void;
  isSelected?: boolean;
  viewportZoom?: number;
}

export const NoteCard: React.FC<Props> = ({
  card,
  onUpdate,
  onDelete,
  isSelected,
  viewportZoom = 1
}) => {
  const { settings } = useLiquidGlass();
  const [content, setContent] = useState(card.content);
  const [isHovered, setIsHovered] = useState(false);

  const theme = getCardTheme({
    accentColor: card.accentColor,
    boxStyleMode: card.boxStyleMode || 'glass',
    glassOpacity: card.glassOpacity ?? 65,
    customColor: card.customColor,
    colorTheme: card.colorTheme,
    globalSettings: settings
  });

  const handleBlur = () => {
    onUpdate({ ...card, content });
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

  const uiScale = getCardUiScale(card.width || 340, viewportZoom, 175);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`group relative flex flex-col rounded-3xl border ${theme.container} ${
        isSelected ? 'ring-2 ring-white/80' : ''
      }`}
      style={{
        width: card.width || 340,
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
        } shrink-0 ${theme.header}`}
        style={{
          ...theme.headerStyle,
          padding: `${Math.round(10 * uiScale)}px ${Math.round(16 * uiScale)}px`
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
            <StickyNote
              style={{
                width: Math.round(14 * uiScale),
                height: Math.round(14 * uiScale)
              }}
              className="text-white"
            />
          </div>
          <span
            style={{ fontSize: Math.round(12 * uiScale) }}
            className={`font-bold tracking-wide uppercase truncate ${theme.title}`}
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
            className="flex items-center justify-center rounded-lg opacity-70 hover:opacity-100 hover:text-red-400 hover:bg-red-500/10 transition-all cursor-pointer"
            title="Hapus note"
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

      {/* Note Body */}
      <div className="relative z-10 p-4 flex-1 flex flex-col rounded-b-3xl overflow-hidden">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onBlur={handleBlur}
          placeholder="Tulis ide shoot, storyboard, checklist..."
          rows={5}
          className={`w-full flex-1 bg-transparent border-0 text-sm font-medium leading-relaxed focus:outline-none resize-none font-sans ${theme.title}`}
        />
      </div>
    </div>
  );
};
