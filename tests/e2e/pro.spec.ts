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

test('Pro on a phone: pick a plan, Mobile Money on Pesapal, confirmed', async ({ page }) => {
  await page.goto('/pro');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Keep studying without the wait' }),
  ).toBeVisible();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 412);
  await expectNoSeriousAxeIssues(page);

  await page.getByText('1 week', { exact: true }).click();
  await page.getByRole('link', { name: 'Choose how to pay' }).click();
  await expect(page).toHaveURL(/\/pro\/pay\?plan=week$/);
  await expect(page.getByRole('heading', { name: 'How do you want to pay?' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Chipper/ })).toHaveCount(0);
  await expectNoSeriousAxeIssues(page);

  await page.getByRole('link', { name: /Mobile Money/ }).click();
  await expect(page).toHaveURL(/\/pro\/pay\/mobile-money\?plan=week$/);
  await expectNoSeriousAxeIssues(page);
  await page.getByLabel('Mobile Money number').fill('0772 123 456');
  await page.getByRole('button', { name: 'Continue to Pesapal' }).click();
  // The preview skips the partner's page and comes straight back, like Pesapal's return link.
  await expect(page).toHaveURL(/\/pro\/confirming\?OrderMerchantReference=preview-week-\d+$/);
  await expect(page.getByRole('heading', { name: 'Confirming your payment' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pro is on' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Pro, 1 week is paid\. Pro runs until/)).toBeVisible();
  await expectNoSeriousAxeIssues(page);
});

test('bank goes to the partner page too', async ({ page }) => {
  await page.goto('/pro/pay/bank?plan=month');
  await expect(page.getByRole('heading', { name: 'Pay from your bank' })).toBeVisible();
  await expectNoSeriousAxeIssues(page);
  await page.getByRole('button', { name: 'Continue to Pesapal' }).click();
  await expect(page).toHaveURL(/\/pro\/confirming\?OrderMerchantReference=preview-month-\d+$/);
});

test('card renews week and month, and charges the semester once', async ({ page }) => {
  await page.goto('/pro/pay/card?plan=month');
  await expect(page.getByRole('switch', { name: 'Renew automatically' })).toBeChecked();
  await expectNoSeriousAxeIssues(page);
  await page.goto('/pro/pay/card?plan=semester');
  await expect(page.getByRole('switch')).toHaveCount(0);
  await expect(page.getByText(/Paid once\./)).toBeVisible();
  await page.getByRole('button', { name: 'Pay UGX 5,000' }).click();
  await expect(page).toHaveURL(/\/pro\/confirming\?OrderMerchantReference=preview-semester-\d+$/);
});

test('desktop shows the Pay with panel beside the plans', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/pro?plan=semester');
  const panel = page.getByRole('complementary', { name: 'Pay with' });
  await expect(panel.getByText('Pro, whole semester')).toBeVisible();
  await expect(panel.getByText('Chipper Cash', { exact: true })).toHaveCount(0);
  await panel.getByText('Visa or Mastercard', { exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Pay UGX 5,000' })).toBeVisible();
  await expectNoSeriousAxeIssues(page);
});

test('a hidden or unknown way to pay says so', async ({ page }) => {
  for (const method of ['chipper', 'crypto']) {
    await page.goto(`/pro/pay/${method}`);
    await expect(page.getByRole('heading', { level: 1, name: "We can't find that" })).toBeVisible();
  }
});

test('the confirming page without a payment says it cannot find it', async ({ page }) => {
  await page.goto('/pro/confirming');
  await expect(page.getByRole('heading', { name: 'We can’t find this payment' })).toBeVisible();
  await expectNoSeriousAxeIssues(page);
});

test('a card that renews is turned off in Settings, under Pro', async ({ page }) => {
  await page.goto('/pro/pay/card?plan=month');
  await page.getByRole('button', { name: 'Pay UGX 1,500' }).click();
  await expect(page.getByRole('heading', { name: 'Pro is on' })).toBeVisible({ timeout: 15_000 });

  // Once a card renews, the card screen drops its Settings link and says so instead.
  await page.goto('/pro/pay/card?plan=month');
  await expect(page.getByText(/Your card already renews Pro, 1 month/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Settings, under Pro' })).toHaveCount(0);
  await page.goto('/settings#pro');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.getByText(/Your card renews Pro, 1 month by itself/)).toBeVisible();
  await expectNoSeriousAxeIssues(page);

  await page.getByRole('button', { name: 'Turn off automatic renewal' }).click();
  await expect(page.getByRole('heading', { name: 'Turn off automatic renewal?' })).toBeVisible();
  await page.getByRole('button', { name: 'Turn it off' }).click();
  await expect(page.getByRole('heading', { name: 'Automatic renewal is off' })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/No card renews your Pro/)).toBeVisible();
});

test('Settings opens from the profile chip on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/home');
  await page.getByRole('link', { name: /Settings/ }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText(/You’re on Free/)).toBeVisible();
});
