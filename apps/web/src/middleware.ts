import { NextResponse, type NextRequest } from 'next/server';
import { getSecurityHeaders } from '@/lib/security-headers';
import { getCorsHeaders } from '@/lib/cors';
import { mutationOriginAllowed } from '@/lib/request-security';
import { sessionActivity } from '@/lib/session-policy';
import { currentSessionCookiePolicy } from '@/lib/session-cookie';

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  // These public files contain no session data. The iframe supplies its own restrictive CSP.
  if (pathname === '/codelab-sandbox') return NextResponse.next();
  if (pathname.startsWith('/codelab-runtime/')) {
    const runtime = NextResponse.next();
    runtime.headers.set('Access-Control-Allow-Origin', '*');
    runtime.headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
    return runtime;
  }
  const api = pathname.startsWith('/api/');
  if (!api && (pathname.startsWith('/_next') || pathname.startsWith('/videos/') || pathname.startsWith('/images/') || pathname === '/offline.html' || /\.(ico|png|jpg|jpeg|svg|css|js|woff2?|ttf|eot|webp|json|map|txt|xml|mp4|webm|mp3|wav)$/i.test(pathname))) return NextResponse.next();
  const nonce = btoa(crypto.randomUUID());
  const security = getSecurityHeaders(nonce);
  const incoming = new Headers(request.headers);
  incoming.set('x-nonce', nonce);
  incoming.set('Content-Security-Policy', security['Content-Security-Policy']);
  incoming.set('x-lms-session-touch', sessionActivity(pathname, request.method, request.headers.get('x-lms-user-active') === '1') ? '1' : '0');
  let response: NextResponse;
  if (!mutationOriginAllowed(request)) {
    response = NextResponse.json({ error: 'Forbidden request origin.' }, { status: 403 });
  } else {
    const publicPage = ['/', '/login', '/mfa', '/register', '/activate', '/forgot-password', '/reset-password', '/terms', '/privacy', '/support', '/offline.html'].includes(pathname)
      || /^\/attachment-preview\/[a-zA-Z0-9-]{1,100}$/.test(pathname);
    response = !api && !publicPage && !currentSessionCookiePolicy().read.some(name => request.cookies.get(name)?.value)
      ? NextResponse.redirect(new URL(`/login?institute=${encodeURIComponent(pathname.split('/').filter(Boolean)[0] || 'ics')}`, request.url))
      : NextResponse.next({ request: { headers: incoming } });
  }
  for (const [key, value] of Object.entries({ ...security, ...getCorsHeaders(request) })) response.headers.set(key, value);
  if (pathname.startsWith('/api/assets/')) {
    response.headers.set('X-Frame-Options', 'SAMEORIGIN');
    const assetCsp = response.headers.get('Content-Security-Policy')?.replace("frame-ancestors 'none'", "frame-ancestors 'self'");
    if (assetCsp) response.headers.set('Content-Security-Policy', assetCsp);
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)'] };
