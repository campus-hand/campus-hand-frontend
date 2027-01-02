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

test('tutors are listed for a course unit and can be filtered', async ({ page }) => {
  await page.goto('/tutors?unit=csc-2100');
  await expect(page.getByRole('heading', { level: 1, name: 'Tutors' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('3 tutors for Data Structures and Algorithms');
  await expect(page.getByText(/UGX/)).toHaveCount(0);
  await expectNoSeriousAxeIssues(page);

  await page.getByRole('button', { name: 'Graduates' }).click();
  await expect(page.getByRole('status')).toHaveText('1 tutor for Data Structures and Algorithms');
  await expect(page.getByRole('heading', { level: 2, name: 'Kato Joseph' })).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'App' }).last();
  await expect(tabs.getByRole('link', { name: 'Tutors' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 412);
});

test('help is requested from the tutor’s profile on a phone', async ({ page }) => {
  await page.goto('/tutors?unit=csc-2100');
  await page.getByRole('link', { name: 'Request help from Brian Okello' }).click();
  await expect(page).toHaveURL(/\/tutors\/brian-okello$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Brian Okello' })).toBeVisible();
  await expect(page.getByText('Mon: 4:00 pm to 7:00 pm')).toBeVisible();
  await expectNoSeriousAxeIssues(page);

  await page.getByRole('textbox', { name: 'What do you need help with?' }).fill('Binary trees');
  await page.getByRole('textbox', { name: 'Time 1' }).fill('Saturday morning');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible();
});

test('desktop shows the request form beside the list', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/tutors?unit=csc-2100');
  // Tutors load in the browser: wait for the list before looking at the form beside it.
  await expect(page.getByRole('status')).toHaveText('3 tutors for Data Structures and Algorithms', {
    timeout: 15_000,
  });
  await expect(page.getByRole('complementary', { name: 'Request Brian' })).toBeVisible();
  await page.getByRole('button', { name: 'Request help from Kato Joseph' }).click();
  await expect(page.getByRole('complementary', { name: 'Request Kato' })).toBeVisible();
  await expectNoSeriousAxeIssues(page);
});

test('my tutoring shows the WhatsApp of a tutor who accepted', async ({ page }) => {
  await page.goto('/tutors/mine');
  await expect(page.getByRole('heading', { level: 1, name: 'My tutoring' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'WhatsApp Brian Okello' })).toBeVisible();
  await expectNoSeriousAxeIssues(page);
});

test('the application form asks for the right documents', async ({ page }) => {
  await page.goto('/tutors/apply');
  await expect(page.getByRole('heading', { level: 1, name: 'Apply to tutor' })).toBeVisible();
  await expect(page.getByLabel('Results slip', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: /I finished my studies/ }).check();
  await expect(page.getByLabel('National ID', { exact: true })).toBeVisible();
  await expectNoSeriousAxeIssues(page);
});

test('an unknown tutor says so', async ({ page }) => {
  await page.goto('/tutors/nobody-here');
  await expect(
    page.getByRole('heading', { level: 1, name: 'We can’t find that tutor' }),
  ).toBeVisible();
});
