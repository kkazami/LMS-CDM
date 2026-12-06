import { isInstituteCode } from './state';

/**
 * Institute-scoped routes the Administrator Console may show
 * (`/<institute>/<route>/...`). Anything else under an institute is sent back
 * to that institute's dashboard. Authorization itself is enforced by the web
 * server; this only keeps the console focused on administration pages.
 */
export const ADMIN_CONSOLE_ROUTES: readonly string[] = [
  'academic-operations', 'admin', 'accounts', 'logs', 'backup', 'security', 'settings', 'help',
  'reports', 'report-a-problem', 'institute-administration', 'analytics', 'users', 'profile',
];

export interface RouteDecision {
  /** Institute code found in the path, if any. */
  institute?: string;
  /** Where to send the window instead, when the route is not allowed. */
  redirectTo?: string;
}

export function checkConsoleRoute(rawUrl: string, webUrl: string): RouteDecision {
  let url: URL;
  try { url = new URL(rawUrl); } catch { return {}; }
  if (url.origin !== new URL(webUrl).origin) return {};
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length === 0 || !isInstituteCode(segments[0])) return {};
  const institute = segments[0];
  if (segments.length >= 2 && !ADMIN_CONSOLE_ROUTES.includes(segments[1])) {
    return { institute, redirectTo: `${webUrl}/${institute}` };
  }
  return { institute };
}

/** Same-origin `/api/` URLs are file downloads that need the session cookie. */
export function isSameOriginApiUrl(rawUrl: string, webUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return !url.username && !url.password && url.origin === new URL(webUrl).origin && url.pathname.startsWith('/api/');
  } catch { return false; }
}
