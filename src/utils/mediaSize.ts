export const IMAGE_CARD_H_PAD = 24;
export const IMAGE_CARD_V_CHROME = 152;
export const YOUTUBE_CARD_H_PAD = 24;
export const YOUTUBE_CARD_V_CHROME = 186;

export interface MediaDimensions {
  width: number;
  height: number;
}

/**
 * Loads an image URL/data-URL in the browser to read its natural pixel dimensions.
 * Never sets crossOrigin so external URLs without CORS headers still report dimensions.
 */
export function getImageDimensions(url: string, timeoutMs = 6000): Promise<MediaDimensions | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (dims: MediaDimensions | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(dims);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  });
}

/**
 * Computes initial card width, height, and aspectRatio from natural media size.
 * Keeps exact aspect ratio while ensuring header controls fit comfortably and
 * oversized images are scaled down to a practical canvas size.
 */
export function computeMediaCardDimensions(params: {
  naturalWidth: number;
  naturalHeight: number;
  minMediaWidth?: number;
  maxMediaDimension?: number;
  horizontalPadding?: number;
  verticalChrome?: number;
}): {
  width: number;
  height: number;
  aspectRatio: number;
  mediaWidth: number;
  mediaHeight: number;
} {
  const {
    naturalWidth,
    naturalHeight,
    minMediaWidth = 220,
    maxMediaDimension = 540,
    horizontalPadding = IMAGE_CARD_H_PAD,
    verticalChrome = IMAGE_CARD_V_CHROME
  } = params;

  const safeW = naturalWidth > 0 ? naturalWidth : 400;
  const safeH = naturalHeight > 0 ? naturalHeight : 300;
  const aspectRatio = safeW / safeH;

  let mediaW = safeW;
  let mediaH = safeH;

  if (mediaW > maxMediaDimension || mediaH > maxMediaDimension) {
    const scale = Math.min(maxMediaDimension / mediaW, maxMediaDimension / mediaH);
    mediaW *= scale;
    mediaH *= scale;
  }

  if (mediaW < minMediaWidth) {
    mediaW = minMediaWidth;
    mediaH = mediaW / aspectRatio;
  }

  return {
    width: Math.round(mediaW + horizontalPadding),
    height: Math.round(mediaH + verticalChrome),
    aspectRatio,
    mediaWidth: Math.round(mediaW),
    mediaHeight: Math.round(mediaH)
  };
}
