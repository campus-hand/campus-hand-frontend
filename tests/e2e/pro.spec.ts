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
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  }
}

test('Pro on a phone: pick a plan, choose Mobile Money, approve', async ({ page }) => {
  await page.goto('/pro');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Keep studying with no daily limit' }),
  ).toBeVisible();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 412);
  await expectNoSeriousAxeIssues(page);

  await page.getByText('1 week', { exact: true }).click();
  await page.getByRole('link', { name: 'Choose how to pay' }).click();
  await expect(page).toHaveURL(/\/pro\/pay\?plan=week$/);
  await expect(page.getByRole('heading', { name: 'How do you want to pay?' })).toBeVisible();
  await expectNoSeriousAxeIssues(page);

  await page.getByRole('link', { name: /Mobile Money/ }).click();
  await expect(page).toHaveURL(/\/pro\/pay\/mobile-money\?plan=week$/);
  await page.getByLabel('MTN number').fill('0772 123 456');
  await page.getByRole('button', { name: 'Send payment request' }).click();
  await expect(page.getByRole('heading', { name: 'Check your phone' })).toBeVisible();
  await expect(page.getByText(/Waiting for approval/)).toBeVisible();
  // The preview approves by itself after a few seconds.
  await expect(page.getByRole('heading', { name: 'Pro is on' })).toBeVisible({ timeout: 15_000 });
});

test('bank transfer shows a reference to copy', async ({ page }) => {
  await page.goto('/pro/pay/bank?plan=month');
  await expect(page.getByRole('heading', { name: 'Send exactly UGX 1,500' })).toBeVisible();
  await expect(page.getByText(/^CH-[2-9A-Z]{5}$/)).toBeVisible();
  await expectNoSeriousAxeIssues(page);
  await page.getByRole('button', { name: "I've sent the money" }).click();
  await expect(page.getByRole('heading', { name: "We're watching for it" })).toBeVisible();
});

test('card hands over to the payment partner, which is not connected yet', async ({ page }) => {
  await page.goto('/pro/pay/card?plan=month');
  await expect(page.getByRole('switch', { name: 'Renew automatically' })).toBeChecked();
  await expectNoSeriousAxeIssues(page);
  await page.getByRole('button', { name: 'Pay UGX 1,500' }).click();
  await expect(page.getByRole('status')).toContainText('Nothing was charged');
});

test('desktop shows the Pay with panel beside the plans', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/pro?plan=semester');
  const panel = page.getByRole('complementary', { name: 'Pay with' });
  await expect(panel.getByText('Pro, whole semester')).toBeVisible();
  await panel.getByText('Chipper Cash', { exact: true }).click();
  await expect(panel.getByRole('heading', { name: 'Approve it in Chipper' })).toBeVisible();
  await expectNoSeriousAxeIssues(page);
});

test('an unknown way to pay says so', async ({ page }) => {
  await page.goto('/pro/pay/crypto');
  await expect(page.getByRole('heading', { level: 1, name: "We can't find that" })).toBeVisible();
});
