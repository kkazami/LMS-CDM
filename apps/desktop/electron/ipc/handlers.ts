import { ipcMain, BrowserWindow, dialog, app } from 'electron';
import * as fs from 'fs';
import { isTrustedIpc } from '../security';
import { defaultExportPath, isSafeFileName, openExportsFolder } from './file-system';
import { printCurrentPageToPdf } from './printing';
import { notify } from './notifications';

const EXPORT_TYPES = ['csv', 'json', 'txt', 'pdf'] as const;
type ExportType = typeof EXPORT_TYPES[number];
const MAX_EXPORT_CHARS = 50 * 1024 * 1024;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export function registerIpcHandlers(mainWindow: BrowserWindow, trustedWebUrl: string) {
  const isAuthorizedSender = (event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent) =>
    isTrustedIpc(event, mainWindow.webContents, trustedWebUrl);

  // ─── 1. Export Data as File (CSV, JSON, TXT as text; PDF as base64) ───
  ipcMain.handle('admin:export-file', async (event, args: {
    fileName: string;
    content: string;
    fileType: ExportType;
  }) => {
    if (!isAuthorizedSender(event)) {
      return { success: false, error: 'Unauthorized IPC origin' };
    }
    if (!args || !isSafeFileName(args.fileName) || typeof args.content !== 'string' ||
      args.content.length > MAX_EXPORT_CHARS || !EXPORT_TYPES.includes(args.fileType) ||
      (args.fileType === 'pdf' && !BASE64.test(args.content.replace(/\s/g, '')))) {
      return { success: false, error: 'Invalid export arguments' };
    }
    const { content, fileType } = args;
    const fileName = args.fileName.toLowerCase().endsWith('.' + fileType) ? args.fileName : `${args.fileName}.${fileType}`;

    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Data',
      defaultPath: defaultExportPath(fileName),
      filters: [{ name: fileType.toUpperCase(), extensions: [fileType] }],
    });

    if (!result.filePath) return { success: false };
    try {
      if (fileType === 'pdf') fs.writeFileSync(result.filePath, Buffer.from(content.replace(/\s/g, ''), 'base64'));
      else fs.writeFileSync(result.filePath, content, 'utf-8');
      return { success: true, path: result.filePath };
    } catch (err) {
      return { success: false, error: (err as Error).message || 'Could not save the file' };
    }
  });

  // ─── 2. Print Current Page to PDF ───
  ipcMain.handle('admin:print-pdf', async (event) => {
    if (!isAuthorizedSender(event)) {
      return { success: false, error: 'Unauthorized IPC origin' };
    }
    return printCurrentPageToPdf(mainWindow);
  });

  // ─── 3. Show Native OS Notification ───
  ipcMain.on('admin:notify', (event, args: { title: string; body: string }) => {
    if (!isAuthorizedSender(event)) {
      return;
    }
    if (!args || typeof args.title !== 'string' || typeof args.body !== 'string') return;
    notify({ title: args.title, body: args.body });
  });

  // ─── 4. Get App Info (Omit sensitive local filesystem paths) ───
  ipcMain.handle('admin:get-app-info', (event) => {
    if (!isAuthorizedSender(event)) {
      return null;
    }
    return {
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      nodeVersion: process.versions.node,
    };
  });

  // ─── 5. Open the local exports folder ───
  ipcMain.handle('admin:open-exports-folder', async (event) => {
    if (!isAuthorizedSender(event)) {
      return { success: false, error: 'Unauthorized IPC origin' };
    }
    const result = await openExportsFolder();
    // Do not reveal the local path to web content.
    return { success: result.success, ...(result.error ? { error: result.error } : {}) };
  });
}
