// Hand-maintained CommonJS copy of preload.ts, used by `pnpm dev:desktop` (tsx).
// Keep the exposed API identical to preload.ts.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  getVersion: () => process.env.npm_package_version || '1.0.0',
  isElectron: true,
  isDesktopAdmin: true,

  // ── Admin Desktop IPC Bridges ──
  /** Saves text exports (csv/json/txt) or a base64-encoded PDF through a native Save dialog. */
  exportFile: (args) =>
    ipcRenderer.invoke('admin:export-file', args),
  printPdf: () =>
    ipcRenderer.invoke('admin:print-pdf'),
  notify: (args) =>
    ipcRenderer.send('admin:notify', args),
  getAppInfo: () =>
    ipcRenderer.invoke('admin:get-app-info'),
  openExportsFolder: () =>
    ipcRenderer.invoke('admin:open-exports-folder'),
});
