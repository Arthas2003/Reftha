import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface CardAnchoredPopoverProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  align?: 'left' | 'center' | 'right';
  offset?: number;
  className?: string;
  style?: React.CSSProperties;
  onDismiss?: () => void;
  children: React.ReactNode;
}

interface PopoverCoords {
  left: number;
  top: number;
  maxHeight: number;
}

const VIEWPORT_MARGIN = 12;

/**
 * Renders a floating card popover via a document.body portal in fixed screen-space coordinates.
 * Keeping it outside the canvas CSS scale() plane guarantees constant, readable sizing
 * regardless of card dimensions or canvas zoom level, while clamping inside the viewport.
 */
export const CardAnchoredPopover: React.FC<CardAnchoredPopoverProps> = ({
  isOpen,
  anchorRef,
  align = 'right',
  offset = 8,
  className = '',
  style,
  onDismiss,
  children
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const [coords, setCoords] = useState<PopoverCoords>(() => {
    const anchorRect = anchorRef.current?.getBoundingClientRect();
    return {
      left: anchorRect ? Math.max(VIEWPORT_MARGIN, anchorRect.left) : VIEWPORT_MARGIN,
      top: anchorRect ? Math.max(VIEWPORT_MARGIN, anchorRect.bottom + offset) : VIEWPORT_MARGIN,
      maxHeight: typeof window !== 'undefined' ? Math.max(180, window.innerHeight - VIEWPORT_MARGIN * 2) : 600
    };
  });
  const coordsRef = useRef(coords);
  coordsRef.current = coords;

  useLayoutEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const anchorEl = anchorRef.current;
      const popEl = popoverRef.current;
      if (!anchorEl || !popEl) return;

      const anchorRect = anchorEl.getBoundingClientRect();
      const popRect = popEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const popW = popRect.width || 300;
      const popH = popRect.height || 240;

      const rawLeft =
        align === 'left'
          ? anchorRect.left
          : align === 'right'
          ? anchorRect.right - popW
          : anchorRect.left + anchorRect.width / 2 - popW / 2;
      const maxLeft = Math.max(VIEWPORT_MARGIN, vw - popW - VIEWPORT_MARGIN);
      const left = Math.round(Math.min(Math.max(VIEWPORT_MARGIN, rawLeft), maxLeft));

      const spaceBelow = vh - VIEWPORT_MARGIN - (anchorRect.bottom + offset);
      const spaceAbove = anchorRect.top - offset - VIEWPORT_MARGIN;
      let rawTop = anchorRect.bottom + offset;
      if (rawTop + popH > vh - VIEWPORT_MARGIN && spaceAbove > spaceBelow) {
        rawTop = anchorRect.top - offset - popH;
      }
      const maxTop = Math.max(VIEWPORT_MARGIN, vh - popH - VIEWPORT_MARGIN);
      const top = Math.round(Math.min(Math.max(VIEWPORT_MARGIN, rawTop), maxTop));
      const maxHeight = Math.max(180, vh - VIEWPORT_MARGIN * 2);

      const prev = coordsRef.current;
      if (prev.left !== left || prev.top !== top || prev.maxHeight !== maxHeight) {
        setCoords({ left, top, maxHeight });
      }
    };

    updatePosition();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updatePosition) : null;
    if (resizeObserver) {
      if (popoverRef.current) resizeObserver.observe(popoverRef.current);
      if (anchorRef.current) resizeObserver.observe(anchorRef.current);
    }

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    // Track anchor screen movement caused by canvas pan/zoom or card drag/resize
    let rafId = 0;
    let lastAnchor = anchorRef.current?.getBoundingClientRect();
    const tick = () => {
      const nextAnchor = anchorRef.current?.getBoundingClientRect();
      if (
        nextAnchor &&
        (!lastAnchor ||
          Math.abs(nextAnchor.left - lastAnchor.left) >= 0.5 ||
          Math.abs(nextAnchor.top - lastAnchor.top) >= 0.5 ||
          Math.abs(nextAnchor.right - lastAnchor.right) >= 0.5 ||
          Math.abs(nextAnchor.bottom - lastAnchor.bottom) >= 0.5)
      ) {
        lastAnchor = nextAnchor;
        updatePosition();
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, anchorRef, align, offset]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      onDismissRef.current?.();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onDismissRef.current?.();
      }
    };

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, anchorRef]);

  if (!isOpen) return null;

  return createPortal(
    <div
      ref={popoverRef}
      data-no-drag="true"
      data-no-zoom="true"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        ...style,
        position: 'fixed',
        left: coords.left,
        top: coords.top,
        maxHeight: coords.maxHeight
      }}
      className={`z-[70] overflow-y-auto custom-scrollbar ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
