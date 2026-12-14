import { app, BrowserWindow } from 'electron';
import * as path from 'path';
import { rendererPreferences } from './security';
import { getInstitute } from './state';

export interface AppDialogContent {
  kind: 'error' | 'info';
  title: string;
  message: string;
}

/**
 * In-app replacement for dialog.showMessageBox: a modal window styled like the
 * LMS (institute colours, light and dark). The page only displays the text and
 * closes itself, so it needs no preload or native access.
 */
export function showAppDialog(parent: BrowserWindow, { kind, title, message }: AppDialogContent): void {
  if (parent.isDestroyed()) return;
  const dialog = new BrowserWindow({
    parent,
    modal: true,
    width: 440,
    height: 340,
    useContentSize: true,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title,
    backgroundColor: '#141824',
    webPreferences: { ...rendererPreferences, session: parent.webContents.session },
  });
  dialog.removeMenu();
  dialog.once('ready-to-show', () => dialog.show());
  // Same root resolution as main.ts: compiled output sits one level deeper when packaged.
  const root = app.isPackaged ? path.join(__dirname, '../..') : path.join(__dirname, '..');
  dialog.loadFile(path.join(root, 'renderer', 'dialog.html'), {
    query: { kind, title, message, institute: getInstitute() },
  }).catch(() => { if (!dialog.isDestroyed()) dialog.destroy(); });
}
