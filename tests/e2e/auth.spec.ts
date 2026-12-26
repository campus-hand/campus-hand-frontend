import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

// These run against the preview sign-in (no API yet): code 123456 works, see PreviewAuthClient.

/**
 * A labelled input on the current screen. With Cache Components, Next keeps the
 * previous route mounted but hidden (React <Activity>), so the same label can
 * exist twice in the DOM after moving between auth screens.
 */
function visible(page: Page, label: string, options?: { exact?: boolean }) {
  return page.getByLabel(label, options).filter({ visible: true });
}

const seeded = {
  verify: {
    name: 'Nakato Sarah',
    email: 'nakato.sarah@gmail.com',
    phone: '+256772123456',
    channel: 'email',
  },
  device: {
    identifier: { kind: 'email', value: 'nakato.sarah@gmail.com' },
    maskedEmail: 'n•••••@gmail.com',
    device: {
      name: 'Tecno Spark 20, Chrome',
      lastActiveAt: '2026-11-10T08:00:00Z',
      place: 'Kampala',
    },
  },
  reset: { identifier: { kind: 'email', value: 'nakato.sarah@gmail.com' } },
};

const pages: Array<[string, string, object?]> = [
  ['Create your account', '/signup'],
  ['Check your email', '/signup/verify', seeded.verify],
  ['Welcome back', '/login'],
  ["You're signed in", '/login/other-device', seeded.device],
  ['Forgot your password?', '/forgot-password'],
  ['Set a new password', '/forgot-password/reset', seeded.reset],
];

async function seed(page: Page, flow?: object) {
  if (!flow) return;
  await page.addInitScript(
    (state) =>
      sessionStorage.setItem('ch-auth-flow', JSON.stringify({ ...state, codeSentAt: Date.now() })),
    flow,
  );
}

for (const [heading, path, flow] of pages) {
  test(`${path} has no serious accessibility issues by day or at night, and no sideways scroll`, async ({
    page,
  }) => {
    await seed(page, flow);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
      await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        colorScheme === 'dark' ? 'night' : 'day',
      );
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual(
        [],
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    }
  });
}

test('sign up, confirm the code and land back on the page that asked', async ({ page }) => {
  await page.goto('/signup?returnTo=%2Fpast-papers');
  await visible(page, 'Full name').fill('Nakato Sarah');
  await visible(page, 'Email').fill('nakato.sarah@gmail.com');
  await visible(page, 'Password', { exact: true }).fill('mango tea at 4pm');
  await expect(page.getByText('Strong. Nice one.')).toBeVisible();
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/signup\/verify\?returnTo=%2Fpast-papers$/);
  await expect(page.getByText('nakato.sarah@gmail.com')).toBeVisible();
  // A refresh keeps the step working (state is in sessionStorage, not the URL).
  await page.reload();
  await expect(page.getByText('nakato.sarah@gmail.com')).toBeVisible();

  await visible(page, 'Code').fill('111111');
  await page.getByRole('button', { name: 'Confirm and continue' }).click();
  await expect(page.getByText(/That code is incorrect or has expired/)).toBeVisible();
  await visible(page, 'Code').fill('123456');
  await page.getByRole('button', { name: 'Confirm and continue' }).click();

  // A first confirmation goes on to pick a place, then "Verify now" or "Later".
  await expect(page).toHaveURL(/\/place\?from=signup&returnTo=%2Fpast-papers$/);
  await expect(page.getByRole('heading', { name: 'Where do you study?' })).toBeVisible();
  await expectNoSeriousIssues(page, '#app-main');
  await pickPlace(page);
  await expect(page).toHaveURL(/\/past-papers$/);
});

/** Picks the first university and programme, year 1, then "Later". */
async function pickPlace(page: Page) {
  await page.getByRole('radiogroup', { name: 'University' }).getByRole('radio').first().click();
  await page.getByRole('radiogroup', { name: 'Programme' }).getByRole('radio').first().click();
  await page.getByRole('radio', { name: 'Year 1' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Verify you are a student' })).toBeVisible();
  await page.getByRole('link', { name: 'Later' }).click();
}

test('log in while another device is signed in, then cancel back to log in', async ({ page }) => {
  await page.goto('/login');
  await visible(page, 'Email or phone').fill('busy@gmail.com');
  await visible(page, 'Password', { exact: true }).fill('mango tea at 4pm');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/login\/other-device$/);
  await expect(page.getByText('Tecno Spark 20, Chrome')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel, stay signed out here' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('forgot password: send a code, set a new password', async ({ page }) => {
  await page.goto('/login');
  await visible(page, 'Email or phone').fill('0772 123 456');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(visible(page, 'Email or phone')).toHaveValue('+256 772 123 456');
  await page.getByRole('button', { name: 'Send reset code' }).click();
  await expect(page).toHaveURL(/\/forgot-password\/reset$/);
  await expect(page.getByText('+256 7•• ••• 456')).toBeVisible();
  await visible(page, 'Code').fill('123456');
  await visible(page, 'New password').fill('mango tea at 4pm');
  await page.getByRole('button', { name: 'Save and log in' }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test('the Day/Night button switches the theme and is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Switch to Night mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch to Day mode' })).toBeVisible();
});

test('desktop shows the brand panel beside the form', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  await expect(page.getByRole('complementary', { name: 'About Campus Hand' })).toBeVisible();
  await expect(page.getByText('Pass every')).toBeVisible();
});

/** Pretends someone is signed in by SMS with an unconfirmed email (preview only), once per test. */
async function signedInUnconfirmed(page: Page, email = 'nakato.sarah@gmal.com') {
  await page.addInitScript((address) => {
    if (!sessionStorage.getItem('ch-preview-session')) {
      sessionStorage.setItem(
        'ch-preview-session',
        JSON.stringify({ email: address, emailVerified: false, phone: '+256772123456' }),
      );
    }
  }, email);
}

async function expectNoSeriousIssues(page: Page, selector: string) {
  for (const colorScheme of ['light', 'dark'] as const) {
    // Reload so axe sees settled colours, not buttons mid-transition between themes.
    await page.emulateMedia({ colorScheme });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      colorScheme === 'dark' ? 'night' : 'day',
    );
    await expect(page.locator(selector).first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include(selector).analyze();
    expect(violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
}

test('confirmed by SMS: lands on Home, which asks to confirm the email, then stops asking', async ({
  page,
}) => {
  // No ?returnTo=: after signing in, people land on Home in the app.
  await page.goto('/signup');
  await visible(page, 'Full name').fill('Nakato Sarah');
  await visible(page, 'Email').fill('nakato.sarah@gmail.com');
  await visible(page, 'Password', { exact: true }).fill('mango tea at 4pm');
  await visible(page, 'Phone').fill('772 123 456');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('button', { name: 'Send by SMS instead' }).click();
  await expect(page.getByRole('heading', { name: 'Check your phone' })).toBeVisible();
  await visible(page, 'Code').fill('123456');
  await page.getByRole('button', { name: 'Confirm and continue' }).click();
  await expect(page).toHaveURL(/\/place\?from=signup$/);
  await pickPlace(page);
  await expect(page).toHaveURL(/\/home$/);

  // Signed in by SMS only: the email is not confirmed yet.
  const nudge = page.getByRole('region', { name: 'Confirm your email' });
  await expect(nudge).toContainText(
    'So you can log in with nakato.sarah@gmail.com and reset your password if you forget it.',
  );
  await expectNoSeriousIssues(page, '#app-main > section');

  await nudge.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page).toHaveURL(/\/signup\/verify$/);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await visible(page, 'Code').fill('123456');
  await page.getByRole('button', { name: 'Confirm and continue' }).click();
  await expect(page).toHaveURL(/\/home$/);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Confirm your email' })).toHaveCount(0);
});

test('"Wrong email? Change it" fixes a typo, then confirms the right address', async ({ page }) => {
  await signedInUnconfirmed(page);
  await page.goto('/course-units');
  const nudge = page.getByRole('region', { name: 'Confirm your email' });
  await expect(nudge).toContainText('nakato.sarah@gmal.com');
  await nudge.getByRole('link', { name: 'Change it' }).click();

  await expect(page).toHaveURL(/\/change-email\?returnTo=%2Fcourse-units$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Change your email');
  await expectNoSeriousIssues(page, 'main');

  await visible(page, 'New email').fill('nakato.sarah@gmal.com');
  await page.getByRole('button', { name: 'Save and send code' }).click();
  await expect(page.getByText(/That's the email you have now/)).toBeVisible();
  await visible(page, 'New email').fill('nakato.sarah@gmail.com');
  await page.getByRole('button', { name: 'Save and send code' }).click();

  await expect(page).toHaveURL(/\/signup\/verify\?returnTo=%2Fcourse-units$/);
  await expect(page.getByText('nakato.sarah@gmail.com')).toBeVisible();
  await visible(page, 'Code').fill('123456');
  await page.getByRole('button', { name: 'Confirm and continue' }).click();
  await expect(page).toHaveURL(/\/course-units$/);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(nudge).toHaveCount(0);
});

test('the reader shows a slim banner below its top bar, not over the note', async ({ page }) => {
  await signedInUnconfirmed(page);
  await page.goto('/read/pp1');
  const banner = page.getByRole('region', { name: 'Confirm your email' });
  await expect(banner).toContainText('nakato.sarah@gmal.com');
  const header = await page.locator('header').first().boundingBox();
  const box = await banner.boundingBox();
  expect(box && header && box.y >= header.y + header.height - 1).toBe(true);
  expect(box && box.height <= 140).toBe(true);
  await expectNoSeriousIssues(page, 'section[aria-labelledby="confirm-email-title"]');

  await banner.getByRole('button', { name: 'Not now' }).click();
  await expect(banner).toHaveCount(0);
});

test('"Not now" hides the confirm-email nudge for the visit', async ({ page }) => {
  await signedInUnconfirmed(page, 'a@gmail.com');
  await page.goto('/course-units');
  const nudge = page.getByRole('region', { name: 'Confirm your email' });
  await nudge.getByRole('button', { name: 'Not now' }).click();
  await expect(nudge).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(nudge).toHaveCount(0);
});
