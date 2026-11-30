const { app, BrowserWindow, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { exec } = require('child_process');

// Cache system fonts in memory after first query
let cachedSystemFonts = null;

function queryWindowsRegistryFonts(key) {
  return new Promise((resolve) => {
    exec(`reg query "${key}"`, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) {
        resolve([]);
        return;
      }
      const fonts = [];
      const lines = stdout.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('HKEY_')) continue;
        const match = trimmed.match(/^(.+?)\s+REG_/i);
        if (match && match[1]) {
          const name = match[1]
            .replace(/\s*\((TrueType|OpenType|All res|VGA|120,96,96)\)/gi, '')
            .replace(/\s*&.*$/, '')
            .replace(/^[?@]\s*/, '')
            .trim();
          if (name && !name.startsWith('@')) {
            fonts.push(name);
          }
        }
      }
      resolve(fonts);
    });
  });
}

ipcMain.handle('get-system-fonts', async () => {
  if (cachedSystemFonts && cachedSystemFonts.length > 0) {
    return cachedSystemFonts;
  }
  try {
    if (process.platform === 'win32') {
      const [hklm, hkcu] = await Promise.all([
        queryWindowsRegistryFonts('HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts'),
        queryWindowsRegistryFonts('HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts')
      ]);
      const combined = Array.from(new Set([...hklm, ...hkcu])).sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      );
      if (combined.length > 0) {
        cachedSystemFonts = combined;
        return cachedSystemFonts;
      }
    }
  } catch (err) {
    console.error('Error fetching system fonts:', err);
  }
  return [];
});

ipcMain.handle('fetch-link-preview', async (_event, rawUrl) => {
  try {
    const { fetchLinkPreview } = await import('../server/linkPreview.mjs');
    return await fetchLinkPreview(rawUrl);
  } catch (err) {
    console.warn('fetch-link-preview failed:', err);
    return null;
  }
});

ipcMain.handle('fetch-youtube-frame', async (_event, videoId, timestamp) => {
  try {
    const { fetchYouTubeFrame } = await import('../server/youtubeFrame.mjs');
    return await fetchYouTubeFrame(videoId, timestamp);
  } catch (err) {
    console.warn('fetch-youtube-frame failed:', err);
    return null;
  }
});

const isDev = process.env.NODE_ENV === 'development';
const distDir = path.join(__dirname, '../dist');

// MIME types for local static server
const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

let localServerUrl = 'http://localhost:5173';
let localServer = null;

function startLocalServer() {
  return new Promise((resolve) => {
    if (isDev) {
      resolve('http://localhost:5173');
      return;
    }

    localServer = http.createServer((req, res) => {
      let reqPath = decodeURI(req.url.split('?')[0]);
      if (reqPath === '/' || !reqPath) reqPath = '/index.html';

      let filePath = path.join(distDir, reqPath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(500);
          res.end('File error');
          return;
        }
        res.writeHead(200, {
          'Content-Type': contentType,
          'Access-Control-Allow-Origin': '*'
        });
        res.end(content);
      });
    });

    localServer.on('error', (err) => {
      console.error('Local server error:', err);
      resolve(`file://${path.join(distDir, 'index.html')}`);
    });

    localServer.listen(0, '127.0.0.1', () => {
      const port = localServer.address().port;
      localServerUrl = `http://127.0.0.1:${port}`;
      resolve(localServerUrl);
    });
  });
}

function createWindow(targetUrl) {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    title: 'Reftha - Visual Reference Studio',
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false
    }
  });

  if (targetUrl.startsWith('file://')) {
    mainWindow.loadFile(path.join(distDir, 'index.html'));
  } else {
    mainWindow.loadURL(targetUrl);
  }

  // Open external links in user default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      // Don't intercept internal iframe navigations
      if (!url.includes('youtube.com/embed') && !url.includes('youtube-nocookie.com/embed')) {
        shell.openExternal(url);
        return { action: 'deny' };
      }
    }
    return { action: 'allow' };
  });
}

app.whenReady().then(async () => {
  const urlToLoad = await startLocalServer();
  createWindow(urlToLoad);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(urlToLoad);
  });
});

app.on('window-all-closed', () => {
  if (localServer) {
    try { localServer.close(); } catch {}
  }
  if (process.platform !== 'darwin') app.quit();
});
