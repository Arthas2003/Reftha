/**
 * Computes a readable UI scale multiplier for card headers, buttons, and metadata
 * so interactive controls never look microscopic when cards are enlarged or the canvas is zoomed out,
 * and never shrink below 1x when cards are made small.
 */
export function getCardUiScale(
  cardWidth: number,
  viewportZoom: number,
  minHeaderWidth = 185
): number {
  const safeZoom = viewportZoom > 0 ? viewportZoom : 1;
  const zoomComp = safeZoom < 1 ? Math.min(1 / Math.max(safeZoom, 0.45), 1.9) : 1;
  const sizeComp = cardWidth > 480 ? Math.min(cardWidth / 480, 1.45) : 1;
  const desired = Math.max(zoomComp, sizeComp);
  const maxFit = Math.max(1, cardWidth / minHeaderWidth);
  return Math.max(1, Math.min(desired, maxFit, 2.0));
}
