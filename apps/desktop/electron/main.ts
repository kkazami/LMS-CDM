import { app, BrowserWindow, shell, screen, session as electronSession } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { setupMenu } from './menu';
import { registerIpcHandlers } from './ipc/handlers';
import { setupDownloads } from './ipc/downloads';
import { resolveDesktopWebUrl } from './web-url';
import { rendererPreferences, isTrustedNavigation, isSafeExternal, isAllowedRendererPermission } from './security';
import { checkConsoleRoute, isSameOriginApiUrl } from './routes';
import { getInstitute, setInstitute, isInstituteCode, getWindowBounds, setWindowBounds } from './state';

const IS_DEV = !app.isPackaged;
const WEB_URL = resolveDesktopWebUrl(process.env.LMS_WEB_URL, IS_DEV);
const DESKTOP_ROOT = app.isPackaged ? path.join(__dirname, '../..') : path.join(__dirname, '..');
const RECONNECT_PAGE = path.join(DESKTOP_ROOT, 'renderer', 'index.html');
const ADMIN_ROLES = ['ADMIN', 'SUPER_USER'];
const SESSION_COOKIES = ['__Host-lumina_session', 'lumina_session'];
const NETWORK_TIMEOUT_MS = 10_000;
const UNRESPONSIVE_GRACE_MS = 10_000;

// Administrative console entry point (ADMIN and SUPER_USER).
const adminLoginUrl = () => `${WEB_URL}/login?institute=${encodeURIComponent(getInstitute())}&desktop=admin`;
const dashboardUrl = () => `${WEB_URL}/${getInstitute()}`;

let mainWindow: BrowserWindow | null = null;

/**
 * Validates and safely opens an external URL in the default system browser.
 * Only allows https: protocols (or http: on localhost during local development).
 * Rejects non-HTTP schemes (file:, smb:, tel:, mailto:, local application launchers).
 */
function safeOpenExternal(rawUrl: string): void {
  try {
    if (isSafeExternal(rawUrl, IS_DEV)) {
      shell.openExternal(rawUrl).catch((err) => {
        console.warn('Failed to open external URL:', err.message);
      });
    } else {
      console.warn('Blocked external URL navigation');
    }
  } catch {
    // Malformed URL, reject
  }
}

/**
 * New-window requests: same-origin API files (report exports, backups) are
 * downloaded inside the app so the session cookie is kept; everything else
 * goes to the system browser.
 */
function handleWindowOpen(contents: Electron.WebContents, url: string): { action: 'deny' } {
  if (isSameOriginApiUrl(url, WEB_URL)) {
    const target = mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : contents;
    target.downloadURL(url);
  } else {
    safeOpenExternal(url);
  }
  return { action: 'deny' };
}

async function fetchWithTimeout(adminSession: Electron.Session, url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  try {
    return await adminSession.fetch(url, { credentials: 'include', cache: 'no-store', ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Ends the server session (best effort), then clears local cookies. */
async function endSession(adminSession: Electron.Session): Promise<void> {
  try {
    await fetchWithTimeout(adminSession, `${WEB_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: WEB_URL, 'Content-Type': 'application/json' },
      body: '{}',
    });
  } catch (err) {
    console.warn('[auth] Server logout failed; clearing local session anyway:', (err as Error).message);
  }
  await adminSession.clearStorageData({ storages: ['cookies'] });
}

type StartTarget = { url: string; offline?: boolean };

/** Verifies the stored session with the server and picks the first page. */
async function resolveStartTarget(adminSession: Electron.Session): Promise<StartTarget> {
  let hasSession = false;
  try {
    const cookies = await adminSession.cookies.get({ url: WEB_URL });
    hasSession = cookies.some(cookie => SESSION_COOKIES.includes(cookie.name));
  } catch { /* treat as signed out */ }
  if (!hasSession) return { url: adminLoginUrl() };

  try {
    const res = await fetchWithTimeout(adminSession, `${WEB_URL}/api/auth/me`);
    if (res.status === 401 || res.status === 403) return { url: adminLoginUrl() };
    if (!res.ok) return { url: dashboardUrl(), offline: true };
    const data = await res.json() as { user?: { role?: string; institute?: { code?: string } } };
    const role = String(data.user?.role || '').toUpperCase();
    const code = String(data.user?.institute?.code || '').toLowerCase();
    if (isInstituteCode(code)) setInstitute(code);
    if (!ADMIN_ROLES.includes(role)) {
      // The console is for administrators only: end this session and ask for an admin sign-in.
      await endSession(adminSession);
      return { url: adminLoginUrl() };
    }
    return { url: dashboardUrl() };
  } catch {
    return { url: dashboardUrl(), offline: true };
  }
}

function initialWindowBounds(): { width: number; height: number; x?: number; y?: number; maximized: boolean } {
  const fallback = { width: 1400, height: 900, maximized: false };
  const saved = getWindowBounds();
  if (!saved) return fallback;
  const width = Math.max(1024, saved.width);
  const height = Math.max(700, saved.height);
  const maximized = saved.maximized === true;
  if (saved.x === undefined || saved.y === undefined) return { width, height, maximized };
  const rect = { x: saved.x, y: saved.y, width, height };
  // Only restore the position if the window is still mostly on a connected display.
  const visible = screen.getAllDisplays().some(({ workArea: a }) => {
    const overlapX = Math.min(rect.x + rect.width, a.x + a.width) - Math.max(rect.x, a.x);
    const overlapY = Math.min(rect.y + rect.height, a.y + a.height) - Math.max(rect.y, a.y);
    return overlapX >= 200 && overlapY >= 100;
  });
  return visible ? { ...rect, maximized } : { width, height, maximized };
}

function createWindow() {
  const adminSession = electronSession.fromPartition('persist:lumina-admin', {
    cache: true,
  });

  // Keep the server's CSP; never replace it with a more permissive desktop policy.
  adminSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    callback(contents === mainWindow?.webContents &&
      isAllowedRendererPermission(permission, details.isMainFrame, details.requestingUrl, WEB_URL));
  });
  adminSession.setPermissionCheckHandler((contents, permission, requestingOrigin, details) =>
    contents === mainWindow?.webContents && isTrustedNavigation(requestingOrigin, WEB_URL) &&
    isAllowedRendererPermission(permission, details.isMainFrame, details.requestingUrl || '', WEB_URL));

  const iconPath = path.join(DESKTOP_ROOT, 'assets', 'icon.png');
  const hasIcon = fs.existsSync(iconPath);
  const bounds = initialWindowBounds();

  const win = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    ...(bounds.x !== undefined && bounds.y !== undefined ? { x: bounds.x, y: bounds.y } : {}),
    minWidth: 1024,
    minHeight: 700,
    title: 'CdM LMS — Administrator Console',
    ...(hasIcon ? { icon: iconPath } : {}),
    backgroundColor: '#0d0f17',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      ...rendererPreferences,
      session: adminSession,
    },
  });

  mainWindow = win;
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} CdMDesktopAdmin/1.0.0 LuminaDesktopAdmin/1.0.0`);

  // ─── Window bounds persistence ───
  let boundsTimer: NodeJS.Timeout | undefined;
  const saveBounds = () => {
    if (win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
    const b = win.getNormalBounds();
    setWindowBounds({ x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() });
  };
  const scheduleSaveBounds = () => {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(saveBounds, 800);
  };
  win.on('resize', scheduleSaveBounds);
  win.on('move', scheduleSaveBounds);
  win.on('maximize', scheduleSaveBounds);
  win.on('unmaximize', scheduleSaveBounds);
  win.on('close', () => { clearTimeout(boundsTimer); saveBounds(); });

  // ─── Splash Screen ───
  const splashWindow = new BrowserWindow({
    width: 480,
    height: 360,
    frame: false,
    transparent: false,
    resizable: false,
    alwaysOnTop: true,
    backgroundColor: '#0d0f17',
    webPreferences: { ...rendererPreferences, session: adminSession },
  });
  splashWindow.loadFile(path.join(DESKTOP_ROOT, 'renderer', 'splash.html'));

  let shown = false;
  const showMain = () => {
    if (shown || win.isDestroyed()) return;
    shown = true;
    if (!splashWindow.isDestroyed()) splashWindow.destroy();
    if (bounds.maximized) win.maximize();
    win.show();
    win.focus();
  };
  win.once('ready-to-show', showMain);
  // Never leave the user staring at the splash screen.
  setTimeout(showMain, 20_000);

  // ─── Reconnect / recovery ───
  let lastUrl = dashboardUrl();
  let unresponsiveTimer: NodeJS.Timeout | undefined;

  const showReconnect = (reason: 'offline' | 'crashed' | 'unresponsive', retryUrl?: string) => {
    if (win.isDestroyed()) return;
    const target = retryUrl && isTrustedNavigation(retryUrl, WEB_URL) && !isSameOriginApiUrl(retryUrl, WEB_URL) ? retryUrl : lastUrl;
    win.loadFile(RECONNECT_PAGE, {
      query: { server: WEB_URL, retry: target, institute: getInstitute(), reason },
    }).catch(() => { /* nothing else to fall back to */ });
  };

  const loadTrusted = (url: string) => {
    win.loadURL(url).catch(() => { /* did-fail-load shows the reconnect page */ });
  };

  win.webContents.on('did-fail-load', (_event, errorCode, _description, validatedURL, isMainFrame) => {
    // -3 (ERR_ABORTED) happens on normal redirects and downloads; ignore it.
    if (!isMainFrame || errorCode === -3 || validatedURL.startsWith('file:')) return;
    showReconnect('offline', validatedURL);
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return;
    console.warn('[desktop] Renderer process gone:', details.reason);
    showReconnect('crashed');
  });

  win.on('unresponsive', () => {
    clearTimeout(unresponsiveTimer);
    unresponsiveTimer = setTimeout(() => showReconnect('unresponsive'), UNRESPONSIVE_GRACE_MS);
  });
  win.on('responsive', () => clearTimeout(unresponsiveTimer));

  // ─── Start: verify the session with the server ───
  resolveStartTarget(adminSession).then((target) => {
    if (target.offline) {
      lastUrl = target.url;
      showReconnect('offline', target.url);
    } else {
      loadTrusted(target.url);
    }
  });

  // ─── Navigation Guard — Block external URLs ───
  const guardNavigation = (event: Electron.Event, url: string) => {
    try {
      if (!isTrustedNavigation(url, WEB_URL)) {
        event.preventDefault();
        safeOpenExternal(url);
      }
    } catch {
      event.preventDefault();
    }
  };
  win.webContents.on('will-navigate', guardNavigation);
  win.webContents.on('will-redirect', (event, url, _inPlace, mainFrame) => {
    if (mainFrame) guardNavigation(event, url);
  });

  // ─── External Links / in-app downloads ───
  win.webContents.setWindowOpenHandler(({ url }) => handleWindowOpen(win.webContents, url));

  // ─── Admin route guard (full loads and client-side navigation) ───
  const enforceConsoleRoute = (url: string) => {
    if (!isTrustedNavigation(url, WEB_URL)) return;
    const decision = checkConsoleRoute(url, WEB_URL);
    if (decision.institute) setInstitute(decision.institute);
    if (decision.redirectTo) {
      loadTrusted(decision.redirectTo);
      return;
    }
    if (!isSameOriginApiUrl(url, WEB_URL)) lastUrl = url;
  };
  win.webContents.on('did-navigate', (_event, url) => enforceConsoleRoute(url));
  win.webContents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame) enforceConsoleRoute(url);
  });

  win.on('closed', () => {
    clearTimeout(unresponsiveTimer);
    if (mainWindow === win) mainWindow = null;
  });

  setupMenu(win, WEB_URL, {
    signOut: () => {
      endSession(adminSession).finally(() => loadTrusted(adminLoginUrl()));
    },
  });
  registerIpcHandlers(win, WEB_URL);
}

let downloadsReady = false;
function ensureDownloads() {
  if (downloadsReady) return;
  downloadsReady = true;
  setupDownloads(electronSession.fromPartition('persist:lumina-admin', { cache: true }), () => mainWindow);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  if (process.platform === 'win32') {
    // Needed for Windows toast notifications (download complete, etc.).
    app.setAppUserModelId(app.isPackaged ? 'com.lumina.lms.admin' : process.execPath);
  }

  app.whenReady().then(() => {
    ensureDownloads();
    createWindow();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('web-contents-created', (_, contents) => {
  contents.setWindowOpenHandler(({ url }) => handleWindowOpen(contents, url));
});
