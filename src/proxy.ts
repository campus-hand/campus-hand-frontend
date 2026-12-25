import { type NextRequest, NextResponse } from 'next/server';
import { SecurityHeaders } from '@/lib/security-headers';

const headers = new SecurityHeaders({
  apiUrl: process.env.NEXT_PUBLIC_API_URL,
  dev: process.env.NODE_ENV === 'development',
});

/**
 * Gives sign-in, sign-up, payment and Settings a strict Content Security
 * Policy with a fresh nonce per request. Next reads the nonce from the
 * request's CSP header and puts it on its own scripts.
 */
export function proxy(request: NextRequest) {
  if (!SecurityHeaders.isStrictPath(request.nextUrl.pathname)) return NextResponse.next();
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = headers.strictCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Keep in step with SecurityHeaders.STRICT_PATHS (a test checks it).
      source: '/(login|signup|forgot-password|change-email|pro/pay|settings)(.*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
