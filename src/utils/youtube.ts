export interface ParsedYouTube {
  videoId: string | null;
  timestamp: number;
  extractedTitle?: string;
  isIframeSnippet?: boolean;
}

export function parseYouTubeUrl(rawInput: string): ParsedYouTube {
  let videoId: string | null = null;
  let timestamp = 0;
  let extractedTitle: string | undefined = undefined;
  let isIframeSnippet = false;

  try {
    let text = rawInput.trim();

    // 0. Decode common HTML entities like &amp;, &quot;, &#39;
    text = text
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');

    // 1. If user pasted a full iframe HTML tag (e.g. <iframe ... src="..." title="...">)
    if (text.toLowerCase().includes('<iframe')) {
      isIframeSnippet = true;
      const titleMatch = text.match(/title=["']([^"']+)["']/i);
      if (
        titleMatch &&
        titleMatch[1] &&
        !titleMatch[1].toLowerCase().includes('youtube video player') &&
        !titleMatch[1].toLowerCase().includes('youtube')
      ) {
        extractedTitle = titleMatch[1].trim();
      }

      const srcMatch = text.match(/src=["']([^"']+)["']/i);
      if (srcMatch) {
        text = srcMatch[1];
      }
    }

    // 2. Extract strictly 11-char videoId from various YouTube URL formats
    const embedMatch = text.match(/youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{11})/i);
    const watchMatch = text.match(/[?&]v=([a-zA-Z0-9_-]{11})/i);
    const shortMatch = text.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
    const shortsMatch = text.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/i);
    const liveMatch = text.match(/youtube\.com\/live\/([a-zA-Z0-9_-]{11})/i);

    if (shortMatch) {
      videoId = shortMatch[1];
    } else if (watchMatch) {
      videoId = watchMatch[1];
    } else if (embedMatch) {
      videoId = embedMatch[1];
    } else if (shortsMatch) {
      videoId = shortsMatch[1];
    } else if (liveMatch) {
      videoId = liveMatch[1];
    } else if (/^[a-zA-Z0-9_-]{11}$/.test(text)) {
      videoId = text;
    }

    // 3. Parse timestamp (t=49, t=49s, t=1m20s, start=433, time_continue=433, etc.)
    const timeMatch = text.match(/[?&#;](?:t|start|time_continue)=([0-9hms]+)/i);
    if (timeMatch) {
      timestamp = parseTimeString(timeMatch[1]);
    }
  } catch (err) {
    console.error('Error parsing YouTube URL:', err);
  }

  return { videoId, timestamp, extractedTitle, isIframeSnippet };
}

export function parseTimeString(timeStr: string): number {
  if (!timeStr) return 0;
  if (/^\d+$/.test(timeStr)) return parseInt(timeStr, 10);

  let seconds = 0;
  const hours = timeStr.match(/(\d+)h/i);
  const minutes = timeStr.match(/(\d+)m/i);
  const secs = timeStr.match(/(\d+)s/i);

  if (hours) seconds += parseInt(hours[1], 10) * 3600;
  if (minutes) seconds += parseInt(minutes[1], 10) * 60;
  if (secs) seconds += parseInt(secs[1], 10);

  // If timeStr was like "49s" without minutes
  if (!hours && !minutes && !secs && /^\d+/.test(timeStr)) {
    seconds = parseInt(timeStr, 10);
  }

  return seconds;
}

export function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const pad = (n: number) => n.toString().padStart(2, '0');

  if (h > 0) {
    return `${h}:${pad(m)}:${pad(s)}`;
  }
  return `${pad(m)}:${pad(s)}`;
}

export function formatDetailedTimestamp(seconds: number): { formatted: string; label: string } {
  const formatted = formatTimestamp(seconds);
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);

  let label = '';
  if (m > 0) {
    label = `${m}m ${s}s (Detik ke-${seconds})`;
  } else {
    label = `Detik ke-${seconds} (${formatted})`;
  }

  return { formatted, label };
}

export function getYouTubeThumbnail(videoId: string): string {
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

export async function fetchYouTubeMetadata(
  videoId: string
): Promise<{ title: string; author: string; aspectRatio?: number } | null> {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
    if (res.ok) {
      const data = await res.json();
      const w = Number(data.width);
      const h = Number(data.height);
      const aspectRatio = w > 0 && h > 0 ? w / h : undefined;
      return {
        title: data.title || '',
        author: data.author_name || '',
        aspectRatio
      };
    }
  } catch (err) {
    console.warn('Could not fetch oEmbed metadata:', err);
  }
  return null;
}

/** Infers YouTube video aspect ratio from URL (Shorts 9:16) or oEmbed dimensions (default 16:9). */
export function inferYouTubeAspectRatio(rawInput: string, oembedRatio?: number): number {
  if (/youtube\.com\/shorts\//i.test(rawInput)) {
    return 9 / 16;
  }
  if (oembedRatio && Number.isFinite(oembedRatio) && oembedRatio > 0) {
    return oembedRatio;
  }
  return 16 / 9;
}

export interface YouTubeTimestampFrameResult {
  frameDataUrl: string;
  title?: string;
  author?: string;
}

function cropStoryboardFrame(
  sheetDataUrl: string,
  x: number,
  y: number,
  width: number,
  height: number
): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const sw = Math.min(width, img.naturalWidth);
        const sh = Math.min(height, img.naturalHeight);
        if (sw <= 0 || sh <= 0) {
          resolve(null);
          return;
        }
        const sx = Math.max(0, Math.min(x, Math.max(0, img.naturalWidth - sw)));
        const sy = Math.max(0, Math.min(y, Math.max(0, img.naturalHeight - sh)));

        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = sheetDataUrl;
  });
}

export async function fetchYouTubeFrameAtTimestamp(
  videoId: string,
  timestamp: number
): Promise<YouTubeTimestampFrameResult | null> {
  if (!videoId) return null;
  try {
    const data = window.electronAPI?.fetchYouTubeFrame
      ? await window.electronAPI.fetchYouTubeFrame(videoId, timestamp)
      : await fetch(
          `/api/youtube-frame?v=${encodeURIComponent(videoId)}&t=${Math.max(0, Math.floor(timestamp))}`
        ).then((r) => (r.ok ? r.json() : null));

    if (!data?.sheetDataUrl || !data.width || !data.height) return null;

    const frameDataUrl = await cropStoryboardFrame(
      data.sheetDataUrl,
      data.x,
      data.y,
      data.width,
      data.height
    );
    if (!frameDataUrl) return null;

    return {
      frameDataUrl,
      title: data.title || undefined,
      author: data.author || undefined
    };
  } catch (err) {
    console.warn('Could not fetch YouTube frame at timestamp:', err);
    return null;
  }
}
