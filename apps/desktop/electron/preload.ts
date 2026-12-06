import { contextBridge, ipcRenderer } from 'electron';

type ExportFileType = 'csv' | 'json' | 'txt' | 'pdf';

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  getVersion: () => process.env.npm_package_version || '1.0.0',
  isElectron: true,
  isDesktopAdmin: true,

  // ── Admin Desktop IPC Bridges ──
  /** Saves text exports (csv/json/txt) or a base64-encoded PDF through a native Save dialog. */
  exportFile: (args: { fileName: string; content: string; fileType: ExportFileType }) =>
    ipcRenderer.invoke('admin:export-file', args),
  printPdf: () =>
    ipcRenderer.invoke('admin:print-pdf'),
  notify: (args: { title: string; body: string }) =>
    ipcRenderer.send('admin:notify', args),
  getAppInfo: () =>
    ipcRenderer.invoke('admin:get-app-info'),
  openExportsFolder: () =>
    ipcRenderer.invoke('admin:open-exports-folder'),
});
