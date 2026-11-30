import React, { useEffect, useRef, useState } from 'react';
import type { YouTubeCardData, BentoShape, CardAccentColor, BoxStyleMode } from '../../types';
import {
  formatTimestamp,
  getYouTubeThumbnail,
  parseYouTubeUrl,
  fetchYouTubeFrameAtTimestamp
} from '../../utils/youtube';
import {
  Play,
  ExternalLink,
  Video,
  Tag,
  Trash2,
  Camera,
  Compass,
  SunMedium,
  Clipboard,
  Check,
  MonitorPlay,
  Image as ImageIcon,
  Clock
} from 'lucide-react';
import {
  BentoCardControls,
  CardHeaderStyleButtons,
  LiquidGlassOverlay
} from './BentoCardControls';
import { CardHeaderNotesButton } from './CardHeaderNotesButton';
import { getCardTheme, hexToRgba } from '../../utils/bentoTheme';
import { useLiquidGlass } from '../../utils/liquidGlass';
import { getImageDimensions, YOUTUBE_CARD_H_PAD, YOUTUBE_CARD_V_CHROME } from '../../utils/mediaSize';
import { getCardUiScale } from '../../utils/cardUiScale';
import type { ImageViewerTarget } from '../ImageViewerModal';

interface Props {
  card: YouTubeCardData;
  onUpdate: (updated: YouTubeCardData) => void;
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

export const YouTubeCard: React.FC<Props> = ({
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
  const [viewMode, setViewMode] = useState<'embed' | 'thumbnail'>(() =>
    card.customThumbnail ? 'thumbnail' : 'embed'
  );
  const [shouldAutoFreeze, setShouldAutoFreeze] = useState(
    () => !card.customThumbnail && card.timestamp > 0
  );
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const thumbClickTimerRef = useRef<number | null>(null);
  const hasFrozenRef = useRef(false);
  const fetchedFrameRef = useRef(false);
  const [localNoteOpen, setLocalNoteOpen] = useState(false);
  const [pasteSuccess, setPasteSuccess] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (thumbClickTimerRef.current) {
        window.clearTimeout(thumbClickTimerRef.current);
      }
    };
  }, []);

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

  const cleanVideoId = card.videoId
    ? parseYouTubeUrl(card.videoId).videoId ||
      card.videoId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 11)
    : '';

  // Auto-upgrade timestamped YouTube cards that only have the default cover thumbnail or none
  useEffect(() => {
    const isDefaultCover =
      !card.customThumbnail || card.customThumbnail.includes('img.youtube.com/vi/');
    if (!cleanVideoId || card.timestamp <= 0 || !isDefaultCover || fetchedFrameRef.current) return;
    fetchedFrameRef.current = true;
    let cancelled = false;
    fetchYouTubeFrameAtTimestamp(cleanVideoId, card.timestamp).then((frame) => {
      if (!cancelled && frame?.frameDataUrl) {
        onUpdate({
          ...card,
          customThumbnail: frame.frameDataUrl
        });
        setViewMode('thumbnail');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cleanVideoId, card.timestamp, card.customThumbnail]);

  const embedUrl = shouldAutoFreeze
    ? `https://www.youtube.com/embed/${cleanVideoId}?start=${card.timestamp}&autoplay=1&mute=1&enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`
    : `https://www.youtube.com/embed/${cleanVideoId}?start=${card.timestamp}&autoplay=1&rel=0`;

  useEffect(() => {
    if (viewMode !== 'embed' || !shouldAutoFreeze || card.rawEmbedHtml) return;

    const handleMessage = (event: MessageEvent) => {
      if (!event.origin.includes('youtube.com') && !event.origin.includes('youtube-nocookie.com')) {
        return;
      }
      if (event.source !== iframeRef.current?.contentWindow) return;

      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        const playerState =
          data?.event === 'onStateChange'
            ? data?.info
            : data?.event === 'infoDelivery'
              ? data?.info?.playerState
              : undefined;

        if (playerState === 1 && !hasFrozenRef.current) {
          hasFrozenRef.current = true;
          const win = iframeRef.current?.contentWindow;
          win?.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), '*');
          win?.postMessage(JSON.stringify({ event: 'command', func: 'unMute', args: [] }), '*');
        }
      } catch {
        // Ignore non-JSON messages
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [viewMode, shouldAutoFreeze, card.rawEmbedHtml]);

  const handleIframeLoad = () => {
    if (!shouldAutoFreeze) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'listening', id: card.id }), '*');
    win.postMessage(
      JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
      '*'
    );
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

  const applyCustomThumbnailDataUrl = async (dataUrl: string) => {
    const dims = await getImageDimensions(dataUrl);
    const nextRatio = dims ? dims.width / dims.height : card.aspectRatio;
    const curW = card.width || 380;
    const nextH = nextRatio
      ? Math.round((curW - YOUTUBE_CARD_H_PAD) / nextRatio + YOUTUBE_CARD_V_CHROME)
      : card.height;
    onUpdate({
      ...card,
      customThumbnail: dataUrl,
      aspectRatio: nextRatio,
      height: nextH,
      bentoShape: 'custom'
    });
    setViewMode('thumbnail');
  };

  const handlePasteFrameToCard = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        for (const type of item.types) {
          if (type.startsWith('image/')) {
            const blob = await item.getType(type);
            const reader = new FileReader();
            reader.onload = async (event) => {
              if (event.target?.result) {
                await applyCustomThumbnailDataUrl(event.target.result as string);
                setPasteSuccess(true);
                setTimeout(() => setPasteSuccess(false), 2000);
              }
            };
            reader.readAsDataURL(blob);
            return;
          }
        }
      }
      alert(
        'Tidak ada gambar di clipboard. Di YouTube, klik kanan dua kali pada video lalu pilih "Copy video frame".'
      );
    } catch {
      alert('Clipboard tidak dapat dibaca otomatis.');
    }
  };

  const handleFileUploadToCard = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        if (event.target?.result) {
          await applyCustomThumbnailDataUrl(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const displayThumbnail = card.customThumbnail || getYouTubeThumbnail(cleanVideoId);

  const cleanTitle = card.title.includes('title=')
    ? card.title.match(/title=["']([^"']+)["']/i)?.[1] || card.title
    : card.title;

  const isShortsUrl = /youtube\.com\/shorts\//i.test(card.youtubeUrl || '');
  const resolvedAspectRatio = card.aspectRatio || (isShortsUrl ? 9 / 16 : 16 / 9);
  const usesNaturalRatioBox = Boolean(card.aspectRatio);
  const uiScale = getCardUiScale(card.width || 380, viewportZoom, 245);

  return (
    <div
      ref={cardRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`group relative flex flex-col rounded-3xl border ${theme.container} ${
        isSelected ? 'ring-2 ring-white/80' : ''
      }`}
      style={{
        width: card.width || 380,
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
            <Video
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
            {card.channelName || 'YouTube Video'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mode Switcher Button: Embed Player vs Image */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setViewMode(viewMode === 'embed' ? 'thumbnail' : 'embed');
            }}
            title={viewMode === 'embed' ? 'Ganti ke Tampilan Gambar' : 'Ganti ke Pemutar Embed'}
            style={{
              fontSize: Math.round(10 * uiScale),
              padding: `${Math.round(3 * uiScale)}px ${Math.round(8 * uiScale)}px`
            }}
            className="flex items-center gap-1 rounded-full font-semibold bg-black/40 hover:bg-black/60 text-white border border-white/15 transition-colors cursor-pointer"
          >
            {viewMode === 'embed' ? (
              <>
                <ImageIcon
                  style={{
                    width: Math.round(11 * uiScale),
                    height: Math.round(11 * uiScale)
                  }}
                  className="opacity-80"
                />
                <span>Gambar</span>
              </>
            ) : (
              <>
                <MonitorPlay
                  style={{
                    width: Math.round(11 * uiScale),
                    height: Math.round(11 * uiScale)
                  }}
                  className="text-indigo-300"
                />
                <span>Embed</span>
              </>
            )}
          </button>

          <CardHeaderNotesButton
            notes={card.notes || ''}
            isOpen={noteOpen}
            uiScale={uiScale}
            onToggle={handleToggleNote}
            onClose={handleCloseNote}
            onSave={handleSaveNotes}
            onExpandToSideBox={handleExpandNotes}
          />

          {/* Direct Solid / Liquid Glass Toggle + Circular Pencil Color Menu */}
          <CardHeaderStyleButtons
            currentAccent={card.accentColor}
            boxStyleMode={card.boxStyleMode || 'glass'}
            glassOpacity={card.glassOpacity ?? 65}
            customColor={card.customColor}
            uiScale={uiScale}
            onUpdateStyle={handleUpdateStyle}
          />

          <a
            href={card.youtubeUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Buka langsung di YouTube pada detik ini"
            style={{
              width: Math.round(28 * uiScale),
              height: Math.round(28 * uiScale)
            }}
            className="flex items-center justify-center rounded-lg text-inherit opacity-75 hover:opacity-100 hover:bg-white/10 transition-all"
          >
            <ExternalLink
              style={{
                width: Math.round(15 * uiScale),
                height: Math.round(15 * uiScale)
              }}
            />
          </a>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(card.id);
            }}
            title="Hapus referensi"
            style={{
              width: Math.round(28 * uiScale),
              height: Math.round(28 * uiScale)
            }}
            className="flex items-center justify-center rounded-lg text-inherit opacity-70 hover:opacity-100 hover:text-red-400 hover:bg-red-500/10 transition-all cursor-pointer"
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
        {/* Media Box: Direct Embed or Thumbnail */}
        <div
          className={`relative w-full p-2.5 pb-0 flex flex-col ${
            usesNaturalRatioBox ? '' : 'flex-1 min-h-[160px]'
          }`}
        >
          <div
            data-media-box="true"
            data-media-aspect={resolvedAspectRatio}
            className={`relative w-full bg-black/60 rounded-2xl overflow-hidden group/media border ${
              usesNaturalRatioBox ? '' : 'flex-1'
            }`}
            style={{
              aspectRatio: usesNaturalRatioBox ? String(card.aspectRatio) : undefined,
              borderColor: 'rgba(255,255,255,0.08)',
              boxShadow: '0 6px 18px rgba(0,0,0,0.5)'
            }}
          >
            {viewMode === 'embed' ? (
              card.rawEmbedHtml ? (
                <div
                  className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0"
                  dangerouslySetInnerHTML={{
                    __html: card.rawEmbedHtml
                      .replace(/width=["']\d+["']/gi, 'width="100%"')
                      .replace(/height=["']\d+["']/gi, 'height="100%"')
                      .replace(/&amp;/g, '&')
                  }}
                />
              ) : (
                <iframe
                  ref={iframeRef}
                  src={embedUrl}
                  title={cleanTitle}
                  onLoad={handleIframeLoad}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              )
            ) : (
              <div
                className="relative w-full h-full cursor-pointer group/thumb"
                onClick={(e) => {
                  e.stopPropagation();
                  if (thumbClickTimerRef.current) {
                    window.clearTimeout(thumbClickTimerRef.current);
                  }
                  thumbClickTimerRef.current = window.setTimeout(() => {
                    thumbClickTimerRef.current = null;
                    setShouldAutoFreeze(false);
                    setViewMode('embed');
                  }, 210);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (thumbClickTimerRef.current) {
                    window.clearTimeout(thumbClickTimerRef.current);
                    thumbClickTimerRef.current = null;
                  }
                  onOpenImageViewer?.({
                    cardId: card.id,
                    imageUrl: displayThumbnail,
                    title: cleanTitle,
                    subtitle: card.channelName || 'YouTube Frame',
                    sourceUrl: card.youtubeUrl,
                    notes: card.notes
                  });
                }}
                title="Klik untuk putar · Double-klik untuk preview gambar"
              >
                <img
                  src={displayThumbnail}
                  alt={card.title}
                  draggable={false}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover/thumb:scale-105"
                />
                <div className="absolute inset-0 bg-black/30 group-hover/thumb:bg-black/15 transition-colors flex items-center justify-center">
                  <div
                    className="flex items-center justify-center w-12 h-12 rounded-full text-white transform transition-transform group-hover/thumb:scale-105 border border-white/20 bg-black/40 backdrop-blur-md"
                  >
                    <Play className="w-5 h-5 ml-0.5 fill-current" />
                  </div>
                </div>

                {/* Frame status pill */}
                <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-lg bg-black/75 text-[11px] text-amber-300 font-mono font-medium backdrop-blur-md border border-white/20 flex items-center gap-1.5 shadow-lg">
                    <Clock className="w-3 h-3 text-amber-400" />
                    {formatTimestamp(card.timestamp)} ({card.timestamp}s)
                  </span>
                </div>

                {/* Quick Button to update / paste frame */}
                <div
                  className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover/media:opacity-100 transition-opacity"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={handlePasteFrameToCard}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-black/85 hover:bg-neutral-800 text-[10px] font-medium text-neutral-200 border border-white/20 backdrop-blur-md transition-colors cursor-pointer"
                    title="Paste cuplikan video dari clipboard"
                  >
                    {pasteSuccess ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Tersimpan!</span>
                      </>
                    ) : (
                      <>
                        <Clipboard className="w-3 h-3 text-indigo-400" />
                        <span>{card.customThumbnail ? 'Ganti Frame' : 'Paste Frame'}</span>
                      </>
                    )}
                  </button>

                  <label
                    className="p-1 rounded-lg bg-black/85 hover:bg-neutral-800 text-neutral-300 border border-white/20 backdrop-blur-md cursor-pointer transition-colors"
                    title="Upload screenshot dari file"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUploadToCard}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Visual Shoot Timestamp Ribbon */}
        <div
          style={{ fontSize: Math.round(11 * uiScale) }}
          className="flex items-center justify-between px-4 py-1.5 mt-2 bg-white/[0.04] border-y border-white/10 shrink-0"
        >
          <div className="flex items-center gap-1.5 font-mono text-amber-300 font-medium">
            <Clock
              style={{
                width: Math.round(14 * uiScale),
                height: Math.round(14 * uiScale)
              }}
              className="text-amber-400"
            />
            <span>
              Detik ke-{card.timestamp} ({formatTimestamp(card.timestamp)})
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setViewMode('embed');
            }}
            style={{ fontSize: Math.round(10 * uiScale) }}
            className="flex items-center gap-1 font-semibold text-white/90 hover:text-white transition-colors cursor-pointer"
          >
            <Play
              style={{
                width: Math.round(10 * uiScale),
                height: Math.round(10 * uiScale)
              }}
              className="fill-current"
            />
            <span>Putar di Detik Ini</span>
          </button>
        </div>

        {/* Card Content & Metadata */}
        <div
          style={{ padding: Math.round(16 * uiScale) }}
          className="space-y-2.5 shrink-0"
        >
          {/* Title */}
          <h4
            style={{ fontSize: Math.round(14 * uiScale) }}
            className={`leading-snug line-clamp-2 ${theme.title}`}
          >
            {cleanTitle}
          </h4>

          {/* Shot Attributes Badges */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {card.shotType && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-medium bg-amber-500/20 text-amber-200 border border-amber-400/35 backdrop-blur-sm">
                <Camera className="w-3 h-3" />
                {card.shotType}
              </span>
            )}
            {card.cameraMovement && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-medium bg-sky-500/20 text-sky-200 border border-sky-400/35 backdrop-blur-sm">
                <Compass className="w-3 h-3" />
                {card.cameraMovement}
              </span>
            )}
            {card.lightingMood && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-medium bg-purple-500/20 text-purple-200 border border-purple-400/35 backdrop-blur-sm">
                <SunMedium className="w-3 h-3" />
                {card.lightingMood}
              </span>
            )}
          </div>

          {/* Tags */}
          {card.tags && card.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/10">
              <Tag className="w-3 h-3 opacity-60" />
              {card.tags.map((t, idx) => (
                <span key={idx} className={`text-[10px] px-2 py-0.5 rounded-full ${theme.badge}`}>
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
