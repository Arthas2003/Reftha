import type { Board, CanvasCard, ImageCardData, LinkPreviewResult, NoteCardData, YouTubeCardData } from '../types';
import {
  parseYouTubeUrl,
  formatTimestamp,
  getYouTubeThumbnail,
  fetchYouTubeFrameAtTimestamp,
  fetchYouTubeMetadata,
  inferYouTubeAspectRatio
} from './youtube';
import { extractPaletteFromImage } from './colorExtractor';
import {
  computeMediaCardDimensions,
  getImageDimensions,
  IMAGE_CARD_H_PAD,
  IMAGE_CARD_V_CHROME,
  YOUTUBE_CARD_H_PAD,
  YOUTUBE_CARD_V_CHROME
} from './mediaSize';

const INBOX_KEY = 'reftha_inbox_v1';

export function loadInbox(): CanvasCard[] {
  try {
    const raw = localStorage.getItem(INBOX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInbox(items: CanvasCard[]): void {
  try {
    localStorage.setItem(INBOX_KEY, JSON.stringify(items));
  } catch (err) {
    console.error('Failed to save inbox:', err);
  }
}

const newId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function isYouTubeInput(text: string): boolean {
  return Boolean(parseYouTubeUrl(text).videoId) && /youtu|<iframe/i.test(text);
}

export const IMAGE_URL_RE = /^(?:https?:\/\/\S+\.(png|jpe?g|webp|gif|avif|bmp|svg)(\?\S*)?|data:image\/.+)$/i;
const ANY_URL_RE = /^https?:\/\/\S+$/i;

export async function buildYouTubeCard(text: string): Promise<YouTubeCardData | null> {
  const parsed = parseYouTubeUrl(text);
  if (!parsed.videoId) return null;
  const ts = parsed.timestamp;

  let customThumbnail: string | undefined = ts > 0 ? undefined : getYouTubeThumbnail(parsed.videoId);
  let resolvedTitle = parsed.extractedTitle;
  let resolvedAuthor = 'YouTube';
  let oembedRatio: number | undefined;

  if (ts > 0) {
    const frame = await fetchYouTubeFrameAtTimestamp(parsed.videoId, ts);
    if (frame?.frameDataUrl) {
      customThumbnail = frame.frameDataUrl;
    }
    if (!resolvedTitle && frame?.title) {
      resolvedTitle = `${frame.title} (${formatTimestamp(ts)})`;
    }
    if (frame?.author) {
      resolvedAuthor = frame.author;
    }
  }

  if (!resolvedTitle || resolvedAuthor === 'YouTube' || !oembedRatio) {
    const meta = await fetchYouTubeMetadata(parsed.videoId);
    if (meta) {
      if (!resolvedTitle && meta.title) {
        resolvedTitle = ts > 0 ? `${meta.title} (${formatTimestamp(ts)})` : meta.title;
      }
      if (resolvedAuthor === 'YouTube' && meta.author) {
        resolvedAuthor = meta.author;
      }
      if (meta.aspectRatio) {
        oembedRatio = meta.aspectRatio;
      }
    }
  }

  const aspectRatio = inferYouTubeAspectRatio(text, oembedRatio);
  const baseMediaW = aspectRatio < 1 ? 280 : 480;
  const dims = computeMediaCardDimensions({
    naturalWidth: baseMediaW,
    naturalHeight: Math.round(baseMediaW / aspectRatio),
    minMediaWidth: 240,
    maxMediaDimension: 520,
    horizontalPadding: YOUTUBE_CARD_H_PAD,
    verticalChrome: YOUTUBE_CARD_V_CHROME
  });

  return {
    id: newId('yt'),
    type: 'youtube',
    x: 0,
    y: 0,
    width: dims.width,
    height: dims.height,
    bentoShape: 'custom',
    aspectRatio: dims.aspectRatio,
    boxStyleMode: 'glass',
    glassOpacity: 50,
    title: resolvedTitle || `YouTube shot at ${formatTimestamp(ts)}`,
    youtubeUrl: `https://www.youtube.com/watch?v=${parsed.videoId}&t=${ts}s`,
    videoId: parsed.videoId,
    timestamp: ts,
    customThumbnail,
    channelName: resolvedAuthor,
    tags: ['Shot Reference'],
    createdAt: Date.now()
  };
}

export async function buildImageCard(
  imageUrl: string,
  title = 'Visual reference',
  extra?: { sourceUrl?: string; author?: string }
): Promise<ImageCardData> {
  const [palette, naturalDims] = await Promise.all([
    extractPaletteFromImage(imageUrl),
    getImageDimensions(imageUrl)
  ]);

  const dims = computeMediaCardDimensions({
    naturalWidth: naturalDims?.width || 400,
    naturalHeight: naturalDims?.height || 300,
    minMediaWidth: 220,
    maxMediaDimension: 540,
    horizontalPadding: IMAGE_CARD_H_PAD,
    verticalChrome: IMAGE_CARD_V_CHROME
  });

  return {
    id: newId('img'),
    type: 'image',
    x: 0,
    y: 0,
    width: dims.width,
    height: dims.height,
    bentoShape: 'custom',
    aspectRatio: dims.aspectRatio,
    boxStyleMode: 'glass',
    glassOpacity: 50,
    title,
    imageUrl,
    palette,
    sourceUrl: extra?.sourceUrl,
    author: extra?.author,
    tags: ['Visual Image', extra?.author].filter(Boolean) as string[],
    createdAt: Date.now()
  };
}

export function buildNoteCard(text: string): NoteCardData {
  const firstLine = text.split('\n')[0].slice(0, 60);
  return {
    id: newId('note'),
    type: 'note',
    x: 0,
    y: 0,
    width: 280,
    height: 280,
    bentoShape: '1x1',
    boxStyleMode: 'glass',
    glassOpacity: 50,
    title: firstLine || 'Catatan',
    content: text,
    colorTheme: 'zinc',
    tags: ['Idea'],
    createdAt: Date.now()
  };
}

export async function fetchLinkPreviewWithFallback(url: string): Promise<LinkPreviewResult | null> {
  if (window.electronAPI?.fetchLinkPreview) {
    return window.electronAPI.fetchLinkPreview(url);
  }
  try {
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as LinkPreviewResult | null;
    return data || null;
  } catch {
    return null;
  }
}

export interface ResolvedImageResult {
  imageUrl: string;
  title?: string;
  author?: string;
  sourceUrl?: string;
  isDirectImage: boolean;
}

/**
 * Resolves any pasted image input (data URL, direct image URL with or without extension,
 * or webpage URL like Pinterest/Behance/Unsplash) into a loadable image URL + metadata.
 */
export async function resolveImageInput(rawInput: string): Promise<ResolvedImageResult | null> {
  const clean = rawInput.trim();
  if (!clean) return null;

  if (IMAGE_URL_RE.test(clean)) {
    return { imageUrl: clean, isDirectImage: true };
  }

  if (ANY_URL_RE.test(clean)) {
    const preview = await fetchLinkPreviewWithFallback(clean);
    if (preview?.imageUrl) {
      return {
        imageUrl: preview.imageUrl,
        title: preview.title,
        author: preview.author,
        sourceUrl: preview.sourceUrl || clean,
        isDirectImage: preview.imageUrl === clean
      };
    }

    // Fallback: probe directly in browser for extensionless image CDN URLs (Unsplash, Twitter/X, etc.)
    const dims = await getImageDimensions(clean, 5000);
    if (dims) {
      let hostAuthor: string | undefined;
      try {
        hostAuthor = new URL(clean).hostname.replace(/^www\./, '');
      } catch {
        hostAuthor = undefined;
      }
      return {
        imageUrl: clean,
        author: hostAuthor,
        sourceUrl: clean,
        isDirectImage: true
      };
    }
  }

  return null;
}

/** Turns any pasted text into the most fitting card type. */
export async function buildCardFromText(text: string): Promise<CanvasCard | null> {
  const clean = text.trim();
  if (!clean) return null;
  if (isYouTubeInput(clean)) return buildYouTubeCard(clean);
  if (IMAGE_URL_RE.test(clean)) return buildImageCard(clean);

  if (ANY_URL_RE.test(clean)) {
    const resolved = await resolveImageInput(clean);
    if (resolved?.imageUrl) {
      return buildImageCard(resolved.imageUrl, resolved.title || 'Web reference', {
        sourceUrl: resolved.sourceUrl || clean,
        author: resolved.author
      });
    }
    const hostname = (() => {
      try {
        return new URL(clean).hostname.replace(/^www\./, '');
      } catch {
        return 'Link';
      }
    })();
    return {
      ...buildNoteCard(clean),
      title: hostname,
      tags: [hostname, 'Link'].filter(Boolean)
    };
  }

  return buildNoteCard(clean);
}

/** Extracts an <img src="..."> URL from copied HTML (e.g. browser Copy Image). */
export function extractImageUrlFromHtml(html: string): string | null {
  if (!html) return null;
  const m = html.match(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/i);
  if (!m || !m[1]) return null;
  let src = m[1].replace(/&amp;/g, '&').trim();
  if (src.startsWith('//')) {
    src = `https:${src}`;
  }
  return /^https?:\/\/|^data:image\//i.test(src) ? src : null;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function buildCardsFromFiles(files: FileList | File[]): Promise<CanvasCard[]> {
  const images = Array.from(files).filter((f) => f.type.startsWith('image/'));
  return Promise.all(
    images.map(async (f) => buildImageCard(await readFileAsDataUrl(f), f.name.replace(/\.[^.]+$/, '')))
  );
}

/** Places a card below everything already on the board so nothing overlaps. */
export function placeCardOnBoard(card: CanvasCard, board: Board): CanvasCard {
  const bottom = board.cards.reduce((max, c) => Math.max(max, c.y + (c.height ?? 300)), 0);
  const left = board.cards.length ? Math.min(...board.cards.map((c) => c.x)) : 100;
  return { ...card, x: left, y: board.cards.length ? bottom + 16 : 100 };
}

/** Best available preview image for a card, used in thumbnails. */
export function getCardPreview(card: CanvasCard): { image?: string; colors?: string[]; text?: string } {
  switch (card.type) {
    case 'youtube':
      return { image: card.customThumbnail || getYouTubeThumbnail(card.videoId) };
    case 'image':
      return { image: card.imageUrl };
    case 'color':
      return { colors: card.hexColors };
    case 'note':
      return { text: card.content };
    case 'text':
      return { text: card.text };
  }
}
