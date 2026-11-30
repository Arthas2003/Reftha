const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  getSystemFonts: () => ipcRenderer.invoke('get-system-fonts'),
  fetchLinkPreview: (url) => ipcRenderer.invoke('fetch-link-preview', url),
  fetchYouTubeFrame: (videoId, timestamp) => ipcRenderer.invoke('fetch-youtube-frame', videoId, timestamp)
});
