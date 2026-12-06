import { app, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

export const EXPORTS_FOLDER_NAME = 'CdM LMS Exports';

/** Documents/CdM LMS Exports, created on demand. Returns undefined if unavailable. */
export function getExportsDir(create = true): string | undefined {
  try {
    const dir = path.join(app.getPath('documents'), EXPORTS_FOLDER_NAME);
    if (create) fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    return undefined;
  }
}

/** Default path for a Save dialog: inside the exports folder when it exists. */
export function defaultExportPath(fileName: string): string {
  const dir = getExportsDir();
  return dir ? path.join(dir, fileName) : fileName;
}

export async function openExportsFolder(): Promise<{ success: boolean; path?: string; error?: string }> {
  const dir = getExportsDir();
  if (!dir) return { success: false, error: 'Exports folder is unavailable' };
  const error = await shell.openPath(dir);
  return error ? { success: false, error } : { success: true, path: dir };
}

export function showInFolder(filePath: string): void {
  try { shell.showItemInFolder(filePath); } catch { /* file was moved or deleted */ }
}

/** Accepts a plain file name only: no folders, control characters or reserved names. */
export function isSafeFileName(fileName: unknown): fileName is string {
  return typeof fileName === 'string' && fileName.length > 0 && fileName.length <= 200 &&
    !/[\\/:*?"<>|\x00-\x1f]/.test(fileName) && !/^\.+$/.test(fileName) &&
    !/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(fileName);
}
