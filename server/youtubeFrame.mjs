function unescapeJsonString(raw) {
  try {
    return JSON.parse(`"${raw}"`);
  } catch {
    return raw.replace(/\\\//g, '/').replace(/\\u0026/g, '&');
  }
}

function parseStoryboardSpec(spec, durationSec) {
  const parts = String(spec || '').split('|');
  if (parts.length < 2) return [];

  const baseUrl = parts[0];
  const levels = [];

  for (let i = 1; i < parts.length; i++) {
    const levelIndex = i - 1;
    const fields = parts[i].split('#');
    if (fields.length < 8) continue;

    const width = parseInt(fields[0], 10);
    const height = parseInt(fields[1], 10);
    const count = parseInt(fields[2], 10);
    const cols = parseInt(fields[3], 10);
    const rows = parseInt(fields[4], 10);
    const intervalMs = parseInt(fields[5], 10);
    const namePattern = fields[6];
    const sigh = fields[7];

    if (!width || !height || !count || !cols || !rows) continue;

    const intervalSec =
      intervalMs > 0
        ? intervalMs / 1000
        : durationSec > 0
          ? durationSec / count
          : 2;

    levels.push({
      levelIndex,
      baseUrl,
      width,
      height,
      count,
      cols,
      rows,
      intervalSec,
      namePattern,
      sigh
    });
  }

  // Prefer highest resolution level first (e.g., L3 320x180 -> L2 160x90 -> L1 -> L0)
  return levels.sort((a, b) => b.width * b.height - a.width * a.height);
}

function buildSheetUrl(level, sheetIndex) {
  const sheetName = level.namePattern.replace('$M', String(sheetIndex));
  let url = level.baseUrl
    .replace('$L', String(level.levelIndex))
    .replace('$N', sheetName);
  const sep = url.includes('?') ? '&' : '?';
  url += `${sep}sigh=${encodeURIComponent(level.sigh)}`;
  return url;
}

/**
 * Fetches the YouTube storyboard sprite sheet containing the frame at `timestampSec`
 * and returns the sheet as a data URL along with exact crop coordinates.
 */
export async function fetchYouTubeFrame(videoId, timestampSec = 0) {
  const cleanId = String(videoId || '').trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(cleanId)) return null;
  const ts = Math.max(0, Number(timestampSec) || 0);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    const watchRes = await fetch(`https://www.youtube.com/watch?v=${cleanId}&hl=en`, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: 'SOCS=CAI; CONSENT=YES+cb'
      }
    });
    clearTimeout(timer);

    if (!watchRes.ok) return null;
    const html = await watchRes.text();

    const specMatch = html.match(/"playerStoryboardSpecRenderer"\s*:\s*\{\s*"spec"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (!specMatch || !specMatch[1]) return null;

    const spec = unescapeJsonString(specMatch[1]);
    const lengthMatch = html.match(/"lengthSeconds"\s*:\s*"(\d+)"/);
    const durationSec = lengthMatch ? parseInt(lengthMatch[1], 10) : 0;

    const titleMatch = html.match(/"videoDetails"\s*:\s*\{[^}]*"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const authorMatch = html.match(/"videoDetails"\s*:\s*\{[^}]*"author"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const title = titleMatch ? unescapeJsonString(titleMatch[1]) : '';
    const author = authorMatch ? unescapeJsonString(authorMatch[1]) : '';

    const levels = parseStoryboardSpec(spec, durationSec);
    if (!levels.length) return null;

    for (const level of levels) {
      // Skip L0 tiny 48x27 only if higher levels exist (still keep as final fallback)
      const frameIndex = Math.max(
        0,
        Math.min(level.count - 1, Math.round(ts / level.intervalSec))
      );
      const framesPerSheet = level.cols * level.rows;
      const sheetIndex = Math.floor(frameIndex / framesPerSheet);
      const indexInSheet = frameIndex % framesPerSheet;
      const col = indexInSheet % level.cols;
      const row = Math.floor(indexInSheet / level.cols);

      const sheetUrl = buildSheetUrl(level, sheetIndex);

      try {
        const imgController = new AbortController();
        const imgTimer = setTimeout(() => imgController.abort(), 8000);
        const imgRes = await fetch(sheetUrl, {
          signal: imgController.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Referer: 'https://www.youtube.com/'
          }
        });
        clearTimeout(imgTimer);

        if (!imgRes.ok) continue;

        const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
        const arrayBuf = await imgRes.arrayBuffer();
        const base64 = Buffer.from(arrayBuf).toString('base64');

        return {
          sheetDataUrl: `data:${contentType};base64,${base64}`,
          x: col * level.width,
          y: row * level.height,
          width: level.width,
          height: level.height,
          cols: level.cols,
          rows: level.rows,
          col,
          row,
          timestamp: ts,
          title,
          author
        };
      } catch {
        continue;
      }
    }

    return null;
  } catch {
    return null;
  }
}
