import React from 'react';
import type { CanvasCard } from '../types';
import { getCardPreview } from '../utils/capture';

interface CardThumbProps {
  card?: CanvasCard;
  className?: string;
}

/**
 * Renders a compact visual preview (image, color swatches, or text snippet) for a card.
 */
export const CardThumb: React.FC<CardThumbProps> = ({ card, className = '' }) => {
  if (!card) return <div className={`bg-white/[0.03] ${className}`} />;
  const p = getCardPreview(card);
  if (p.image) {
    return (
      <img
        src={p.image}
        alt=""
        draggable={false}
        referrerPolicy="no-referrer"
        className={`object-cover bg-neutral-900 ${className}`}
        loading="lazy"
      />
    );
  }
  if (p.colors) {
    return (
      <div className={`flex ${className}`}>
        {p.colors.slice(0, 5).map((c, i) => (
          <div key={i} className="flex-1" style={{ background: c }} />
        ))}
      </div>
    );
  }
  return (
    <div className={`bg-white/[0.04] p-2 text-[10px] leading-snug text-neutral-400 overflow-hidden ${className}`}>
      {p.text}
    </div>
  );
};
