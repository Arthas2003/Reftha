import React, { useEffect, useRef, useState } from 'react';
import type { ImageCardData, YouTubeCardData } from '../types';
import { X, StickyNote, Image as ImageIcon, Video, Check } from 'lucide-react';
import { useLiquidGlass } from '../utils/liquidGlass';
import { getYouTubeThumbnail } from '../utils/youtube';

interface Props {
  card: ImageCardData | YouTubeCardData | null;
  onUpdateNotes: (cardId: string, notes: string) => void;
  onClose: () => void;
}

/**
 * Right-side drawer box for viewing, typing, and editing card notes in a larger, comfortable scale.
 */
export const NotesSidePanel: React.FC<Props> = ({ card, onUpdateNotes, onClose }) => {
  const { getSurfaceStyle } = useLiquidGlass();
  const [draft, setDraft] = useState(card?.notes || '');
  const [savedIndicator, setSavedIndicator] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDraft(card?.notes || '');
    setSavedIndicator(false);
    if (card) {
      const timer = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [card?.id]);

  // Keep in sync if notes updated externally while drawer is open
  useEffect(() => {
    if (card && card.notes !== undefined && card.notes !== draft) {
      setDraft(card.notes || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.notes]);

  useEffect(() => {
    if (!card) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (debounceRef.current) {
          window.clearTimeout(debounceRef.current);
          debounceRef.current = null;
        }
        onUpdateNotes(card.id, draft);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [card, draft, onUpdateNotes, onClose]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  if (!card) return null;

  const handleChange = (nextValue: string) => {
    setDraft(nextValue);
    setSavedIndicator(false);
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      onUpdateNotes(card.id, nextValue);
      setSavedIndicator(true);
      debounceRef.current = null;
    }, 180);
  };

  const handleSaveAndClose = () => {
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    onUpdateNotes(card.id, draft);
    onClose();
  };

  const previewImage =
    card.type === 'image'
      ? card.imageUrl
      : card.customThumbnail || getYouTubeThumbnail(card.videoId);

  const subtitle =
    card.type === 'image'
      ? card.author || 'Visual Image'
      : card.channelName || 'YouTube Video';

  return (
    <aside
      data-no-drag="true"
      data-no-zoom="true"
      onWheel={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        ...getSurfaceStyle({ elevated: true }),
        animation: 'refthaSlideInRight 180ms cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      className="fixed top-[76px] right-4 bottom-4 w-[400px] max-w-[calc(100vw-2rem)] z-50 flex flex-col rounded-3xl border text-neutral-100 shadow-2xl overflow-hidden"
    >
      <style>{`
        @keyframes refthaSlideInRight {
          from { opacity: 0; transform: translateX(28px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
            <StickyNote className="w-3.5 h-3.5 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-white truncate">Notes</h3>
            <p className="text-[11px] text-neutral-400 truncate">Skala Besar · Edit Langsung</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveAndClose}
          title="Tutup Side Box (Esc)"
          className="p-1.5 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Card Preview Context */}
      <div className="flex items-center gap-3 px-4 py-3 bg-white/[0.03] border-b border-white/10 shrink-0">
        {previewImage && (
          <img
            src={previewImage}
            alt={card.title}
            className="w-16 h-12 rounded-xl object-cover border border-white/15 shrink-0 bg-black/50"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-neutral-400 mb-0.5">
            {card.type === 'image' ? (
              <ImageIcon className="w-3 h-3 text-emerald-400" />
            ) : (
              <Video className="w-3 h-3 text-indigo-400" />
            )}
            <span className="truncate">{subtitle}</span>
          </div>
          <p className="text-xs font-semibold text-neutral-100 line-clamp-2 leading-snug">
            {card.title}
          </p>
        </div>
      </div>

      {/* Large Notes Editor */}
      <div className="flex-1 flex flex-col p-4 gap-3 min-h-0">
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Tulis catatan detail, lighting, angle kamera, mood warna, atau ide referensi di sini..."
          className="flex-1 w-full p-3.5 rounded-2xl bg-black/40 border border-white/15 text-sm text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-indigo-400 resize-none leading-relaxed"
        />

        <div className="flex items-center justify-between shrink-0 pt-1">
          <div className="flex items-center gap-2 text-[11px] text-neutral-400">
            <span>{draft.length} karakter</span>
            {savedIndicator && (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                <Check className="w-3 h-3" />
                Tersimpan
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveAndClose}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-colors cursor-pointer"
          >
            Simpan & Tutup
          </button>
        </div>
      </div>
    </aside>
  );
};
