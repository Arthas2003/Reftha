import React, { useState, useEffect, useRef } from 'react';
import type { CardType, CanvasCard, YouTubeCardData, ImageCardData, NoteCardData } from '../types';
import {
  parseYouTubeUrl,
  formatTimestamp,
  fetchYouTubeMetadata,
  fetchYouTubeFrameAtTimestamp,
  inferYouTubeAspectRatio
} from '../utils/youtube';
import { extractPaletteFromImage } from '../utils/colorExtractor';
import {
  IMAGE_URL_RE,
  extractImageUrlFromHtml,
  isYouTubeInput,
  readFileAsDataUrl,
  resolveImageInput
} from '../utils/capture';
import { createCloudId } from '../utils/cloudSync';
import {
  computeMediaCardDimensions,
  getImageDimensions,
  IMAGE_CARD_H_PAD,
  IMAGE_CARD_V_CHROME,
  YOUTUBE_CARD_H_PAD,
  YOUTUBE_CARD_V_CHROME
} from '../utils/mediaSize';
import { useLiquidGlass } from '../utils/liquidGlass';
import { GlassSelect } from './GlassSelect';
import { X, Video, Image as ImageIcon, StickyNote, Upload, Sparkles, Clipboard, Check, Camera, Clock } from 'lucide-react';

interface Props {
  isOpen: boolean;
  initialTab?: CardType;
  onClose: () => void;
  onAddCard: (card: CanvasCard) => void;
  canvasCenter: { x: number; y: number };
}

export const AddCardModal: React.FC<Props> = ({
  isOpen,
  initialTab = 'youtube',
  onClose,
  onAddCard,
  canvasCenter
}) => {
  const { getSurfaceStyle } = useLiquidGlass();
  const [activeTab, setActiveTab] = useState<CardType>(initialTab);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // YouTube state
  const [ytUrl, setYtUrl] = useState('');
  const [ytTitle, setYtTitle] = useState('');
  const [ytChannel, setYtChannel] = useState('');
  const [ytMinutes, setYtMinutes] = useState(0);
  const [ytSeconds, setYtSeconds] = useState(0);
  const [ytShotType, setYtShotType] = useState('Macro Texture Push-In');
  const [ytMovement, setYtMovement] = useState('Slow Motorized Slider');
  const [ytLighting, setYtLighting] = useState('Dramatic Rim Light');
  const [ytNotes, setYtNotes] = useState('');
  const [ytCustomThumbnail, setYtCustomThumbnail] = useState<string>('');
  const [ytManualThumbnail, setYtManualThumbnail] = useState(false);
  const [ytRawEmbed, setYtRawEmbed] = useState<string>('');
  const [ytAspectRatio, setYtAspectRatio] = useState<number | undefined>(undefined);
  const [copiedFrameSuccess, setCopiedFrameSuccess] = useState(false);

  const currentTimestamp = ytMinutes * 60 + ytSeconds;
  const parsedVideo = parseYouTubeUrl(ytUrl);

  // Auto-fetch exact storyboard frame for the chosen timestamp unless user manually set one
  useEffect(() => {
    if (!isOpen || !parsedVideo.videoId || currentTimestamp <= 0 || ytManualThumbnail) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchYouTubeFrameAtTimestamp(parsedVideo.videoId!, currentTimestamp).then((frame) => {
        if (!cancelled && frame?.frameDataUrl) {
          setYtCustomThumbnail(frame.frameDataUrl);
        }
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, parsedVideo.videoId, currentTimestamp, ytManualThumbnail]);

  // Image state
  const [imgUrl, setImgUrl] = useState('');
  const [resolvedImgUrl, setResolvedImgUrl] = useState('');
  const [imgSourceUrl, setImgSourceUrl] = useState('');
  const [isResolvingImg, setIsResolvingImg] = useState(false);
  const [imgPreviewError, setImgPreviewError] = useState(false);
  const [imgTitle, setImgTitle] = useState('');
  const [imgAuthor, setImgAuthor] = useState('');
  const [imgNotes, setImgNotes] = useState('');
  const [imgPalette, setImgPalette] = useState<string[]>([]);
  const [isExtractingPalette, setIsExtractingPalette] = useState(false);
  const imgResolveTimerRef = useRef<number | null>(null);
  const imgResolveSeqRef = useRef(0);
  const imgTitleRef = useRef(imgTitle);
  imgTitleRef.current = imgTitle;
  const imgAuthorRef = useRef(imgAuthor);
  imgAuthorRef.current = imgAuthor;

  useEffect(() => {
    return () => {
      if (imgResolveTimerRef.current) {
        window.clearTimeout(imgResolveTimerRef.current);
      }
    };
  }, []);

  // Note state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteTheme, setNoteTheme] = useState<'zinc' | 'amber' | 'blue' | 'purple' | 'emerald'>('amber');

  // Close modal on Escape key (R-32 Keyboard Accessibility)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Auto parse YouTube URL change (supports "Copy video URL at current time")
  const handleYtUrlChange = (val: string) => {
    setYtUrl(val);
    setYtManualThumbnail(false);
    setYtCustomThumbnail('');
    const parsed = parseYouTubeUrl(val);
    if (parsed.isIframeSnippet) {
      setYtRawEmbed(val);
    } else {
      setYtRawEmbed('');
    }
    if (parsed.videoId) {
      const min = Math.floor(parsed.timestamp / 60);
      const sec = parsed.timestamp % 60;
      setYtMinutes(min);
      setYtSeconds(sec);

      if (!ytTitle || ytTitle.startsWith('Shot Reference') || ytTitle.startsWith('YouTube Shot')) {
        setYtTitle(parsed.extractedTitle || `YouTube Shot di ${formatTimestamp(parsed.timestamp)}`);
      }

      // Auto-fetch video title, channel name, and aspect ratio via oEmbed
      fetchYouTubeMetadata(parsed.videoId).then((meta) => {
        if (meta) {
          if (!ytChannel || ytChannel === 'YouTube Creator' || ytChannel === 'Dave2D / MKBHD') {
            setYtChannel(meta.author);
          }
          if (meta.title && (!ytTitle || ytTitle.startsWith('Shot Reference') || ytTitle.startsWith('YouTube Shot'))) {
            setYtTitle(`${meta.title} (${formatTimestamp(parsed.timestamp)})`);
          }
          if (meta.aspectRatio) {
            setYtAspectRatio(meta.aspectRatio);
          }
        }
      });
    }
  };

  // Paste frame from clipboard
  const handlePasteFrame = async () => {
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        for (const type of item.types) {
          if (type.startsWith('image/')) {
            const blob = await item.getType(type);
            const reader = new FileReader();
            reader.onload = (e) => {
              if (e.target?.result) {
                setYtManualThumbnail(true);
                setYtCustomThumbnail(e.target.result as string);
                setCopiedFrameSuccess(true);
                setTimeout(() => setCopiedFrameSuccess(false), 2000);
              }
            };
            reader.readAsDataURL(blob);
            return;
          }
        }
      }
      alert('Tidak ada gambar di clipboard. Di YouTube, klik kanan dua kali pada video lalu pilih "Copy video frame".');
    } catch {
      alert('Clipboard tidak dapat dibaca otomatis. Silakan gunakan tombol Upload Screenshot.');
    }
  };

  const handleFrameFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setYtManualThumbnail(true);
          setYtCustomThumbnail(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const applyResolvedImage = async (
    imageUrl: string,
    sourceUrl = '',
    suggestedTitle?: string,
    suggestedAuthor?: string
  ) => {
    setResolvedImgUrl(imageUrl);
    setImgSourceUrl(sourceUrl);
    setImgPreviewError(false);
    if (!imgTitleRef.current && suggestedTitle) {
      setImgTitle(suggestedTitle);
    }
    if (!imgAuthorRef.current && suggestedAuthor) {
      setImgAuthor(suggestedAuthor);
    }
    setIsExtractingPalette(true);
    const palette = await extractPaletteFromImage(imageUrl, 5);
    setImgPalette(palette);
    setIsExtractingPalette(false);
  };

  // Image URL change: supports data URLs, direct image URLs, and webpage URLs (Pinterest, Behance, etc.)
  const handleImgUrlChange = (url: string) => {
    setImgUrl(url);
    setImgPreviewError(false);

    if (imgResolveTimerRef.current) {
      window.clearTimeout(imgResolveTimerRef.current);
      imgResolveTimerRef.current = null;
    }

    const seq = ++imgResolveSeqRef.current;
    const clean = url.trim();

    if (!clean) {
      setResolvedImgUrl('');
      setImgSourceUrl('');
      setImgPalette([]);
      setIsResolvingImg(false);
      return;
    }

    if (IMAGE_URL_RE.test(clean)) {
      setIsResolvingImg(false);
      void applyResolvedImage(clean);
      return;
    }

    if (/^https?:\/\/\S+$/i.test(clean)) {
      setResolvedImgUrl('');
      setImgSourceUrl('');
      setIsResolvingImg(true);
      imgResolveTimerRef.current = window.setTimeout(async () => {
        const resolved = await resolveImageInput(clean);
        if (seq !== imgResolveSeqRef.current) return;
        setIsResolvingImg(false);
        if (resolved?.imageUrl) {
          const source =
            resolved.sourceUrl && resolved.sourceUrl !== resolved.imageUrl ? resolved.sourceUrl : '';
          await applyResolvedImage(resolved.imageUrl, source, resolved.title, resolved.author);
        } else {
          setImgPreviewError(true);
        }
      }, 200);
      return;
    }

    setResolvedImgUrl('');
    setImgSourceUrl('');
    setIsResolvingImg(false);
  };

  const handleImagePasteData = async (dt: DataTransfer): Promise<boolean> => {
    const file =
      Array.from(dt.files || []).find((f) => f.type.startsWith('image/')) ||
      Array.from(dt.items || [])
        .find((item) => item.kind === 'file' && item.type.startsWith('image/'))
        ?.getAsFile() ||
      null;

    if (file) {
      const dataUrl = await readFileAsDataUrl(file);
      if (!imgTitleRef.current && file.name) {
        setImgTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
      handleImgUrlChange(dataUrl);
      return true;
    }

    const htmlImg = extractImageUrlFromHtml(dt.getData('text/html') || '');
    if (htmlImg) {
      handleImgUrlChange(htmlImg);
      return true;
    }

    return false;
  };

  const handleModalPaste = async (e: React.ClipboardEvent) => {
    const target = e.target as HTMLElement;
    const inTextField =
      target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
    const dt = e.clipboardData;
    if (!dt) return;

    if (!inTextField) {
      const pastedText = (dt.getData('text/plain') || dt.getData('text/uri-list') || '').trim();
      if (pastedText && isYouTubeInput(pastedText)) {
        e.preventDefault();
        setActiveTab('youtube');
        handleYtUrlChange(pastedText);
        return;
      }

      if (activeTab === 'youtube') {
        const file =
          Array.from(dt.files || []).find((f) => f.type.startsWith('image/')) ||
          Array.from(dt.items || [])
            .find((item) => item.kind === 'file' && item.type.startsWith('image/'))
            ?.getAsFile() ||
          null;
        if (file) {
          e.preventDefault();
          const dataUrl = await readFileAsDataUrl(file);
          setYtManualThumbnail(true);
          setYtCustomThumbnail(dataUrl);
          return;
        }
      }

      if (await handleImagePasteData(dt)) {
        e.preventDefault();
        setActiveTab('image');
        return;
      }

      if (pastedText && /^(?:https?:\/\/|data:image\/)/i.test(pastedText)) {
        e.preventDefault();
        setActiveTab('image');
        handleImgUrlChange(pastedText);
      }
    }
  };

  // Local file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const result = event.target?.result as string;
        if (!imgTitle) setImgTitle(file.name.replace(/\.[^/.]+$/, ''));
        handleImgUrlChange(result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const timestampSec = ytMinutes * 60 + ytSeconds;
    const base = {
      id: createCloudId('card'),
      x: canvasCenter.x,
      y: canvasCenter.y,
      createdAt: Date.now()
    };

    if (activeTab === 'youtube') {
      const parsed = parseYouTubeUrl(ytUrl);
      if (!parsed.videoId) {
        alert('Mohon masukkan URL YouTube atau kode embed yang valid');
        return;
      }
      const videoId = parsed.videoId;
      const cleanUrl = `https://www.youtube.com/watch?v=${videoId}&t=${timestampSec}s`;

      let ratio = inferYouTubeAspectRatio(ytUrl, ytAspectRatio);
      if (ytManualThumbnail && ytCustomThumbnail) {
        const frameDims = await getImageDimensions(ytCustomThumbnail);
        if (frameDims) {
          ratio = frameDims.width / frameDims.height;
        }
      }
      const baseMediaW = ratio < 1 ? 280 : 480;
      const dims = computeMediaCardDimensions({
        naturalWidth: baseMediaW,
        naturalHeight: Math.round(baseMediaW / ratio),
        minMediaWidth: 240,
        maxMediaDimension: 520,
        horizontalPadding: YOUTUBE_CARD_H_PAD,
        verticalChrome: YOUTUBE_CARD_V_CHROME
      });

      const newCard: YouTubeCardData = {
        ...base,
        type: 'youtube',
        width: dims.width,
        height: dims.height,
        bentoShape: 'custom',
        aspectRatio: dims.aspectRatio,
        accentColor: 'volt',
        title: ytTitle || parsed.extractedTitle || `YouTube Shot at ${formatTimestamp(timestampSec)}`,
        youtubeUrl: cleanUrl,
        videoId,
        timestamp: timestampSec,
        rawEmbedHtml: ytRawEmbed || undefined,
        customThumbnail: ytCustomThumbnail || undefined,
        channelName: ytChannel || 'YouTube Creator',
        shotType: ytShotType,
        cameraMovement: ytMovement,
        lightingMood: ytLighting,
        notes: ytNotes,
        tags: [ytChannel, ytShotType, 'Shot Reference'].filter(Boolean)
      };
      onAddCard(newCard);
    } else if (activeTab === 'image') {
      const trimmed = imgUrl.trim();
      if (!trimmed) {
        alert('Mohon masukkan gambar atau URL gambar');
        return;
      }

      let finalImageUrl = resolvedImgUrl;
      let finalSourceUrl = imgSourceUrl;
      let finalTitle = imgTitle;
      let finalAuthor = imgAuthor;
      let finalPalette = imgPalette;

      if (!finalImageUrl || isResolvingImg) {
        const resolved = await resolveImageInput(trimmed);
        if (resolved?.imageUrl) {
          finalImageUrl = resolved.imageUrl;
          finalSourceUrl =
            resolved.sourceUrl && resolved.sourceUrl !== resolved.imageUrl ? resolved.sourceUrl : '';
          if (!finalTitle && resolved.title) finalTitle = resolved.title;
          if (!finalAuthor && resolved.author) finalAuthor = resolved.author;
          finalPalette = await extractPaletteFromImage(resolved.imageUrl, 5);
        }
      }

      if (!finalImageUrl) {
        alert('Gambar tidak dapat diambil dari URL tersebut. Pastikan link valid atau gunakan Copy Image.');
        return;
      }

      const naturalDims = await getImageDimensions(finalImageUrl);
      const dims = computeMediaCardDimensions({
        naturalWidth: naturalDims?.width || 400,
        naturalHeight: naturalDims?.height || 300,
        minMediaWidth: 220,
        maxMediaDimension: 540,
        horizontalPadding: IMAGE_CARD_H_PAD,
        verticalChrome: IMAGE_CARD_V_CHROME
      });

      const newCard: ImageCardData = {
        ...base,
        type: 'image',
        width: dims.width,
        height: dims.height,
        bentoShape: 'custom',
        aspectRatio: dims.aspectRatio,
        accentColor: 'green',
        title: finalTitle || 'Visual Reference',
        imageUrl: finalImageUrl,
        sourceUrl: finalSourceUrl || undefined,
        palette: finalPalette.length > 0 ? finalPalette : ['#18181b', '#3f3f46', '#71717a', '#cbd5e1'],
        author: finalAuthor || 'Visual Library',
        notes: imgNotes,
        tags: ['Visual Image', finalAuthor].filter(Boolean)
      };
      onAddCard(newCard);
      setImgUrl('');
      setResolvedImgUrl('');
      setImgSourceUrl('');
      setImgTitle('');
      setImgAuthor('');
      setImgNotes('');
      setImgPalette([]);
      setImgPreviewError(false);
    } else if (activeTab === 'note') {
      const newCard: NoteCardData = {
        ...base,
        type: 'note',
        width: 280,
        height: 280,
        bentoShape: '1x1',
        accentColor: 'default',
        title: noteTitle || 'Catatan Baru',
        content: noteContent || 'Ketik catatan shoot di sini...',
        colorTheme: noteTheme,
        tags: ['Idea', 'Storyboard']
      };
      onAddCard(newCard);
    }

    onClose();
  };

  return (
    <div
      data-no-drag="true"
      data-no-zoom="true"
      onWheel={(e) => e.stopPropagation()}
      onPaste={handleModalPaste}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={getSurfaceStyle({ elevated: true, tintHex: '#6366f1' })}
        className="relative w-full max-w-xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header Tabs */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/15 bg-black/30">
          <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-xl border border-white/15">
            <button
              type="button"
              onClick={() => setActiveTab('youtube')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'youtube' ? 'bg-neutral-800 text-white font-semibold shadow' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Video className="w-3.5 h-3.5 text-red-400" />
              YouTube Shot
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('image')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'image' ? 'bg-neutral-800 text-white font-semibold shadow' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
              Visual Image
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('note')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'note' ? 'bg-neutral-800 text-white font-semibold shadow' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-400" />
              Note / Idea
            </button>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
            title="Tutup (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {activeTab === 'youtube' && (
            <>
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Link YouTube (Copy video URL at current time) atau Kode Embed
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: https://youtu.be/ESABTN4VtrA?t=49"
                  value={ytUrl}
                  onChange={(e) => handleYtUrlChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-indigo-500 font-mono text-xs"
                />
                {parsedVideo.videoId && (
                  <div className="mt-2 flex items-center justify-between p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        <strong>Timestamp Terdeteksi:</strong> Menit {ytMinutes} : Detik {ytSeconds} ({formatTimestamp(currentTimestamp)})
                      </span>
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                      Detik ke-{currentTimestamp}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                    Detik Mulai Shoot (Timestamp: {formatTimestamp(currentTimestamp)})
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      placeholder="Menit"
                      value={ytMinutes || ''}
                      onChange={(e) => setYtMinutes(parseInt(e.target.value, 10) || 0)}
                      className="w-1/2 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-100 focus:outline-none focus:border-indigo-500"
                    />
                    <span className="text-neutral-500 font-bold">:</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      placeholder="Detik"
                      value={ytSeconds || ''}
                      onChange={(e) => setYtSeconds(parseInt(e.target.value, 10) || 0)}
                      className="w-1/2 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1.5">Nama Channel atau Kreator</label>
                  <input
                    type="text"
                    placeholder="Dave2D / MKBHD"
                    value={ytChannel}
                    onChange={(e) => setYtChannel(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Exact Frame Section (Solves the mismatched thumbnail problem) */}
              <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-indigo-400" />
                    <span className="text-xs font-semibold text-neutral-200">
                      Gambar Cuplikan Frame (Detik {formatTimestamp(currentTimestamp)})
                    </span>
                  </div>
                  {ytCustomThumbnail && (
                    <button
                      type="button"
                      onClick={() => setYtCustomThumbnail('')}
                      className="text-[11px] text-red-400 hover:text-red-300"
                    >
                      Hapus Cuplikan
                    </button>
                  )}
                </div>

                {ytCustomThumbnail ? (
                  <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-neutral-800 bg-black">
                    <img src={ytCustomThumbnail} alt="Cuplikan Frame" className="w-full h-full object-cover" />
                    <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/80 text-[10px] text-emerald-400 font-medium">
                      ✓ Cuplikan frame siap dipasang
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {ytRawEmbed ? (
                      <div
                        className="relative aspect-video w-full rounded-lg overflow-hidden border border-neutral-800 bg-black [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0"
                        dangerouslySetInnerHTML={{
                          __html: ytRawEmbed
                            .replace(/width=["']\d+["']/gi, 'width="100%"')
                            .replace(/height=["']\d+["']/gi, 'height="100%"')
                            .replace(/&amp;/g, '&')
                        }}
                      />
                    ) : parsedVideo.videoId ? (
                      <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-neutral-800 bg-black">
                        <iframe
                          src={`https://www.youtube.com/embed/${parsedVideo.videoId}?start=${currentTimestamp}&autoplay=0&rel=0`}
                          title="Preview Video"
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allowFullScreen
                        />
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handlePasteFrame}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-100 transition-colors cursor-pointer"
                      >
                        {copiedFrameSuccess ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Tersalin!</span>
                          </>
                        ) : (
                          <>
                            <Clipboard className="w-3.5 h-3.5 text-neutral-300" />
                            <span>Paste Frame dari Clipboard</span>
                          </>
                        )}
                      </button>

                      <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-100 transition-colors cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-neutral-300" />
                        <span>Upload Screenshot</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFrameFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      💡 <strong>Cara mengambil frame di YouTube:</strong> Klik kanan 2x pada pemutar video di browser,
                      pilih <span className="text-neutral-200 font-medium">"Copy video frame"</span>, lalu klik tombol
                      Paste di atas.
                    </p>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Judul Referensi Shoot</label>
                <input
                  type="text"
                  placeholder="Contoh: Macro Texture Slider Phone B-Roll"
                  value={ytTitle}
                  onChange={(e) => setYtTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-neutral-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Attributes Presets */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Shot Type</label>
                  <GlassSelect
                    value={ytShotType}
                    headerTitle="Shot Type"
                    align="left"
                    triggerClassName="w-full h-8 px-2.5 rounded-xl text-xs"
                    menuWidthClass="w-52"
                    options={[
                      { value: 'Macro Texture Push-In', label: 'Macro B-Roll' },
                      { value: 'Top-Down 90° Overhead', label: 'Top-Down' },
                      { value: 'Slow 360 Turntable Orbit', label: 'Slow Orbit' },
                      { value: 'Side Profile Push-In', label: 'Side Slider' },
                      { value: 'Close-up Hands-On', label: 'Close-up' }
                    ]}
                    onChange={setYtShotType}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Movement</label>
                  <GlassSelect
                    value={ytMovement}
                    headerTitle="Camera Movement"
                    align="center"
                    triggerClassName="w-full h-8 px-2.5 rounded-xl text-xs"
                    menuWidthClass="w-52"
                    options={[
                      { value: 'Slow Motorized Slider', label: 'Motorized Slider' },
                      { value: 'Turntable Orbit', label: 'Turntable Orbit' },
                      { value: 'Static Rig', label: 'Static' },
                      { value: 'Dynamic Handheld', label: 'Handheld' },
                      { value: 'Smooth Gimbal', label: 'Gimbal' }
                    ]}
                    onChange={setYtMovement}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Lighting</label>
                  <GlassSelect
                    value={ytLighting}
                    headerTitle="Lighting Mood"
                    align="right"
                    triggerClassName="w-full h-8 px-2.5 rounded-xl text-xs"
                    menuWidthClass="w-52"
                    options={[
                      { value: 'Dramatic Rim Light', label: 'Dramatic Rim' },
                      { value: 'High-Key Diffused Soft', label: 'High-Key Soft' },
                      { value: 'Moody Cyberpunk Neon', label: 'Moody Neon' },
                      { value: 'Golden Hour Warm', label: 'Golden Hour' },
                      { value: 'Dark Low-Key Matte', label: 'Low-Key Matte' }
                    ]}
                    onChange={setYtLighting}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Catatan Shoot Tambahan</label>
                <textarea
                  rows={2}
                  placeholder="Catatan sudut kamera, lighting, atau audio..."
                  value={ytNotes}
                  onChange={(e) => setYtNotes(e.target.value)}
                  className="w-full p-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>
            </>
          )}

          {activeTab === 'image' && (
            <>
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Upload File, Paste Gambar (Ctrl+V), atau URL (Pinterest, Web, Gambar Langsung)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Paste URL gambar / link Pinterest / atau Ctrl+V gambar"
                    value={imgUrl}
                    onChange={(e) => handleImgUrlChange(e.target.value)}
                    onPaste={async (e) => {
                      if (e.clipboardData && (await handleImagePasteData(e.clipboardData))) {
                        e.preventDefault();
                      }
                    }}
                    className="flex-1 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-100 focus:outline-none focus:border-indigo-500"
                  />
                  <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-200 cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    Pilih File
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              </div>

              {/* Preview & Auto Palette */}
              {imgUrl && (
                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                  <div className="h-32 w-full rounded-lg overflow-hidden bg-black flex items-center justify-center">
                    {isResolvingImg ? (
                      <span className="text-xs text-neutral-400 animate-pulse">
                        Mengambil gambar dari link...
                      </span>
                    ) : resolvedImgUrl && !imgPreviewError ? (
                      <img
                        src={resolvedImgUrl}
                        alt="Preview"
                        referrerPolicy="no-referrer"
                        onLoad={() => setImgPreviewError(false)}
                        onError={() => setImgPreviewError(true)}
                        className="h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-neutral-500 px-3 text-center">
                        Gambar preview tidak dapat dimuat dari link ini. Coba link gambar langsung atau Copy Image.
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-400" />
                      Palet Warna Dominan
                    </span>
                    {isExtractingPalette && <span className="text-[10px] animate-pulse">Menganalisis...</span>}
                  </div>
                  <div className="flex h-5 rounded-md overflow-hidden">
                    {imgPalette.map((c, i) => (
                      <div key={i} className="flex-1 h-full" style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Judul Referensi Gambar</label>
                <input
                  type="text"
                  placeholder="Contoh: Titanium Frame Shadow & Texture"
                  value={imgTitle}
                  onChange={(e) => setImgTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-neutral-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Sumber atau Fotografer</label>
                <input
                  type="text"
                  placeholder="Pinterest / Behance / Unsplash"
                  value={imgAuthor}
                  onChange={(e) => setImgAuthor(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Catatan Visual</label>
                <textarea
                  rows={2}
                  placeholder="Catatan visual..."
                  value={imgNotes}
                  onChange={(e) => setImgNotes(e.target.value)}
                  className="w-full p-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>
            </>
          )}

          {activeTab === 'note' && (
            <>
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Judul Catatan atau Storyboard</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Checklist Shoot B-Roll"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-neutral-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Warna Sticky Note</label>
                <div className="flex gap-2">
                  {(['amber', 'blue', 'purple', 'emerald', 'zinc'] as const).map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => setNoteTheme(theme)}
                      className={`w-7 h-7 rounded-full border-2 transition-transform capitalize text-[10px] ${
                        noteTheme === theme ? 'scale-110 border-white' : 'border-transparent opacity-60'
                      } ${
                        theme === 'amber'
                          ? 'bg-amber-600'
                          : theme === 'blue'
                          ? 'bg-blue-600'
                          : theme === 'purple'
                          ? 'bg-purple-600'
                          : theme === 'emerald'
                          ? 'bg-emerald-600'
                          : 'bg-neutral-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Isi Catatan</label>
                <textarea
                  required
                  rows={6}
                  placeholder="Tulis urutan scene, daftar lensa kamera, atau ide shot..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  className="w-full p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 focus:outline-none focus:border-amber-500 font-sans leading-relaxed"
                />
              </div>
            </>
          )}

          <div className="pt-2 flex justify-end gap-2 border-t border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
            >
              Tambah ke Kanvas
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
