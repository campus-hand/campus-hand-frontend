import { createHash } from 'node:crypto';
import { themeBootScript } from '../features/theme/theme-script';

export interface Header {
  key: string;
  value: string;
}

export interface SecurityHeadersOptions {
  /** The API origin the browser calls, e.g. https://api-staging.campushand.com. */
  apiUrl?: string;
  /** `next dev`: React needs eval for its error overlay, and there is no HTTPS. */
  dev?: boolean;
}

/** Signed page images and upload links go straight to Cloudflare R2. */
const R2 = 'https://*.r2.cloudflarestorage.com';
/** Cloudflare Turnstile, the "are you human" check on sign-up and guest uploads. */
const TURNSTILE = 'https://challenges.cloudflare.com';

/**
 * The website's security headers (SEC-12, SEC-16, SEC-21).
 *
 * Every page gets HSTS, nosniff, a strict referrer policy, no framing and a
 * Content Security Policy that limits where scripts, frames, images and
 * connections come from. Public pages are prerendered, so their CSP still
 * allows inline scripts. Sign-in, sign-up, payment and Settings render per
 * request, so the proxy gives them a strict CSP with a fresh nonce: only
 * Next's own scripts and the theme boot script (by hash) may run there.
 */
export class SecurityHeaders {
  /** Paths that get the strict nonce CSP (owner decision, Dec 2026). */
  static readonly STRICT_PATHS = [
    '/login',
    '/signup',
    '/forgot-password',
    '/change-email',
    '/pro/pay',
    '/settings',
  ] as const;

  private readonly apiOrigin: string | null;
  private readonly dev: boolean;

  constructor(options: SecurityHeadersOptions = {}) {
    this.apiOrigin = SecurityHeaders.originOf(options.apiUrl);
    this.dev = options.dev ?? false;
  }

  /** A next.config `source` for every path except the strict ones. */
  static relaxedSource(): string {
    const strict = SecurityHeaders.STRICT_PATHS.map((p) => p.slice(1)).join('|');
    return `/((?!(?:${strict})(?:/|$)).*)`;
  }

  static isStrictPath(pathname: string): boolean {
    return SecurityHeaders.STRICT_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  }

  /** sha-256 of the inline theme script, so the strict CSP can allow it without a nonce. */
  static themeScriptHash(): string {
    return `'sha256-${createHash('sha256').update(themeBootScript).digest('base64')}'`;
  }

  /** Headers for every response except the CSP (see relaxedCsp and strictCsp). */
  common(): Header[] {
    const headers: Header[] = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
      },
    ];
    if (!this.dev) {
      headers.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains',
      });
    }
    return headers;
  }

  /** Prerendered pages: inline scripts allowed, every other source limited. */
  relaxedCsp(): string {
    return this.csp([`script-src 'self' 'unsafe-inline' ${TURNSTILE}${this.evalInDev()}`]);
  }

  /** Per-request pages: only scripts carrying this nonce, and what they load, may run. */
  strictCsp(nonce: string): string {
    return this.csp([
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${SecurityHeaders.themeScriptHash()} ${TURNSTILE}${this.evalInDev()}`,
    ]);
  }

  private csp(script: string[]): string {
    const api = this.apiOrigin ? ` ${this.apiOrigin}` : '';
    return [
      "default-src 'self'",
      ...script,
      // React and Tailwind set inline style attributes; styles can't run code.
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: ${R2}`,
      "font-src 'self'",
      `connect-src 'self'${api} ${R2} ${TURNSTILE}`,
      `frame-src ${TURNSTILE}`,
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      `form-action 'self'${api}`,
      "frame-ancestors 'none'",
      ...(this.dev ? [] : ['upgrade-insecure-requests']),
    ].join('; ');
  }

  private evalInDev(): string {
    return this.dev ? " 'unsafe-eval'" : '';
  }

  private static originOf(url: string | undefined): string | null {
    if (!url) return null;
    try {
      return new URL(url).origin;
    } catch {
      return null;
    }
  }
}
