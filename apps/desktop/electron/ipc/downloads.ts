import { BrowserWindow, Session } from 'electron';
import * as path from 'path';
import { defaultExportPath, showInFolder } from './file-system';
import { notify } from './notifications';

/**
 * Handles every download in the admin session (report exports, backups,
 * blob downloads triggered by the web app): native Save dialog defaulting to
 * Documents/CdM LMS Exports, taskbar progress, and a notification when done.
 */
export function setupDownloads(adminSession: Session, getWindow: () => BrowserWindow | null): void {
  const active = new Set<Electron.DownloadItem>();

  const updateProgress = () => {
    const win = getWindow();
    if (!win || win.isDestroyed()) return;
    if (active.size === 0) { win.setProgressBar(-1); return; }
    let received = 0, total = 0, unknown = false;
    for (const item of active) {
      const size = item.getTotalBytes();
      if (size <= 0) unknown = true;
      received += item.getReceivedBytes();
      total += size;
    }
    // A value above 1 shows an indeterminate bar on Windows.
    win.setProgressBar(unknown || total === 0 ? 2 : Math.min(received / total, 1));
  };

  adminSession.on('will-download', (_event, item) => {
    const fileName = path.basename(item.getFilename() || 'download');
    const ext = path.extname(fileName).replace('.', '').toLowerCase();
    item.setSaveDialogOptions({
      title: 'Save file',
      defaultPath: defaultExportPath(fileName),
      ...(ext ? { filters: [{ name: ext.toUpperCase(), extensions: [ext] }, { name: 'All files', extensions: ['*'] }] } : {}),
    });

    active.add(item);
    updateProgress();

    item.on('updated', updateProgress);
    item.once('done', (_e, state) => {
      active.delete(item);
      updateProgress();
      const savePath = item.getSavePath();
      const savedName = savePath ? path.basename(savePath) : fileName;
      if (state === 'completed') {
        getWindow()?.flashFrame(true);
        notify({
          title: 'Download complete',
          body: `${savedName} saved. Click to show in folder.`,
          actionLabel: 'Show in folder',
          onClick: () => showInFolder(savePath),
        });
      } else if (state === 'interrupted') {
        notify({ title: 'Download failed', body: `${savedName} could not be downloaded. Check your connection and try again.` });
      }
      // 'cancelled' (including a cancelled Save dialog) needs no notification.
    });
  });
}
