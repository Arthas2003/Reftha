function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractMeta(html, keys) {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
      `<meta[^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      'i'
    );
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["']${escaped}["']`,
      'i'
    );
    const m = html.match(re1) || html.match(re2);
    if (m && m[1]) return decodeHtmlEntities(m[1]);
  }
  return '';
}

function extractLinkImage(html) {
  const re1 = /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i;
  const re2 = /<link[^>]+href=["']([^"']+)["'][^>]+rel=["']image_src["']/i;
  const m = html.match(re1) || html.match(re2);
  return m && m[1] ? decodeHtmlEntities(m[1]) : '';
}

async function fetchPinterestOembed(rawUrl) {
  const candidates = [rawUrl];
  try {
    const u = new URL(rawUrl);
    if (/pinterest\./i.test(u.hostname) && u.hostname !== 'www.pinterest.com') {
      const normalized = new URL(rawUrl);
      normalized.hostname = 'www.pinterest.com';
      candidates.push(normalized.toString());
    }
  } catch {
    // Ignore URL normalization failure
  }

  for (const candidate of candidates) {
    try {
      const oembedRes = await fetch(
        `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(candidate)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
          }
        }
      );
      if (oembedRes.ok) {
        const data = await oembedRes.json();
        if (data?.thumbnail_url) {
          return {
            imageUrl: data.thumbnail_url,
            title: data.title ? String(data.title).replace(/\s+/g, ' ').trim() : '',
            author: data.author_name || 'Pinterest'
          };
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Fetches OpenGraph / Twitter / Pinterest oEmbed metadata for a URL.
 * Used by both Vite dev/preview middleware, Electron main process, and serverless deployment.
 */
export async function fetchLinkPreview(rawUrl) {
  let urlObj;
  try {
    urlObj = new URL(String(rawUrl || '').trim());
    if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
      return null;
    }
  } catch {
    return null;
  }

  const isPinterest = /(?:pinterest\.|pin\.it)/i.test(urlObj.hostname);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(urlObj.toString(), {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7'
      }
    });
    clearTimeout(timer);

    const finalUrl = res.url || urlObj.toString();
    const contentType = res.headers.get('content-type') || '';

    if (contentType.startsWith('image/')) {
      return {
        imageUrl: finalUrl,
        title: urlObj.pathname.split('/').pop() || urlObj.hostname,
        author: urlObj.hostname.replace(/^www\./, ''),
        sourceUrl: finalUrl
      };
    }

    const html = await res.text();
    let imageUrl =
      extractMeta(html, [
        'og:image:secure_url',
        'og:image:url',
        'og:image',
        'twitter:image:src',
        'twitter:image',
        'image'
      ]) || extractLinkImage(html);
    let title = extractMeta(html, ['og:title', 'twitter:title']);
    let author = extractMeta(html, ['og:site_name']);

    if (!title) {
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleMatch && titleMatch[1]) title = decodeHtmlEntities(titleMatch[1]);
    }

    if (!imageUrl && /(?:pinterest\.|pin\.it)/i.test(finalUrl)) {
      const oembed = await fetchPinterestOembed(finalUrl);
      if (oembed) {
        imageUrl = oembed.imageUrl;
        if (!title && oembed.title) title = oembed.title;
        if (!author) author = oembed.author;
      }
    }

    if (imageUrl) {
      try {
        imageUrl = new URL(imageUrl, finalUrl).toString();
      } catch {
        // Keep raw imageUrl if URL resolution fails
      }
    }

    return {
      imageUrl: imageUrl || '',
      title: (title || urlObj.hostname.replace(/^www\./, '')).replace(/\s+/g, ' ').trim(),
      author: author || urlObj.hostname.replace(/^www\./, ''),
      sourceUrl: finalUrl
    };
  } catch {
    if (isPinterest) {
      const oembed = await fetchPinterestOembed(urlObj.toString());
      if (oembed?.imageUrl) {
        return {
          imageUrl: oembed.imageUrl,
          title: oembed.title || 'Pinterest',
          author: oembed.author || 'Pinterest',
          sourceUrl: urlObj.toString()
        };
      }
    }
    return null;
  }
}
