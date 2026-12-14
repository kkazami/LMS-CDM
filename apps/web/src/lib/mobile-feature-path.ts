const ALLOWED_ITE_PATHS = new Set([
  '/ite/nursery-library',
  '/ite/matatag',
  '/ite/ict-lab',
  '/ite/visual-kit',
  '/ite/lesson-plans',
]);

/** Only these existing ICS, IBE, and ITE workspaces may be opened by the native feature shell. */
export function mobileFeaturePath(value: string | null): string | null {
  if (!value || /[\\\s\x00-\x1f\x7f]/.test(value)) return null;
  const url = new URL(value, 'https://mobile.invalid');
  if (url.origin !== 'https://mobile.invalid' || url.pathname !== value.split(/[?#]/)[0]) return null;
  const segment = '[A-Za-z0-9_-]+';
  if (value.startsWith('/ics/')) {
    if (url.pathname === '/ics/help' || url.pathname === '/ics/report-a-problem') return url.pathname;
    if (url.pathname === '/ics/leaderboards') return url.pathname + url.search;
    if (url.pathname === '/ics/tasks' && url.search === '?view=notes') return '/ics/tasks?view=notes';
    if (new RegExp(`^/ics/courses/${segment}/classwork/${segment}/submissions$`).test(url.pathname)) return url.pathname;
    const allowedIcs = new RegExp(`^/ics/(?:learning-materials|teachers|organization|manage-leaderboard|courses/archived|activities/codelab(?:/${segment}){0,2}|activities/ohmward(?:/(?:primer|sandbox|progress|modules/${segment}|levels/${segment}|instructor(?:/students/${segment})?))?|knowledge-exchange(?:/${segment}){0,3}|courses/${segment}/(?:people|gradebook|labs(?:/${segment})?|classwork(?:/(?:forms/${segment}(?:/respond)?|${segment}))?))$`);
    return allowedIcs.test(url.pathname) ? url.pathname + url.search + url.hash : null;
  }
  if (value.startsWith('/ibe/')) {
    const allowedIbe = new RegExp(`^/ibe/(?:business-plan(?:/${segment})?|financial-statements(?:/${segment})?|hall-of-fame|learning-hub|mock-interview|wordwise|consultation|consultation-management|gradebooks|courses/archived|tasks|manage-leaderboard|teachers)$`);
    return allowedIbe.test(url.pathname) ? url.pathname + url.search + url.hash : null;
  }
  if (value.startsWith('/ite/')) {
    if (value !== url.pathname || url.search || url.hash) return null;
    return ALLOWED_ITE_PATHS.has(url.pathname) ? url.pathname : null;
  }
  return null;
}
