import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

async function expectNoSeriousAxeIssues(page: Page, ready: () => Promise<void>) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.reload(); // the boot script reads the colour scheme on load
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      colorScheme === 'dark' ? 'night' : 'day',
    );
    await ready();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  }
}

test('the desktop sidebar links to Invite friends', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/home');
  await page.getByRole('link', { name: 'Invite friends' }).click();
  await expect(page).toHaveURL(/\/invite$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Bring your coursemates' }),
  ).toBeVisible();
});

test('Invite friends shows progress, the link and coursemates', async ({ page }) => {
  await page.goto('/invite');
  const progress = page.getByRole('region', { name: 'Toward your next free week' });
  await expect(progress.getByText('Class builder: 3 of 20')).toBeVisible();
  const share = page.getByRole('region', { name: 'Share your link' });
  await expect(share.getByText(/\/i\/K7MZ4QPA$/)).toBeVisible();
  await expect(share.getByRole('link', { name: /Share on WhatsApp/ })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/\?text=/,
  );
  await expect(
    page.getByRole('region', { name: 'Your coursemates' }).getByText('Joan'),
  ).toBeVisible();
  await expectNoSeriousAxeIssues(page, () =>
    expect(page.getByRole('region', { name: 'Share your link' })).toBeVisible(),
  );
});

test('a new account uses an invite code', async ({ page }) => {
  await page.goto('/invite?code=abcd1234');
  const panel = page.getByRole('region', { name: 'Sarah invited you' });
  await panel.getByRole('button', { name: 'Use the invite' }).click();
  await expect(panel.getByRole('status')).toContainText('free Pro days are added');
  await expect(page.getByText('invited you to Campus Hand.')).toBeVisible();
});

test('an invite link opens the friend’s welcome page', async ({ page }) => {
  await page.goto('/i/abcd1234');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Sarah invited you to Campus Hand' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Join free with Sarah’s invite' })).toHaveAttribute(
    'href',
    `/signup?returnTo=${encodeURIComponent('/invite?code=ABCD1234')}`,
  );
  await expectNoSeriousAxeIssues(page, () =>
    expect(page.getByRole('heading', { level: 1 })).toBeVisible(),
  );
});
