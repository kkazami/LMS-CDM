import { Menu, BrowserWindow, app } from 'electron';
import { showAppDialog } from './dialog';
import { getInstitute } from './state';
import { openExportsFolder } from './ipc/file-system';
import { printCurrentPageToPdf } from './ipc/printing';

export interface MenuActions {
  /** Signs out on the server, clears the local session and shows the admin login. */
  signOut: () => void;
}

export function setupMenu(mainWindow: BrowserWindow, WEB_URL: string, actions: MenuActions) {
  const isMac = process.platform === 'darwin';
  const go = (route = '') => {
    if (mainWindow.isDestroyed()) return;
    mainWindow.loadURL(`${WEB_URL}/${getInstitute()}${route}`).catch(() => { /* handled by did-fail-load */ });
  };

  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { role: 'about' as const },
        { type: 'separator' as const },
        { role: 'quit' as const },
      ],
    }] : []),

    {
      label: 'Navigate',
      submenu: [
        { label: 'Dashboard', accelerator: 'CmdOrCtrl+1', click: () => go() },
        { label: 'Course Management', accelerator: 'CmdOrCtrl+2', click: () => go('/admin/courses') },
        { label: 'Account Management', accelerator: 'CmdOrCtrl+3', click: () => go('/accounts') },
        { label: 'Permission Matrix', accelerator: 'CmdOrCtrl+4', click: () => go('/accounts/permissions') },
        { type: 'separator' },
        { label: 'Audit Logs', accelerator: 'CmdOrCtrl+5', click: () => go('/logs') },
        { label: 'Backup & Recovery', accelerator: 'CmdOrCtrl+6', click: () => go('/backup') },
        { label: 'Security Tools', accelerator: 'CmdOrCtrl+7', click: () => go('/security') },
        { type: 'separator' },
        { label: 'Reports', accelerator: 'CmdOrCtrl+8', click: () => go('/reports') },
        { label: 'System Settings', accelerator: 'CmdOrCtrl+9', click: () => go('/admin/settings') },
        { type: 'separator' },
        {
          label: 'Back',
          accelerator: isMac ? 'Cmd+[' : 'Alt+Left',
          click: () => { if (mainWindow.webContents.navigationHistory.canGoBack()) mainWindow.webContents.navigationHistory.goBack(); },
        },
        {
          label: 'Forward',
          accelerator: isMac ? 'Cmd+]' : 'Alt+Right',
          click: () => { if (mainWindow.webContents.navigationHistory.canGoForward()) mainWindow.webContents.navigationHistory.goForward(); },
        },
      ],
    },

    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },

    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' as const }]),
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },

    {
      label: 'Tools',
      submenu: [
        { label: 'Create backup now', click: () => go('/admin/database?tab=backups') },
        {
          label: 'Open exports folder',
          click: () => {
            openExportsFolder().then((result) => {
              if (!result.success) showAppDialog(mainWindow, { kind: 'error', title: 'Could not open the exports folder', message: 'Check that your Documents folder is available, then try again.' });
            });
          },
        },
        {
          label: 'Print current page to PDF',
          accelerator: 'CmdOrCtrl+Shift+P',
          click: () => { void printCurrentPageToPdf(mainWindow, { announce: true }); },
        },
        { type: 'separator' },
        { label: 'Sign Out', accelerator: 'CmdOrCtrl+Shift+Q', click: () => actions.signOut() },
      ],
    },

    {
      label: 'Help',
      submenu: [
        { label: 'Help Center', click: () => go('/help') },
        { label: 'Report a problem', click: () => go('/report-a-problem') },
        { type: 'separator' },
        {
          label: 'About CdM LMS Admin Console',
          click: () => {
            showAppDialog(mainWindow, {
              kind: 'info',
              title: 'CdM LMS Desktop Admin',
              message: 'Version ' + app.getVersion() + '\n\nThe administrator\'s dedicated desktop console for managing CdM LMS.\n\nFeatures: Course Management, Account Administration, RBAC Permissions, Audit Logs, Reports, System Settings, Backup & Recovery, Security Tools.',
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}
