import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StickyNote, Maximize2, X } from 'lucide-react';
import { useLiquidGlass } from '../../utils/liquidGlass';
import { CardAnchoredPopover } from './CardAnchoredPopover';

interface Props {
  notes: string;
  isOpen: boolean;
  uiScale?: number;
  onToggle: () => void;
  onClose: () => void;
  onSave: (notes: string) => void;
  onExpandToSideBox: (draftNotes: string) => void;
}

/**
 * Header Note Icon + Compact Floating Note Popover for Image & Video cards.
 * Allows quick note viewing/editing and expanding to the Right Side Box for larger-scale editing.
 */
export const CardHeaderNotesButton: React.FC<Props> = ({
  notes,
  isOpen,
  uiScale = 1,
  onToggle,
  onClose,
  onSave,
  onExpandToSideBox
}) => {
  const { getSurfaceStyle } = useLiquidGlass();
  const [draft, setDraft] = useState(notes);
  const containerRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const hasNotes = Boolean(notes && notes.trim().length > 0);

  useEffect(() => {
    setDraft(notes);
  }, [notes, isOpen]);

  const commitAndClose = useCallback(() => {
    if (draftRef.current !== notes) {
      onSave(draftRef.current);
    }
    onClose();
  }, [notes, onSave, onClose]);

  return (
    <div
      ref={containerRef}
      data-no-drag="true"
      data-no-zoom="true"
      className="relative flex items-center"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        title={hasNotes ? 'Lihat / Edit Notes' : 'Tambah Notes'}
        style={{
          width: Math.round(28 * uiScale),
          height: Math.round(28 * uiScale)
        }}
        className={`relative flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
          isOpen
            ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
            : hasNotes
            ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            : 'opacity-80 hover:opacity-100 hover:bg-white/12'
        }`}
      >
        <StickyNote
          style={{
            width: Math.round(15 * uiScale),
            height: Math.round(15 * uiScale)
          }}
        />
        {hasNotes && (
          <span
            style={{
              width: Math.max(6, Math.round(6 * uiScale)),
              height: Math.max(6, Math.round(6 * uiScale))
            }}
            className="absolute -top-0.5 -right-0.5 rounded-full bg-amber-400 shadow"
          />
        )}
      </button>

      <CardAnchoredPopover
        isOpen={isOpen}
        anchorRef={containerRef}
        align="right"
        offset={8}
        onDismiss={commitAndClose}
        style={getSurfaceStyle({ elevated: true })}
        className="w-72 max-w-[calc(100vw-24px)] rounded-2xl border p-3 text-xs text-neutral-100 shadow-2xl"
      >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
            <div className="flex items-center gap-1.5 font-semibold text-neutral-200">
              <StickyNote className="w-3.5 h-3.5 text-amber-400" />
              <span>Notes</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (draft !== notes) onSave(draft);
                  onExpandToSideBox(draft);
                }}
                title="Lihat & edit dalam skala lebih besar (Side Box)"
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 border border-indigo-400/30 text-[10px] font-semibold transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Perbesar</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (draft !== notes) onSave(draft);
                  onClose();
                }}
                title="Tutup"
                className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Tulis catatan untuk referensi ini..."
            rows={4}
            autoFocus
            className="w-full text-xs p-2.5 rounded-xl bg-black/45 border border-white/15 text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-indigo-400 resize-none leading-relaxed"
          />

          <div className="flex items-center justify-end gap-1.5 pt-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSave(draft);
                onClose();
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer"
            >
              Simpan
            </button>
          </div>
      </CardAnchoredPopover>
    </div>
  );
};
