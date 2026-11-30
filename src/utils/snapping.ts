export interface SnapLine {
  id: string;
  type: 'vertical' | 'horizontal';
  kind: 'gap' | 'align';
  position: number;
  from: number;
  to: number;
  gapStart?: number;
  gapEnd?: number;
  gapSize?: number;
  label?: string;
  isGap?: boolean;
}

export interface CardRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const BENTO_BASE_SIZE = 280;
export const BENTO_GAP = 16;
export const SNAP_THRESHOLD = 14;

/**
 * Calculates magnetic snapping coordinates and multi-card guide lines for card dragging.
 * Distinctly separates unique gap measurement guides from symmetrical alignment dashed lines.
 */
export function calculateDragSnap(
  current: { id: string; x: number; y: number; width: number; height: number },
  others: CardRect[],
  threshold = SNAP_THRESHOLD,
  gap = BENTO_GAP
): { x: number; y: number; snapLines: SnapLine[] } {
  let snappedX = current.x;
  let snappedY = current.y;

  let minDiffX = threshold + 0.1;
  let minDiffY = threshold + 0.1;

  const curLeft = current.x;
  const curCenter = current.x + current.width / 2;
  const curRight = current.x + current.width;

  const curTop = current.y;
  const curMiddle = current.y + current.height / 2;
  const curBottom = current.y + current.height;

  // Pass 1: Find closest snap target across X-axis
  for (const other of others) {
    if (other.id === current.id) continue;

    const oLeft = other.x;
    const oCenter = other.x + other.width / 2;
    const oRight = other.x + other.width;

    // 1. Left-to-Right gap (current is right of other)
    const diffLR = Math.abs(curLeft - (oRight + gap));
    if (diffLR < minDiffX) {
      minDiffX = diffLR;
      snappedX = oRight + gap;
    }
    // 2. Right-to-Left gap (current is left of other)
    const diffRL = Math.abs(curRight - (oLeft - gap));
    if (diffRL < minDiffX) {
      minDiffX = diffRL;
      snappedX = oLeft - gap - current.width;
    }
    // 3. Left-to-Left alignment
    const diffLL = Math.abs(curLeft - oLeft);
    if (diffLL < minDiffX) {
      minDiffX = diffLL;
      snappedX = oLeft;
    }
    // 4. Right-to-Right alignment
    const diffRR = Math.abs(curRight - oRight);
    if (diffRR < minDiffX) {
      minDiffX = diffRR;
      snappedX = oRight - current.width;
    }
    // 5. Center-to-Center alignment
    const diffCC = Math.abs(curCenter - oCenter);
    if (diffCC < minDiffX) {
      minDiffX = diffCC;
      snappedX = oCenter - current.width / 2;
    }
  }

  // Pass 1: Find closest snap target across Y-axis
  for (const other of others) {
    if (other.id === current.id) continue;

    const oTop = other.y;
    const oMiddle = other.y + other.height / 2;
    const oBottom = other.y + other.height;

    // 1. Top-to-Bottom gap (current is below other)
    const diffTB = Math.abs(curTop - (oBottom + gap));
    if (diffTB < minDiffY) {
      minDiffY = diffTB;
      snappedY = oBottom + gap;
    }
    // 2. Bottom-to-Top gap (current is above other)
    const diffBT = Math.abs(curBottom - (oTop - gap));
    if (diffBT < minDiffY) {
      minDiffY = diffBT;
      snappedY = oTop - gap - current.height;
    }
    // 3. Top-to-Top alignment
    const diffTT = Math.abs(curTop - oTop);
    if (diffTT < minDiffY) {
      minDiffY = diffTT;
      snappedY = oTop;
    }
    // 4. Bottom-to-Bottom alignment
    const diffBB = Math.abs(curBottom - oBottom);
    if (diffBB < minDiffY) {
      minDiffY = diffBB;
      snappedY = oBottom - current.height;
    }
    // 5. Middle-to-Middle alignment
    const diffMM = Math.abs(curMiddle - oMiddle);
    if (diffMM < minDiffY) {
      minDiffY = diffMM;
      snappedY = oMiddle - current.height / 2;
    }
  }

  snappedX = Math.round(snappedX);
  snappedY = Math.round(snappedY);

  // Pass 1.5: Anti-overlap magnetic resolution during drag
  for (const other of others) {
    if (other.id === current.id) continue;
    const overlapX =
      snappedX < other.x + other.width + gap &&
      snappedX + current.width + gap > other.x;
    const overlapY =
      snappedY < other.y + other.height + gap &&
      snappedY + current.height + gap > other.y;

    if (overlapX && overlapY) {
      const distRight = Math.abs(snappedX - (other.x + other.width + gap));
      const distLeft = Math.abs(snappedX - (other.x - current.width - gap));
      const distBottom = Math.abs(snappedY - (other.y + other.height + gap));
      const distTop = Math.abs(snappedY - (other.y - current.height - gap));

      const minDist = Math.min(distRight, distLeft, distBottom, distTop);
      if (minDist === distRight) {
        snappedX = Math.round(other.x + other.width + gap);
      } else if (minDist === distLeft) {
        snappedX = Math.round(other.x - current.width - gap);
      } else if (minDist === distBottom) {
        snappedY = Math.round(other.y + other.height + gap);
      } else {
        snappedY = Math.round(other.y - current.height - gap);
      }
    }
  }

  // Pass 2: Multi-Card Snap Guides
  const gapGuides: SnapLine[] = [];
  const seenGapKeys = new Set<string>();

  const alignMap = new Map<
    string,
    { type: 'vertical' | 'horizontal'; position: number; from: number; to: number; id: string }
  >();

  const EPSILON = 2.5;

  const sLeft = snappedX;
  const sCenter = snappedX + current.width / 2;
  const sRight = snappedX + current.width;

  const sTop = snappedY;
  const sMiddle = snappedY + current.height / 2;
  const sBottom = snappedY + current.height;

  for (const other of others) {
    if (other.id === current.id) continue;

    const oLeft = other.x;
    const oCenter = other.x + other.width / 2;
    const oRight = other.x + other.width;
    const oTop = other.y;
    const oMiddle = other.y + other.height / 2;
    const oBottom = other.y + other.height;

    // --- Vertical Gap: Left side (current is right of other) ---
    if (Math.abs(sLeft - (oRight + gap)) <= EPSILON) {
      const barX = (oRight + sLeft) / 2;
      const key = `v_gap_${Math.round(barX / 4) * 4}`;
      if (!seenGapKeys.has(key)) {
        seenGapKeys.add(key);
        const overlapStart = Math.max(sTop, oTop);
        const overlapEnd = Math.min(sBottom, oBottom);
        const overlapHeight = overlapEnd - overlapStart;
        let from: number;
        let to: number;
        if (overlapHeight > 0) {
          const barLength = Math.min(Math.max(overlapHeight * 0.45, 50), 90);
          const midY = (overlapStart + overlapEnd) / 2;
          from = midY - barLength / 2;
          to = midY + barLength / 2;
        } else {
          const midY = (sMiddle + oMiddle) / 2;
          from = midY - 30;
          to = midY + 30;
        }
        gapGuides.push({
          id: `v-gap-l-${other.id}`,
          type: 'vertical',
          kind: 'gap',
          position: barX,
          from,
          to,
          gapStart: oRight,
          gapEnd: sLeft,
          gapSize: gap,
          label: `${gap}`,
          isGap: true
        });
      }
    }

    // --- Vertical Gap: Right side (current is left of other, e.g. blue to purple) ---
    if (Math.abs(sRight - (oLeft - gap)) <= EPSILON) {
      const barX = (sRight + oLeft) / 2;
      const key = `v_gap_${Math.round(barX / 4) * 4}`;
      if (!seenGapKeys.has(key)) {
        seenGapKeys.add(key);
        const overlapStart = Math.max(sTop, oTop);
        const overlapEnd = Math.min(sBottom, oBottom);
        const overlapHeight = overlapEnd - overlapStart;
        let from: number;
        let to: number;
        if (overlapHeight > 0) {
          const barLength = Math.min(Math.max(overlapHeight * 0.45, 50), 90);
          const midY = (overlapStart + overlapEnd) / 2;
          from = midY - barLength / 2;
          to = midY + barLength / 2;
        } else {
          const midY = (sMiddle + oMiddle) / 2;
          from = midY - 30;
          to = midY + 30;
        }
        gapGuides.push({
          id: `v-gap-r-${other.id}`,
          type: 'vertical',
          kind: 'gap',
          position: barX,
          from,
          to,
          gapStart: sRight,
          gapEnd: oLeft,
          gapSize: gap,
          label: `${gap}`,
          isGap: true
        });
      }
    }

    // --- Horizontal Gap: Top side (current is below other) ---
    if (Math.abs(sTop - (oBottom + gap)) <= EPSILON) {
      const barY = (oBottom + sTop) / 2;
      const key = `h_gap_${Math.round(barY / 4) * 4}`;
      if (!seenGapKeys.has(key)) {
        seenGapKeys.add(key);
        const overlapStart = Math.max(sLeft, oLeft);
        const overlapEnd = Math.min(sRight, oRight);
        const overlapWidth = overlapEnd - overlapStart;
        let from: number;
        let to: number;
        if (overlapWidth > 0) {
          const barLength = Math.min(Math.max(overlapWidth * 0.45, 50), 90);
          const midX = (overlapStart + overlapEnd) / 2;
          from = midX - barLength / 2;
          to = midX + barLength / 2;
        } else {
          const midX = (sCenter + oCenter) / 2;
          from = midX - 30;
          to = midX + 30;
        }
        gapGuides.push({
          id: `h-gap-t-${other.id}`,
          type: 'horizontal',
          kind: 'gap',
          position: barY,
          from,
          to,
          gapStart: oBottom,
          gapEnd: sTop,
          gapSize: gap,
          label: `${gap}`,
          isGap: true
        });
      }
    }

    // --- Horizontal Gap: Bottom side (current is above other) ---
    if (Math.abs(sBottom - (oTop - gap)) <= EPSILON) {
      const barY = (sBottom + oTop) / 2;
      const key = `h_gap_${Math.round(barY / 4) * 4}`;
      if (!seenGapKeys.has(key)) {
        seenGapKeys.add(key);
        const overlapStart = Math.max(sLeft, oLeft);
        const overlapEnd = Math.min(sRight, oRight);
        const overlapWidth = overlapEnd - overlapStart;
        let from: number;
        let to: number;
        if (overlapWidth > 0) {
          const barLength = Math.min(Math.max(overlapWidth * 0.45, 50), 90);
          const midX = (overlapStart + overlapEnd) / 2;
          from = midX - barLength / 2;
          to = midX + barLength / 2;
        } else {
          const midX = (sCenter + oCenter) / 2;
          from = midX - 30;
          to = midX + 30;
        }
        gapGuides.push({
          id: `h-gap-b-${other.id}`,
          type: 'horizontal',
          kind: 'gap',
          position: barY,
          from,
          to,
          gapStart: sBottom,
          gapEnd: oTop,
          gapSize: gap,
          label: `${gap}`,
          isGap: true
        });
      }
    }

    // --- Symmetrical Alignment Guides (Dash Line Tipis Warna Putih) ---
    // 1. Left-to-Left
    if (Math.abs(sLeft - oLeft) <= EPSILON) {
      const key = `v_align_${Math.round(oLeft)}`;
      const fromY = Math.min(sTop, oTop) - 16;
      const toY = Math.max(sBottom, oBottom) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromY);
        existing.to = Math.max(existing.to, toY);
      } else {
        alignMap.set(key, { type: 'vertical', position: oLeft, from: fromY, to: toY, id: `v-align-l-${other.id}` });
      }
    }

    // 2. Right-to-Right
    if (Math.abs(sRight - oRight) <= EPSILON) {
      const key = `v_align_${Math.round(oRight)}`;
      const fromY = Math.min(sTop, oTop) - 16;
      const toY = Math.max(sBottom, oBottom) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromY);
        existing.to = Math.max(existing.to, toY);
      } else {
        alignMap.set(key, { type: 'vertical', position: oRight, from: fromY, to: toY, id: `v-align-r-${other.id}` });
      }
    }

    // 3. Center-to-Center (X)
    if (Math.abs(sCenter - oCenter) <= EPSILON) {
      const key = `v_align_${Math.round(oCenter)}`;
      const fromY = Math.min(sTop, oTop) - 16;
      const toY = Math.max(sBottom, oBottom) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromY);
        existing.to = Math.max(existing.to, toY);
      } else {
        alignMap.set(key, { type: 'vertical', position: oCenter, from: fromY, to: toY, id: `v-align-c-${other.id}` });
      }
    }

    // 4. Top-to-Top
    if (Math.abs(sTop - oTop) <= EPSILON) {
      const key = `h_align_${Math.round(oTop)}`;
      const fromX = Math.min(sLeft, oLeft) - 16;
      const toX = Math.max(sRight, oRight) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromX);
        existing.to = Math.max(existing.to, toX);
      } else {
        alignMap.set(key, { type: 'horizontal', position: oTop, from: fromX, to: toX, id: `h-align-t-${other.id}` });
      }
    }

    // 5. Bottom-to-Bottom
    if (Math.abs(sBottom - oBottom) <= EPSILON) {
      const key = `h_align_${Math.round(oBottom)}`;
      const fromX = Math.min(sLeft, oLeft) - 16;
      const toX = Math.max(sRight, oRight) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromX);
        existing.to = Math.max(existing.to, toX);
      } else {
        alignMap.set(key, { type: 'horizontal', position: oBottom, from: fromX, to: toX, id: `h-align-b-${other.id}` });
      }
    }

    // 6. Middle-to-Middle (Y)
    if (Math.abs(sMiddle - oMiddle) <= EPSILON) {
      const key = `h_align_${Math.round(oMiddle)}`;
      const fromX = Math.min(sLeft, oLeft) - 16;
      const toX = Math.max(sRight, oRight) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromX);
        existing.to = Math.max(existing.to, toX);
      } else {
        alignMap.set(key, { type: 'horizontal', position: oMiddle, from: fromX, to: toX, id: `h-align-m-${other.id}` });
      }
    }
  }

  const alignGuides: SnapLine[] = Array.from(alignMap.values()).map((a) => ({
    id: a.id,
    type: a.type,
    kind: 'align',
    position: a.position,
    from: a.from,
    to: a.to,
    isGap: false
  }));

  return {
    x: snappedX,
    y: snappedY,
    snapLines: [...gapGuides, ...alignGuides]
  };
}

export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export interface AspectLockSpec {
  ratio: number; // mediaWidth / mediaHeight
  hPad: number; // cardWidth - mediaWidth
  vChrome: number; // cardHeight - mediaHeight
}

/**
 * Shared Pass 2 helper: collects Figma-style gap measurement & alignment lines for resize.
 */
function collectResizeSnapLines(
  finalBounds: { id: string; x: number; y: number; width: number; height: number },
  others: CardRect[],
  edges: { hasW: boolean; hasE: boolean; hasN: boolean; hasS: boolean },
  gap = BENTO_GAP
): SnapLine[] {
  const { hasW, hasE, hasN, hasS } = edges;
  const gapGuides: SnapLine[] = [];
  const seenGapKeys = new Set<string>();
  const alignMap = new Map<
    string,
    { type: 'vertical' | 'horizontal'; position: number; from: number; to: number; id: string }
  >();

  const EPSILON = 2.5;
  const sLeft = finalBounds.x;
  const sRight = finalBounds.x + finalBounds.width;
  const sTop = finalBounds.y;
  const sBottom = finalBounds.y + finalBounds.height;

  for (const other of others) {
    if (other.id === finalBounds.id) continue;

    if (hasW && Math.abs(sLeft - (other.x + other.width + gap)) <= EPSILON) {
      const barX = (other.x + other.width + sLeft) / 2;
      const key = `v_gap_${Math.round(barX / 4) * 4}`;
      if (!seenGapKeys.has(key)) {
        seenGapKeys.add(key);
        const overlapStart = Math.max(sTop, other.y);
        const overlapEnd = Math.min(sBottom, other.y + other.height);
        const overlapHeight = overlapEnd - overlapStart;
        let from: number, to: number;
        if (overlapHeight > 0) {
          const barLength = Math.min(Math.max(overlapHeight * 0.45, 50), 90);
          const midY = (overlapStart + overlapEnd) / 2;
          from = midY - barLength / 2;
          to = midY + barLength / 2;
        } else {
          const midY = ((sTop + sBottom) / 2 + (other.y + other.height / 2)) / 2;
          from = midY - 30;
          to = midY + 30;
        }
        gapGuides.push({
          id: `resize-gap-l-${other.id}`,
          type: 'vertical',
          kind: 'gap',
          position: barX,
          from,
          to,
          gapStart: other.x + other.width,
          gapEnd: sLeft,
          gapSize: gap,
          label: `${gap}`,
          isGap: true
        });
      }
    }

    if (hasE && Math.abs(sRight - (other.x - gap)) <= EPSILON) {
      const barX = (sRight + other.x) / 2;
      const key = `v_gap_${Math.round(barX / 4) * 4}`;
      if (!seenGapKeys.has(key)) {
        seenGapKeys.add(key);
        const overlapStart = Math.max(sTop, other.y);
        const overlapEnd = Math.min(sBottom, other.y + other.height);
        const overlapHeight = overlapEnd - overlapStart;
        let from: number, to: number;
        if (overlapHeight > 0) {
          const barLength = Math.min(Math.max(overlapHeight * 0.45, 50), 90);
          const midY = (overlapStart + overlapEnd) / 2;
          from = midY - barLength / 2;
          to = midY + barLength / 2;
        } else {
          const midY = ((sTop + sBottom) / 2 + (other.y + other.height / 2)) / 2;
          from = midY - 30;
          to = midY + 30;
        }
        gapGuides.push({
          id: `resize-gap-r-${other.id}`,
          type: 'vertical',
          kind: 'gap',
          position: barX,
          from,
          to,
          gapStart: sRight,
          gapEnd: other.x,
          gapSize: gap,
          label: `${gap}`,
          isGap: true
        });
      }
    }

    if (hasN && Math.abs(sTop - (other.y + other.height + gap)) <= EPSILON) {
      const barY = (other.y + other.height + sTop) / 2;
      const key = `h_gap_${Math.round(barY / 4) * 4}`;
      if (!seenGapKeys.has(key)) {
        seenGapKeys.add(key);
        const overlapStart = Math.max(sLeft, other.x);
        const overlapEnd = Math.min(sRight, other.x + other.width);
        const overlapWidth = overlapEnd - overlapStart;
        let from: number, to: number;
        if (overlapWidth > 0) {
          const barLength = Math.min(Math.max(overlapWidth * 0.45, 50), 90);
          const midX = (overlapStart + overlapEnd) / 2;
          from = midX - barLength / 2;
          to = midX + barLength / 2;
        } else {
          const midX = ((sLeft + sRight) / 2 + (other.x + other.width / 2)) / 2;
          from = midX - 30;
          to = midX + 30;
        }
        gapGuides.push({
          id: `resize-gap-t-${other.id}`,
          type: 'horizontal',
          kind: 'gap',
          position: barY,
          from,
          to,
          gapStart: other.y + other.height,
          gapEnd: sTop,
          gapSize: gap,
          label: `${gap}`,
          isGap: true
        });
      }
    }

    if (hasS && Math.abs(sBottom - (other.y - gap)) <= EPSILON) {
      const barY = (sBottom + other.y) / 2;
      const key = `h_gap_${Math.round(barY / 4) * 4}`;
      if (!seenGapKeys.has(key)) {
        seenGapKeys.add(key);
        const overlapStart = Math.max(sLeft, other.x);
        const overlapEnd = Math.min(sRight, other.x + other.width);
        const overlapWidth = overlapEnd - overlapStart;
        let from: number, to: number;
        if (overlapWidth > 0) {
          const barLength = Math.min(Math.max(overlapWidth * 0.45, 50), 90);
          const midX = (overlapStart + overlapEnd) / 2;
          from = midX - barLength / 2;
          to = midX + barLength / 2;
        } else {
          const midX = ((sLeft + sRight) / 2 + (other.x + other.width / 2)) / 2;
          from = midX - 30;
          to = midX + 30;
        }
        gapGuides.push({
          id: `resize-gap-b-${other.id}`,
          type: 'horizontal',
          kind: 'gap',
          position: barY,
          from,
          to,
          gapStart: sBottom,
          gapEnd: other.y,
          gapSize: gap,
          label: `${gap}`,
          isGap: true
        });
      }
    }

    if (hasW && Math.abs(sLeft - other.x) <= EPSILON) {
      const key = `v_align_${Math.round(other.x)}`;
      const fromY = Math.min(sTop, other.y) - 16;
      const toY = Math.max(sBottom, other.y + other.height) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromY);
        existing.to = Math.max(existing.to, toY);
      } else {
        alignMap.set(key, { type: 'vertical', position: other.x, from: fromY, to: toY, id: `resize-align-l-${other.id}` });
      }
    }

    if (hasE && Math.abs(sRight - (other.x + other.width)) <= EPSILON) {
      const key = `v_align_${Math.round(other.x + other.width)}`;
      const fromY = Math.min(sTop, other.y) - 16;
      const toY = Math.max(sBottom, other.y + other.height) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromY);
        existing.to = Math.max(existing.to, toY);
      } else {
        alignMap.set(key, { type: 'vertical', position: other.x + other.width, from: fromY, to: toY, id: `resize-align-r-${other.id}` });
      }
    }

    if (hasN && Math.abs(sTop - other.y) <= EPSILON) {
      const key = `h_align_${Math.round(other.y)}`;
      const fromX = Math.min(sLeft, other.x) - 16;
      const toX = Math.max(sRight, other.x + other.width) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromX);
        existing.to = Math.max(existing.to, toX);
      } else {
        alignMap.set(key, { type: 'horizontal', position: other.y, from: fromX, to: toX, id: `resize-align-t-${other.id}` });
      }
    }

    if (hasS && Math.abs(sBottom - (other.y + other.height)) <= EPSILON) {
      const key = `h_align_${Math.round(other.y + other.height)}`;
      const fromX = Math.min(sLeft, other.x) - 16;
      const toX = Math.max(sRight, other.x + other.width) + 16;
      const existing = alignMap.get(key);
      if (existing) {
        existing.from = Math.min(existing.from, fromX);
        existing.to = Math.max(existing.to, toX);
      } else {
        alignMap.set(key, { type: 'horizontal', position: other.y + other.height, from: fromX, to: toX, id: `resize-align-b-${other.id}` });
      }
    }
  }

  const alignGuides: SnapLine[] = Array.from(alignMap.values()).map((a) => ({
    id: a.id,
    type: a.type,
    kind: 'align',
    position: a.position,
    from: a.from,
    to: a.to,
    isGap: false
  }));

  return [...gapGuides, ...alignGuides];
}

/**
 * Aspect-ratio-locked resize calculation (used for Image & YouTube video cards).
 * Preserves the exact media aspect ratio across all 8 resize handles while keeping
 * magnetic snapping intact.
 */
export function calculateAspectLockedResizeSnap(
  initial: { id: string; x: number; y: number; width: number; height: number },
  others: CardRect[],
  aspectLock: AspectLockSpec,
  handle: ResizeHandle = 'se',
  dx = 0,
  dy = 0,
  threshold = SNAP_THRESHOLD,
  minWidth = 220,
  minHeight = 140,
  gap = BENTO_GAP
): { x: number; y: number; width: number; height: number; snapLines: SnapLine[] } {
  const { ratio, hPad, vChrome } = aspectLock;
  const safeRatio = ratio > 0 ? ratio : 1;
  const effectiveMinW = Math.max(minWidth, Math.round((minHeight - vChrome) * safeRatio + hPad));

  const hasW = handle.includes('w');
  const hasE = handle.includes('e');
  const hasN = handle.includes('n');
  const hasS = handle.includes('s');

  const widthFromX = hasE ? initial.width + dx : hasW ? initial.width - dx : initial.width;
  const heightFromY = hasS ? initial.height + dy : hasN ? initial.height - dy : initial.height;
  const widthFromY = (heightFromY - vChrome) * safeRatio + hPad;

  let rawWidth: number;
  if ((hasE || hasW) && !(hasN || hasS)) {
    rawWidth = widthFromX;
  } else if ((hasN || hasS) && !(hasE || hasW)) {
    rawWidth = widthFromY;
  } else {
    rawWidth = Math.abs(dx) >= Math.abs(dy) ? widthFromX : widthFromY;
  }
  rawWidth = Math.max(effectiveMinW, rawWidth);
  const rawHeight = (rawWidth - hPad) / safeRatio + vChrome;

  // Check horizontal edge snapping (left if dragging W, otherwise right)
  let bestXDiff = threshold + 0.1;
  let snappedWidthFromX: number | null = null;
  if (hasW) {
    const fixedRight = initial.x + initial.width;
    const targetLeft = fixedRight - rawWidth;
    for (const other of others) {
      if (other.id === initial.id) continue;
      for (const cand of [other.x + other.width + gap, other.x, other.x + other.width]) {
        if (fixedRight - cand >= effectiveMinW) {
          const diff = Math.abs(targetLeft - cand);
          if (diff < bestXDiff) {
            bestXDiff = diff;
            snappedWidthFromX = fixedRight - cand;
          }
        }
      }
    }
  } else {
    const fixedLeft = initial.x;
    const targetRight = fixedLeft + rawWidth;
    for (const other of others) {
      if (other.id === initial.id) continue;
      for (const cand of [other.x - gap, other.x + other.width, other.x]) {
        if (cand - fixedLeft >= effectiveMinW) {
          const diff = Math.abs(targetRight - cand);
          if (diff < bestXDiff) {
            bestXDiff = diff;
            snappedWidthFromX = cand - fixedLeft;
          }
        }
      }
    }
  }

  // Check vertical edge snapping (top if dragging N, otherwise bottom)
  let bestYDiff = threshold + 0.1;
  let snappedHeightFromY: number | null = null;
  if (hasN) {
    const fixedBottom = initial.y + initial.height;
    const targetTop = fixedBottom - rawHeight;
    for (const other of others) {
      if (other.id === initial.id) continue;
      for (const cand of [other.y + other.height + gap, other.y, other.y + other.height]) {
        const candH = fixedBottom - cand;
        if ((candH - vChrome) * safeRatio + hPad >= effectiveMinW) {
          const diff = Math.abs(targetTop - cand);
          if (diff < bestYDiff) {
            bestYDiff = diff;
            snappedHeightFromY = candH;
          }
        }
      }
    }
  } else {
    const fixedTop = initial.y;
    const targetBottom = fixedTop + rawHeight;
    for (const other of others) {
      if (other.id === initial.id) continue;
      for (const cand of [other.y - gap, other.y + other.height, other.y]) {
        const candH = cand - fixedTop;
        if ((candH - vChrome) * safeRatio + hPad >= effectiveMinW) {
          const diff = Math.abs(targetBottom - cand);
          if (diff < bestYDiff) {
            bestYDiff = diff;
            snappedHeightFromY = candH;
          }
        }
      }
    }
  }

  let finalWidth: number;
  let finalHeight: number;
  if (snappedWidthFromX !== null && (snappedHeightFromY === null || bestXDiff <= bestYDiff)) {
    finalWidth = Math.max(effectiveMinW, Math.round(snappedWidthFromX));
    finalHeight = Math.round((finalWidth - hPad) / safeRatio + vChrome);
  } else if (snappedHeightFromY !== null) {
    finalHeight = Math.round(snappedHeightFromY);
    finalWidth = Math.max(effectiveMinW, Math.round((finalHeight - vChrome) * safeRatio + hPad));
    finalHeight = Math.round((finalWidth - hPad) / safeRatio + vChrome);
  } else {
    finalWidth = Math.max(effectiveMinW, Math.round(rawWidth));
    finalHeight = Math.round((finalWidth - hPad) / safeRatio + vChrome);
  }

  const finalX = hasW ? Math.round(initial.x + initial.width - finalWidth) : initial.x;
  const finalY = hasN ? Math.round(initial.y + initial.height - finalHeight) : initial.y;

  const snapLines = collectResizeSnapLines(
    { id: initial.id, x: finalX, y: finalY, width: finalWidth, height: finalHeight },
    others,
    { hasW, hasE: !hasW, hasN, hasS: !hasN },
    gap
  );

  return { x: finalX, y: finalY, width: finalWidth, height: finalHeight, snapLines };
}

/**
 * Calculates resize dimensions with snapping across all 4 edges and corners (Left, Right, Top, Bottom).
 * Multi-card aware with Figma-style gap measurement and symmetrical alignment lines.
 */
export function calculateResizeSnap(
  initial: { id: string; x: number; y: number; width: number; height: number },
  others: CardRect[],
  handle: ResizeHandle = 'se',
  dx = 0,
  dy = 0,
  threshold = SNAP_THRESHOLD,
  minWidth = 180,
  minHeight = 140,
  gap = BENTO_GAP
): { x: number; y: number; width: number; height: number; snapLines: SnapLine[] } {
  const hasW = handle.includes('w');
  const hasE = handle.includes('e');
  const hasN = handle.includes('n');
  const hasS = handle.includes('s');

  let finalX = initial.x;
  let finalY = initial.y;
  let finalWidth = initial.width;
  let finalHeight = initial.height;

  // 1. Horizontal Resizing (Left or Right)
  if (hasW) {
    const fixedRight = initial.x + initial.width;
    let targetLeft = initial.x + dx;
    targetLeft = Math.min(targetLeft, fixedRight - minWidth);

    let minDiff = threshold + 0.1;
    let snappedLeft = targetLeft;

    for (const other of others) {
      if (other.id === initial.id) continue;

      const candGap = other.x + other.width + gap;
      if (fixedRight - candGap >= minWidth) {
        const diff = Math.abs(targetLeft - candGap);
        if (diff < minDiff) {
          minDiff = diff;
          snappedLeft = candGap;
        }
      }

      const candAlignL = other.x;
      if (fixedRight - candAlignL >= minWidth) {
        const diff = Math.abs(targetLeft - candAlignL);
        if (diff < minDiff) {
          minDiff = diff;
          snappedLeft = candAlignL;
        }
      }

      const candAlignR = other.x + other.width;
      if (fixedRight - candAlignR >= minWidth) {
        const diff = Math.abs(targetLeft - candAlignR);
        if (diff < minDiff) {
          minDiff = diff;
          snappedLeft = candAlignR;
        }
      }
    }

    finalX = Math.round(snappedLeft);
    finalWidth = Math.round(fixedRight - snappedLeft);
  } else if (hasE) {
    const fixedLeft = initial.x;
    let targetRight = initial.x + initial.width + dx;
    targetRight = Math.max(targetRight, fixedLeft + minWidth);

    let minDiff = threshold + 0.1;
    let snappedRight = targetRight;

    for (const other of others) {
      if (other.id === initial.id) continue;

      const candGap = other.x - gap;
      if (candGap - fixedLeft >= minWidth) {
        const diff = Math.abs(targetRight - candGap);
        if (diff < minDiff) {
          minDiff = diff;
          snappedRight = candGap;
        }
      }

      const candAlignR = other.x + other.width;
      if (candAlignR - fixedLeft >= minWidth) {
        const diff = Math.abs(targetRight - candAlignR);
        if (diff < minDiff) {
          minDiff = diff;
          snappedRight = candAlignR;
        }
      }

      const candAlignL = other.x;
      if (candAlignL - fixedLeft >= minWidth) {
        const diff = Math.abs(targetRight - candAlignL);
        if (diff < minDiff) {
          minDiff = diff;
          snappedRight = candAlignL;
        }
      }
    }

    finalX = fixedLeft;
    finalWidth = Math.round(snappedRight - fixedLeft);
  }

  // 2. Vertical Resizing (Top or Bottom)
  if (hasN) {
    const fixedBottom = initial.y + initial.height;
    let targetTop = initial.y + dy;
    targetTop = Math.min(targetTop, fixedBottom - minHeight);

    let minDiff = threshold + 0.1;
    let snappedTop = targetTop;

    for (const other of others) {
      if (other.id === initial.id) continue;

      const candGap = other.y + other.height + gap;
      if (fixedBottom - candGap >= minHeight) {
        const diff = Math.abs(targetTop - candGap);
        if (diff < minDiff) {
          minDiff = diff;
          snappedTop = candGap;
        }
      }

      const candAlignT = other.y;
      if (fixedBottom - candAlignT >= minHeight) {
        const diff = Math.abs(targetTop - candAlignT);
        if (diff < minDiff) {
          minDiff = diff;
          snappedTop = candAlignT;
        }
      }

      const candAlignB = other.y + other.height;
      if (fixedBottom - candAlignB >= minHeight) {
        const diff = Math.abs(targetTop - candAlignB);
        if (diff < minDiff) {
          minDiff = diff;
          snappedTop = candAlignB;
        }
      }
    }

    finalY = Math.round(snappedTop);
    finalHeight = Math.round(fixedBottom - snappedTop);
  } else if (hasS) {
    const fixedTop = initial.y;
    let targetBottom = initial.y + initial.height + dy;
    targetBottom = Math.max(targetBottom, fixedTop + minHeight);

    let minDiff = threshold + 0.1;
    let snappedBottom = targetBottom;

    for (const other of others) {
      if (other.id === initial.id) continue;

      const candGap = other.y - gap;
      if (candGap - fixedTop >= minHeight) {
        const diff = Math.abs(targetBottom - candGap);
        if (diff < minDiff) {
          minDiff = diff;
          snappedBottom = candGap;
        }
      }

      const candAlignB = other.y + other.height;
      if (candAlignB - fixedTop >= minHeight) {
        const diff = Math.abs(targetBottom - candAlignB);
        if (diff < minDiff) {
          minDiff = diff;
          snappedBottom = candAlignB;
        }
      }

      const candAlignT = other.y;
      if (candAlignT - fixedTop >= minHeight) {
        const diff = Math.abs(targetBottom - candAlignT);
        if (diff < minDiff) {
          minDiff = diff;
          snappedBottom = candAlignT;
        }
      }
    }

    finalY = fixedTop;
    finalHeight = Math.round(snappedBottom - fixedTop);
  }

  const snapLines = collectResizeSnapLines(
    { id: initial.id, x: finalX, y: finalY, width: finalWidth, height: finalHeight },
    others,
    { hasW, hasE, hasN, hasS },
    gap
  );

  return {
    x: finalX,
    y: finalY,
    width: finalWidth,
    height: finalHeight,
    snapLines
  };
}

/**
 * Preset Bento dimensions
 */
export const BENTO_PRESETS = {
  '1x1': { width: BENTO_BASE_SIZE, height: BENTO_BASE_SIZE, label: '1x1 Kotak' },
  '2x1': { width: BENTO_BASE_SIZE * 2 + BENTO_GAP, height: BENTO_BASE_SIZE, label: '2x1 Banner Lebar' },
  '1x2': { width: BENTO_BASE_SIZE, height: BENTO_BASE_SIZE * 2 + BENTO_GAP, label: '1x2 Portrait Tinggi' },
  '2x2': { width: BENTO_BASE_SIZE * 2 + BENTO_GAP, height: BENTO_BASE_SIZE * 2 + BENTO_GAP, label: '2x2 Hero Block' }
};

export function getRectBounds(card: { x: number; y: number; width?: number; height?: number }): {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
} {
  const width = card.width || BENTO_BASE_SIZE;
  const height = card.height || BENTO_BASE_SIZE;
  return {
    x: card.x,
    y: card.y,
    width,
    height,
    right: card.x + width,
    bottom: card.y + height
  };
}

export function doCardsOverlap(
  c1: { x: number; y: number; width?: number; height?: number },
  c2: { x: number; y: number; width?: number; height?: number },
  gap = BENTO_GAP
): boolean {
  const b1 = getRectBounds(c1);
  const b2 = getRectBounds(c2);

  return (
    b1.x < b2.right + gap &&
    b1.right + gap > b2.x &&
    b1.y < b2.bottom + gap &&
    b1.bottom + gap > b2.y
  );
}

/**
 * Resolves layout changes when a card is resized or changes Bento shape (e.g. 1:1, 2:1, 1:2, 2:2).
 * Handles:
 * 1. EXPANSION: Pushes adjacent and downstream cards outward so they never overlap.
 * 2. CONTRACTION / SHRINKING: Pulls previously adjacent cards inward to follow the shrinking edge,
 *    eliminating gaps and keeping adjacent cards connected with the standard Bento gap.
 */
export function resolveCardShapeChange<
  T extends { id: string; x: number; y: number; width?: number; height?: number; locked?: boolean }
>(prevCard: T, updatedCard: T, allCards: T[], gap = BENTO_GAP): T[] {
  const result = allCards.map((c) => (c.id === updatedCard.id ? { ...updatedCard } : { ...c }));
  const activeIdx = result.findIndex((c) => c.id === updatedCard.id);
  if (activeIdx === -1) return result;

  const prevBounds = getRectBounds(prevCard);
  const nextBounds = getRectBounds(updatedCard);

  const deltaRight = nextBounds.right - prevBounds.right;
  const deltaBottom = nextBounds.bottom - prevBounds.bottom;
  const deltaLeft = nextBounds.x - prevBounds.x;
  const deltaTop = nextBounds.y - prevBounds.y;

  const tolerance = 36;

  // 1. Horizontal shift on East edge (deltaRight)
  if (deltaRight !== 0) {
    const eastChain: string[] = [];
    const visited = new Set<string>([updatedCard.id]);
    let currentLevel = [prevBounds];

    while (currentLevel.length > 0) {
      const nextLevel: typeof prevBounds[] = [];
      for (const curB of currentLevel) {
        for (const other of allCards) {
          if (visited.has(other.id) || other.locked) continue;
          const otherB = getRectBounds(other);
          const vOverlap = Math.min(curB.bottom, otherB.bottom) - Math.max(curB.y, otherB.y);
          if (vOverlap > 0 && Math.abs(otherB.x - (curB.right + gap)) <= tolerance) {
            visited.add(other.id);
            eastChain.push(other.id);
            nextLevel.push(otherB);
          }
        }
      }
      currentLevel = nextLevel;
    }

    for (const cardId of eastChain) {
      const card = result.find((c) => c.id === cardId);
      if (card && !card.locked) {
        card.x = Math.round(card.x + deltaRight);
      }
    }
  }

  // 2. Vertical shift on South edge (deltaBottom)
  if (deltaBottom !== 0) {
    const southChain: string[] = [];
    const visited = new Set<string>([updatedCard.id]);
    let currentLevel = [prevBounds];

    while (currentLevel.length > 0) {
      const nextLevel: typeof prevBounds[] = [];
      for (const curB of currentLevel) {
        for (const other of allCards) {
          if (visited.has(other.id) || other.locked) continue;
          const otherB = getRectBounds(other);
          const hOverlap = Math.min(curB.right, otherB.right) - Math.max(curB.x, otherB.x);
          if (hOverlap > 0 && Math.abs(otherB.y - (curB.bottom + gap)) <= tolerance) {
            visited.add(other.id);
            southChain.push(other.id);
            nextLevel.push(otherB);
          }
        }
      }
      currentLevel = nextLevel;
    }

    for (const cardId of southChain) {
      const card = result.find((c) => c.id === cardId);
      if (card && !card.locked) {
        card.y = Math.round(card.y + deltaBottom);
      }
    }
  }

  // 3. Horizontal shift on West edge (deltaLeft)
  if (deltaLeft !== 0) {
    const westChain: string[] = [];
    const visited = new Set<string>([updatedCard.id]);
    let currentLevel = [prevBounds];

    while (currentLevel.length > 0) {
      const nextLevel: typeof prevBounds[] = [];
      for (const curB of currentLevel) {
        for (const other of allCards) {
          if (visited.has(other.id) || other.locked) continue;
          const otherB = getRectBounds(other);
          const vOverlap = Math.min(curB.bottom, otherB.bottom) - Math.max(curB.y, otherB.y);
          if (vOverlap > 0 && Math.abs(curB.x - (otherB.right + gap)) <= tolerance) {
            visited.add(other.id);
            westChain.push(other.id);
            nextLevel.push(otherB);
          }
        }
      }
      currentLevel = nextLevel;
    }

    for (const cardId of westChain) {
      const card = result.find((c) => c.id === cardId);
      if (card && !card.locked) {
        card.x = Math.round(card.x + deltaLeft);
      }
    }
  }

  // 4. Vertical shift on North edge (deltaTop)
  if (deltaTop !== 0) {
    const northChain: string[] = [];
    const visited = new Set<string>([updatedCard.id]);
    let currentLevel = [prevBounds];

    while (currentLevel.length > 0) {
      const nextLevel: typeof prevBounds[] = [];
      for (const curB of currentLevel) {
        for (const other of allCards) {
          if (visited.has(other.id) || other.locked) continue;
          const otherB = getRectBounds(other);
          const hOverlap = Math.min(curB.right, otherB.right) - Math.max(curB.x, otherB.x);
          if (hOverlap > 0 && Math.abs(curB.y - (otherB.bottom + gap)) <= tolerance) {
            visited.add(other.id);
            northChain.push(other.id);
            nextLevel.push(otherB);
          }
        }
      }
      currentLevel = nextLevel;
    }

    for (const cardId of northChain) {
      const card = result.find((c) => c.id === cardId);
      if (card && !card.locked) {
        card.y = Math.round(card.y + deltaTop);
      }
    }
  }

  // Guarantee: resolve any remaining overlaps
  return resolveAllOverlaps(result, updatedCard.id, gap);
}

/**
 * Resolves overlaps when a specific card expands (e.g. preset 1:1, 2:1, 2:2) or moves.
 * Pushes any overlapping cards cleanly in the direction of expansion (right / down)
 * and cascades downstream so no cards ever collide or overlap.
 */
export function resolveCardShapeExpansion<
  T extends { id: string; x: number; y: number; width?: number; height?: number; locked?: boolean }
>(activeCard: T, allCards: T[], gap = BENTO_GAP): T[] {
  const prevCard = allCards.find((c) => c.id === activeCard.id) || activeCard;
  return resolveCardShapeChange(prevCard, activeCard, allCards, gap);
}

/**
 * Resolves all overlapping cards on canvas so every card has at least `gap` pixels between them.
 */
export function resolveAllOverlaps<
  T extends { id: string; x: number; y: number; width?: number; height?: number; locked?: boolean }
>(cards: T[], fixedCardId?: string, gap = BENTO_GAP): T[] {
  const result = cards.map((c) => ({ ...c }));
  let changed = true;
  let passes = 0;

  while (changed && passes < 30) {
    changed = false;
    passes++;

    for (let i = 0; i < result.length; i++) {
      for (let j = i + 1; j < result.length; j++) {
        const c1 = result[i];
        const c2 = result[j];

        if (c1.locked && c2.locked) continue;

        if (doCardsOverlap(c1, c2, gap)) {
          changed = true;
          const b1 = getRectBounds(c1);
          const b2 = getRectBounds(c2);

          const pushC2 =
            c1.locked ||
            (!c2.locked && (fixedCardId === c1.id || (fixedCardId !== c2.id && b2.x >= b1.x)));

          if (pushC2 && !c2.locked) {
            if (b2.x + b2.width / 2 >= b1.x + b1.width / 2) {
              c2.x = Math.round(b1.right + gap);
            } else if (b2.y + b2.height / 2 >= b1.y + b1.height / 2) {
              c2.y = Math.round(b1.bottom + gap);
            } else {
              c2.x = Math.round(b1.right + gap);
            }
          } else if (!c1.locked) {
            if (b1.x + b1.width / 2 >= b2.x + b2.width / 2) {
              c1.x = Math.round(b2.right + gap);
            } else if (b1.y + b1.height / 2 >= b2.y + b2.height / 2) {
              c1.y = Math.round(b2.bottom + gap);
            } else {
              c1.x = Math.round(b2.right + gap);
            }
          }
        }
      }
    }
  }

  return result;
}
