import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { themeBootScript } from '@/features/theme/theme-script';
import { config } from '../proxy';
import { SecurityHeaders } from './security-headers';

const directives = (csp: string) =>
  Object.fromEntries(
    csp.split('; ').map((d) => {
      const [name, ...values] = d.split(' ');
      return [name, values];
    }),
  );

describe('SecurityHeaders', () => {
  const prod = new SecurityHeaders({ apiUrl: 'https://api-staging.campushand.com/' });

  it('sends HSTS, nosniff, a strict referrer policy and no framing on every page', () => {
    const headers = Object.fromEntries(prod.common().map((h) => [h.key, h.value]));
    expect(headers['Strict-Transport-Security']).toBe('max-age=63072000; includeSubDomains');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Permissions-Policy']).toContain('camera=()');
    expect(headers['Content-Security-Policy']).toBeUndefined();
  });

  it('limits every source on public pages but still allows their inline scripts', () => {
    const csp = directives(prod.relaxedCsp());
    expect(csp['default-src']).toEqual(["'self'"]);
    expect(csp['script-src']).toEqual([
      "'self'",
      "'unsafe-inline'",
      'https://challenges.cloudflare.com',
    ]);
    expect(csp['connect-src']).toContain('https://api-staging.campushand.com');
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    expect(csp).toHaveProperty('upgrade-insecure-requests');
  });

  it('allows only nonce scripts and the theme script on strict pages', () => {
    const csp = directives(prod.strictCsp('abc123'));
    const hash = createHash('sha256').update(themeBootScript).digest('base64');
    expect(csp['script-src']).toEqual([
      "'self'",
      "'nonce-abc123'",
      "'strict-dynamic'",
      `'sha256-${hash}'`,
      'https://challenges.cloudflare.com',
    ]);
    expect(csp['script-src']).not.toContain("'unsafe-inline'");
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
  });

  it('lets React use eval and plain http in next dev only', () => {
    const dev = new SecurityHeaders({ apiUrl: 'http://localhost:4000', dev: true });
    expect(directives(dev.strictCsp('n'))['script-src']).toContain("'unsafe-eval'");
    expect(directives(dev.relaxedCsp())).not.toHaveProperty('upgrade-insecure-requests');
    expect(dev.common().map((h) => h.key)).not.toContain('Strict-Transport-Security');
    expect(directives(prod.strictCsp('n'))['script-src']).not.toContain("'unsafe-eval'");
  });

  it('ignores an API url that is missing or not a url', () => {
    for (const apiUrl of [undefined, 'not a url']) {
      const csp = directives(new SecurityHeaders({ apiUrl }).relaxedCsp());
      expect(csp['connect-src']).toEqual([
        "'self'",
        'https://*.r2.cloudflarestorage.com',
        'https://challenges.cloudflare.com',
      ]);
    }
  });

  it('knows the strict pages', () => {
    for (const path of [
      '/login',
      '/login/other-device',
      '/signup/verify',
      '/pro/pay/card',
      '/settings',
    ]) {
      expect(SecurityHeaders.isStrictPath(path), path).toBe(true);
    }
    for (const path of ['/', '/pro', '/pro/confirming', '/loginx', '/home', '/settingsx']) {
      expect(SecurityHeaders.isStrictPath(path), path).toBe(false);
    }
  });

  it('gives next.config a source that leaves out exactly the strict pages', () => {
    // next.config uses path-to-regexp; the group is a plain RegExp.
    const group = SecurityHeaders.relaxedSource().slice(2, -1);
    const relaxed = (path: string) => new RegExp(`^/${group}$`).test(path);
    for (const path of ['/', '/home', '/pro', '/pro/confirming', '/loginx', '/settingsx']) {
      expect(relaxed(path), path).toBe(true);
    }
    for (const path of [
      '/login',
      '/login/other-device',
      '/pro/pay',
      '/pro/pay/card',
      '/settings',
    ]) {
      expect(relaxed(path), path).toBe(false);
    }
  });

  it('keeps the proxy matcher in step with the strict pages', () => {
    const listed = /^\/\(([^)]+)\)/.exec(config.matcher[0].source)?.[1].split('|');
    expect(listed?.map((p) => `/${p}`).toSorted()).toEqual(
      [...SecurityHeaders.STRICT_PATHS].toSorted(),
    );
  });
});
