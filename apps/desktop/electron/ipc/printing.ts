import { BrowserWindow, dialog } from 'electron';
import * as fs from 'fs';
import { defaultExportPath, showInFolder } from './file-system';
import { notify } from './notifications';

/** Prints the current page to PDF and saves it through a native Save dialog. */
export async function printCurrentPageToPdf(win: BrowserWindow, options: { announce?: boolean } = {}):
  Promise<{ success: boolean; path?: string; error?: string }> {
  try {
    const pdfData = await win.webContents.printToPDF({ printBackground: true, landscape: false });
    const result = await dialog.showSaveDialog(win, {
      title: 'Save page as PDF',
      defaultPath: defaultExportPath('cdm-lms-admin-' + new Date().toISOString().slice(0, 10) + '.pdf'),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (!result.filePath) return { success: false };
    fs.writeFileSync(result.filePath, pdfData);
    if (options.announce) {
      const saved = result.filePath;
      notify({ title: 'PDF saved', body: saved, actionLabel: 'Show in folder', onClick: () => showInFolder(saved) });
    }
    return { success: true, path: result.filePath };
  } catch (err) {
    const message = (err as Error)?.message || 'Could not create the PDF';
    if (options.announce) notify({ title: 'PDF export failed', body: message });
    return { success: false, error: message };
  }
}
