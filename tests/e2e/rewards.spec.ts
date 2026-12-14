import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

async function expectNoSeriousAxeIssues(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.reload(); // the boot script reads the colour scheme on load
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      colorScheme === 'dark' ? 'night' : 'day',
    );
    await expect(page.getByText('points ready', { exact: true })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  }
}

test('Your uploads leads to the Rewards screen', async ({ page }) => {
  await page.goto('/upload');
  await page.getByRole('link', { name: 'See your points and badges' }).click();
  await expect(page).toHaveURL(/\/rewards$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Rewards' })).toBeVisible();
  await expect(page.getByText('points ready', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Points history' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Badges' }).getByText('Helper')).toBeVisible();
  await expectNoSeriousAxeIssues(page);
});

test('the desktop sidebar links to Rewards', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/home');
  await page.getByRole('link', { name: 'Your rewards' }).click();
  await expect(page).toHaveURL(/\/rewards$/);
  await expect(page.getByRole('progressbar', { name: /points this week/ })).toBeVisible();
});

test('spends points on a day of Pro', async ({ page }) => {
  await page.goto('/rewards');
  const spend = page.getByRole('region', { name: 'Spend on Pro' });
  await spend.getByRole('button', { name: /on 1 day of Pro$/ }).click();
  await spend.getByRole('button', { name: 'Yes, spend them' }).click();
  await expect(spend.getByRole('status')).toContainText('1 day of Pro added');
  await expect(
    page.getByRole('region', { name: 'Points history' }).getByText('Spent on 1 day of Pro'),
  ).toBeVisible();
});
