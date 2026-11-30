import React, { useState, useRef, useEffect } from 'react';
import type { ImageCardData, BentoShape, CardAccentColor, BoxStyleMode } from '../../types';
import { Image as ImageIcon, Trash2, Tag, Check } from 'lucide-react';
import {
  BentoCardControls,
  CardHeaderStyleButtons,
  LiquidGlassOverlay
} from './BentoCardControls';
import { CardHeaderNotesButton } from './CardHeaderNotesButton';
import { getCardTheme, hexToRgba } from '../../utils/bentoTheme';
import { useLiquidGlass } from '../../utils/liquidGlass';
import { getCardUiScale } from '../../utils/cardUiScale';
import type { ImageViewerTarget } from '../ImageViewerModal';

interface Props {
  card: ImageCardData;
  onUpdate: (updated: ImageCardData) => void;
  onDelete: (id: string) => void;
  isSelected?: boolean;
  viewportZoom?: number;
  isNoteOpen?: boolean;
  onToggleNote?: () => void;
  onCloseNote?: () => void;
  onExpandNotes?: (draftNotes?: string) => void;
  onSyncHeight?: (id: string, height: number) => void;
  onOpenImageViewer?: (target: ImageViewerTarget) => void;
}

export const ImageCard: React.FC<Props> = ({
  card,
  onUpdate,
  onDelete,
  isSelected,
  viewportZoom = 1,
  isNoteOpen,
  onToggleNote,
  onCloseNote,
  onExpandNotes,
  onSyncHeight,
  onOpenImageViewer
}) => {
  const { settings } = useLiquidGlass();
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const [localNoteOpen, setLocalNoteOpen] = useState(false);
  const [naturalAspect, setNaturalAspect] = useState<number | null>(card.aspectRatio || null);
  const [isHovered, setIsHovered] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const noteOpen = isNoteOpen !== undefined ? isNoteOpen : localNoteOpen;
  const handleToggleNote = () => {
    if (onToggleNote) onToggleNote();
    else setLocalNoteOpen((prev) => !prev);
  };
  const handleCloseNote = () => {
    if (onCloseNote) onCloseNote();
    else setLocalNoteOpen(false);
  };

  useEffect(() => {
    if (card.aspectRatio) {
      setNaturalAspect(card.aspectRatio);
    }
  }, [card.aspectRatio]);

  // Keep card.height in sync with actual rendered DOM height when aspectRatio drives height
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !card.aspectRatio || !onSyncHeight) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const measured = Math.round(entry.contentRect.height + 2);
        if (measured > 0 && Math.abs(measured - (card.height || 0)) > 2) {
          onSyncHeight(card.id, measured);
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [card.id, card.aspectRatio, card.height, onSyncHeight]);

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
    setCopiedColor(hex);
    setTimeout(() => setCopiedColor(null), 1500);
  };

  const handleSaveNotes = (nextNotes: string) => {
    onUpdate({ ...card, notes: nextNotes });
  };

  const handleExpandNotes = (draftNotes: string) => {
    if (draftNotes !== (card.notes || '')) {
      onUpdate({ ...card, notes: draftNotes });
    }
    handleCloseNote();
    onExpandNotes?.(draftNotes);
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

  const effectiveAspect = card.aspectRatio || naturalAspect || 1;
  const usesNaturalRatioBox = Boolean(card.aspectRatio);
  const uiScale = getCardUiScale(card.width || 280, viewportZoom, 185);

  return (
    <div
      ref={cardRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`group relative flex flex-col rounded-3xl border ${theme.container} ${
        isSelected ? 'ring-2 ring-white/80' : ''
      }`}
      style={{
        width: card.width || 280,
        height: usesNaturalRatioBox ? undefined : card.height ? card.height : undefined,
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
            <ImageIcon
              style={{
                width: Math.round(14 * uiScale),
                height: Math.round(14 * uiScale)
              }}
              className="text-white"
            />
          </div>
          <span
            style={{ fontSize: Math.round(12 * uiScale) }}
            className={`font-semibold truncate ${theme.title}`}
          >
            {card.author || 'Visual Image'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <CardHeaderNotesButton
            notes={card.notes || ''}
            isOpen={noteOpen}
            uiScale={uiScale}
            onToggle={handleToggleNote}
            onClose={handleCloseNote}
            onSave={handleSaveNotes}
            onExpandToSideBox={handleExpandNotes}
          />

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
            title="Hapus gambar"
            style={{
              width: Math.round(28 * uiScale),
              height: Math.round(28 * uiScale)
            }}
            className="flex items-center justify-center rounded-lg opacity-70 hover:opacity-100 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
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

      {/* Inner Content Container (Clips media to rounded bottom corners) */}
      <div className="relative z-10 flex-1 flex flex-col rounded-b-3xl overflow-hidden">
        {/* Image Container */}
        <div
          className={`relative w-full mx-auto p-2.5 pb-0 flex flex-col ${
            usesNaturalRatioBox ? '' : 'flex-1 min-h-[140px]'
          }`}
        >
          <div
            data-media-box="true"
            data-media-aspect={effectiveAspect}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onOpenImageViewer?.({
                cardId: card.id,
                imageUrl: card.imageUrl,
                title: card.title,
                subtitle: card.author || 'Visual Image',
                palette: card.palette,
                sourceUrl: card.sourceUrl,
                notes: card.notes
              });
            }}
            title="Double-klik untuk membuka jendela preview gambar"
            className={`relative w-full rounded-2xl overflow-hidden group/img border cursor-zoom-in ${
              usesNaturalRatioBox ? '' : 'flex-1'
            }`}
            style={{
              aspectRatio: usesNaturalRatioBox ? String(card.aspectRatio) : undefined,
              borderColor: 'rgba(255,255,255,0.08)',
              boxShadow: '0 6px 18px rgba(0,0,0,0.45)'
            }}
          >
            <img
              src={card.imageUrl}
              alt={card.title}
              draggable={false}
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                const nw = e.currentTarget.naturalWidth;
                const nh = e.currentTarget.naturalHeight;
                if (nw > 0 && nh > 0) {
                  setNaturalAspect(nw / nh);
                }
              }}
              className="w-full h-full object-cover transition-transform duration-300 group-hover/img:scale-105"
              loading="lazy"
            />
          </div>
        </div>

        {/* Color Palette Bar (Extracted Colors) */}
        {card.palette && card.palette.length > 0 && (
          <div
            style={{ height: Math.round(22 * uiScale) }}
            className="flex mx-3 mt-2.5 rounded-lg border border-white/15 shrink-0 overflow-hidden shadow-inner"
          >
            {card.palette.map((color, idx) => (
              <button
                key={idx}
                type="button"
                onClick={(e) => copyHex(color, e)}
                title={`Klik untuk copy ${color}`}
                className="flex-1 h-full relative group/color transition-transform hover:scale-y-125 focus:outline-none cursor-pointer"
                style={{ backgroundColor: color }}
              >
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/color:opacity-100 bg-black/50 text-[9px] font-mono text-white">
                  {copiedColor === color ? (
                    <Check className="w-2.5 h-2.5 text-emerald-400" />
                  ) : (
                    'COPY'
                  )}
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Content & Metadata */}
        <div
          style={{ padding: Math.round(14 * uiScale) }}
          className="space-y-2.5 shrink-0"
        >
          <h4
            style={{ fontSize: Math.round(14 * uiScale) }}
            className={`leading-snug line-clamp-2 ${theme.title}`}
          >
            {card.title}
          </h4>

          {/* Tags */}
          {card.tags && card.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/10">
              <Tag
                style={{
                  width: Math.round(12 * uiScale),
                  height: Math.round(12 * uiScale)
                }}
                className="opacity-60"
              />
              {card.tags.map((t, idx) => (
                <span
                  key={idx}
                  style={{ fontSize: Math.round(10 * uiScale) }}
                  className={`px-2 py-0.5 rounded-full ${theme.badge}`}
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
