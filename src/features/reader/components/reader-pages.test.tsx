import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/components/auth-hooks';
import { Account, type AccountSource } from '@/features/auth/models/account';
import { AuthFlowStore } from '@/features/auth/models/auth-flow-store';
import type { PreferenceStorage } from '@/features/theme/theme-store';
import type { ReaderPagesResult, ReaderPagesSource } from '../models/reader-pages';
import type { ReaderResource } from '../models/resource';
import { ReaderScreen } from './reader-screen';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/read/r1',
  useSearchParams: () => new URLSearchParams(),
}));

class MemoryStorage implements PreferenceStorage {
  readonly data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
  removeItem = (key: string) => void this.data.delete(key);
}

const paper: ReaderResource = {
  id: 'r1',
  title: 'Past paper, Paper 1',
  kind: 'paper',
  courseUnitCode: 'CSC 2100',
  courseUnitTitle: 'Data Structures and Algorithms',
  when: 'December 2024',
  sizeLabel: null,
  stamp: 'DEC 2024',
  startPage: 0,
  pageCount: 2,
  suggestions: ['Explain this question'],
};

const image = (n: number) => ({
  kind: 'image' as const,
  number: n,
  url: `https://r2.test/${n}.webp`,
  width: 1000,
  height: 1415,
});

/** Answers in order; repeats the last one. */
function pagesSource(...answers: ReaderPagesResult[]): ReaderPagesSource & { calls: number } {
  const source = {
    calls: 0,
    async load() {
      const answer = answers[Math.min(source.calls, answers.length - 1)];
      source.calls += 1;
      return answer;
    },
  };
  return source;
}

function renderReader(source: ReaderPagesSource, account: Account | null = null) {
  const accountSource: AccountSource = { current: () => Promise.resolve(account) };
  const store = new AuthFlowStore(new MemoryStorage());
  render(
    <AuthProvider accountSource={accountSource} flowStore={store}>
      <ReaderScreen
        resource={paper}
        mode="api"
        pagesSource={source}
        backHref="/course-units/cu-1"
        backLabel="CSC 2100"
        units={[]}
        allowance={{ left: 2, perRefill: 3 }}
        isPro={false}
      />
    </AuthProvider>,
  );
  return { user: userEvent.setup(), store };
}

beforeEach(() => router.push.mockReset());
afterEach(() => window.history.replaceState(null, '', '/'));

describe('ReaderScreen with page images', () => {
  it('shows each page as an image, with no download button', async () => {
    const { user } = renderReader(
      pagesSource({ status: 'ready', pages: [image(1), image(2)], expiresAt: null }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('Opening the pages');
    const first = await screen.findByRole('img', { name: 'Page 1 of 2' });
    expect(first).toHaveAttribute('src', 'https://r2.test/1.webp');
    expect(screen.queryByRole('button', { name: /Download/ })).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Next page' })[0]);
    expect(screen.getByRole('img', { name: 'Page 2 of 2' })).toBeInTheDocument();
    expect(screen.getByText('CSC 2100, Dec 2024, p. 2 of 2')).toBeInTheDocument();
  });

  it('fetches fresh links when a page image fails to load (its link expired)', async () => {
    const source = pagesSource({ status: 'ready', pages: [image(1)], expiresAt: null });
    renderReader(source);
    const img = await screen.findByRole('img', { name: 'Page 1 of 1' });
    img.dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(source.calls).toBe(2));
    // A second failure within the minute does not refetch again (no loop in an outage).
    (await screen.findByRole('img', { name: 'Page 1 of 1' })).dispatchEvent(new Event('error'));
    await new Promise((r) => setTimeout(r, 20));
    expect(source.calls).toBe(2);
  });

  it('says the pages are being made, and shows them once ready', async () => {
    const source = pagesSource(
      { status: 'processing' },
      { status: 'ready', pages: [image(1)], expiresAt: null },
    );
    const { user } = renderReader(source);
    expect(await screen.findByRole('heading', { name: 'Getting the pages ready' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('img', { name: 'Page 1 of 1' })).toBeInTheDocument();
  });

  it('gates an unconfirmed account with the owner’s copy and starts the email code', async () => {
    const unconfirmed = new Account('id-1', 'Nakato', 'nakato@gmail.com', false);
    const { user, store } = renderReader(
      pagesSource({ status: 'problem', problem: 'confirm' }),
      unconfirmed,
    );
    expect(
      await screen.findByRole('heading', { name: 'Verify as a student to open past papers' }),
    ).toBeVisible();
    window.history.replaceState(null, '', '/read/r1');
    await user.click(screen.getByRole('button', { name: 'Confirm your email or phone' }));
    expect(store.getSnapshot()).toMatchObject({ email: 'nakato@gmail.com', reason: 'confirm' });
    expect(router.push).toHaveBeenCalledWith('/signup/verify?returnTo=%2Fread%2Fr1');
  });

  it('sends a signed-out visitor to log in and back', async () => {
    const { user } = renderReader(pagesSource({ status: 'problem', problem: 'signed_out' }));
    window.history.replaceState(null, '', '/read/r1');
    await user.click(await screen.findByRole('button', { name: 'Log in' }));
    expect(router.push).toHaveBeenCalledWith('/login?returnTo=%2Fread%2Fr1');
  });

  it('offers the way back when a file has no pages', async () => {
    renderReader(pagesSource({ status: 'unavailable', reason: 'not_supported_yet' }));
    expect(await screen.findByRole('heading', { name: 'Pages not ready yet' })).toBeVisible();
    expect(screen.getAllByRole('link', { name: 'Back to CSC 2100' })).toHaveLength(2);
  });
});
