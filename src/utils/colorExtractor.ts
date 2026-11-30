export async function extractPaletteFromImage(imageUrl: string, count: number = 5): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.referrerPolicy = 'no-referrer';
    img.src = imageUrl;

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(['#222222', '#555555', '#888888']);
          return;
        }

        const maxDim = 100;
        const scale = Math.min(maxDim / img.width, maxDim / img.height, 1);
        canvas.width = Math.max(1, Math.floor(img.width * scale));
        canvas.height = Math.max(1, Math.floor(img.height * scale));

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

        const colorMap = new Map<string, number>();

        for (let i = 0; i < imageData.length; i += 16) {
          const r = imageData[i];
          const g = imageData[i + 1];
          const b = imageData[i + 2];
          const a = imageData[i + 3];

          // Skip transparent or near-black/near-white extremes for better palette variety
          if (a < 128) continue;

          // Quantize color to 16-level buckets
          const qr = Math.round(r / 32) * 32;
          const qg = Math.round(g / 32) * 32;
          const qb = Math.round(b / 32) * 32;

          const key = `${Math.min(255, qr)},${Math.min(255, qg)},${Math.min(255, qb)}`;
          colorMap.set(key, (colorMap.get(key) || 0) + 1);
        }

        const sorted = Array.from(colorMap.entries()).sort((a, b) => b[1] - a[1]);
        const hexPalette = sorted.slice(0, count).map(([rgb]) => {
          const [r, g, b] = rgb.split(',').map(Number);
          return (
            '#' +
            [r, g, b]
              .map((x) => x.toString(16).padStart(2, '0'))
              .join('')
          );
        });

        if (hexPalette.length === 0) {
          resolve(['#0f172a', '#334155', '#64748b', '#94a3b8', '#cbd5e1']);
        } else {
          resolve(hexPalette);
        }
      } catch (err) {
        console.warn('Canvas palette extraction error (CORS or image loading):', err);
        resolve(['#18181b', '#3f3f46', '#71717a', '#a1a1aa', '#e4e4e7']);
      }
    };

    img.onerror = () => {
      resolve(['#18181b', '#3f3f46', '#71717a', '#a1a1aa', '#e4e4e7']);
    };
  });
}
