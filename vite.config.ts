import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fetchLinkPreview } from './server/linkPreview.mjs'
import { fetchYouTubeFrame } from './server/youtubeFrame.mjs'

function refthaWebApiPlugin(): Plugin {
  const attachMiddleware = (middlewares: { use: Function }) => {
    middlewares.use('/api/link-preview', async (req: { url?: string }, res: { statusCode: number; setHeader: Function; end: Function }) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://localhost');
        const targetUrl = reqUrl.searchParams.get('url') || '';
        if (!targetUrl) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Missing url query parameter' }));
          return;
        }
        const preview = await fetchLinkPreview(targetUrl);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(preview));
      } catch {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(null));
      }
    });

    middlewares.use('/api/youtube-frame', async (req: { url?: string }, res: { statusCode: number; setHeader: Function; end: Function }) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://localhost');
        const videoId = reqUrl.searchParams.get('v') || '';
        const ts = Number(reqUrl.searchParams.get('t') || 0);
        if (!videoId) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Missing v query parameter' }));
          return;
        }
        const frame = await fetchYouTubeFrame(videoId, ts);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(frame));
      } catch {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(null));
      }
    });
  };

  return {
    name: 'reftha-web-api',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), refthaWebApiPlugin()],
  base: './',
  server: {
    port: 5173,
    strictPort: true
  }
})
