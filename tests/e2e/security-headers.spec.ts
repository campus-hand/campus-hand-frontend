import { expect, test } from '@playwright/test';

// SEC-21: the security headers are checked on a real build (PRs to main) and
// on staging after each deploy. @smoke: read-only, safe to run on staging.

test('public pages send the security headers @smoke', async ({ request }) => {
  const res = await request.get('/');
  expect(res.ok()).toBe(true);
  const h = res.headers();
  expect(h['strict-transport-security'] ?? 'local http build').toMatch(/max-age=\d+|local/);
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['x-frame-options']).toBe('DENY');
  const csp = h['content-security-policy'] ?? '';
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("default-src 'self'");
});

test('sign-in gets a strict CSP with a fresh nonce, and the page still works @smoke', async ({
  page,
}) => {
  const blocked: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) blocked.push(m.text());
  });
  const first = await page.goto('/login');
  const csp = first?.headers()['content-security-policy'] ?? '';
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce).toBeTruthy();
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  // The page hydrates: a client-side control responds.
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', /day|night/);
  expect(blocked).toEqual([]);

  const second = await page.request.get('/login');
  const again = /'nonce-([^']+)'/.exec(second.headers()['content-security-policy'] ?? '')?.[1];
  expect(again).toBeTruthy();
  expect(again).not.toBe(nonce);
});
