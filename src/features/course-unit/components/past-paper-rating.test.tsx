import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/components/auth-hooks';
import type { AccountSource } from '@/features/auth/models/account';
import { AuthFlowStore } from '@/features/auth/models/auth-flow-store';
import type { PreferenceStorage } from '@/features/theme/theme-store';
import { ApiRatingsSource } from '../models/api-ratings-source';
import { PreviewRatingsSource } from '../models/preview-ratings-source';
import type { RatingResult, RatingsSource } from '../models/ratings';
import { createRatingsSource, PastPaperRating } from './past-paper-rating';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

class MemoryStorage implements PreferenceStorage {
  readonly data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
  removeItem = (key: string) => void this.data.delete(key);
}

function renderRating(source: RatingsSource, average: number | null = 4.6, count = 12) {
  const accountSource: AccountSource = { current: () => Promise.resolve(null) };
  render(
    <AuthProvider accountSource={accountSource} flowStore={new AuthFlowStore(new MemoryStorage())}>
      <PastPaperRating
        paperId="p1"
        paperLabel="Dec 2024 Paper 1"
        average={average}
        count={count}
        mode="api"
        source={source}
      />
    </AuthProvider>,
  );
  return userEvent.setup();
}

describe('PastPaperRating', () => {
  it('shows the average, saves stars from the sheet and updates the average', async () => {
    const user = renderRating(
      new PreviewRatingsSource(new Map([['p1', { average: 4, count: 1 }]])),
      4,
      1,
    );
    expect(screen.getByLabelText('Rated 4.0 out of 5 by 1 student')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rate Dec 2024 Paper 1' }));
    const sheet = await screen.findByRole('dialog', { name: 'Rate this paper' });
    const save = within(sheet).getByRole('button', { name: 'Save rating' });
    expect(save).toBeDisabled();
    await user.click(within(sheet).getByRole('radio', { name: '2 stars' }));
    expect(within(sheet).getByRole('radio', { name: '2 stars' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.click(save);
    expect(await screen.findByLabelText('Rated 3.0 out of 5 by 2 students')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rate Dec 2024 Paper 1' })).toHaveTextContent(
      'Rated',
    );
    expect(screen.getByText('You rated Dec 2024 Paper 1 2 stars.')).toBeInTheDocument();
  });

  it('says "New" before anyone rates, and explains a refusal with the confirm button', async () => {
    const refuse: RatingResult = { ok: false, problem: 'confirm' };
    const source: RatingsSource = {
      summary: async () => refuse,
      rate: async () => refuse,
    };
    const user = renderRating(source, null, 0);
    expect(screen.getByLabelText('Not rated yet')).toHaveTextContent('New');
    await user.click(screen.getByRole('button', { name: 'Rate Dec 2024 Paper 1' }));
    const sheet = await screen.findByRole('dialog', { name: 'Rate this paper' });
    await user.click(within(sheet).getByRole('radio', { name: '5 stars' }));
    await user.click(within(sheet).getByRole('button', { name: 'Save rating' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      'Verify as a student to rate past papers.',
    );
    expect(
      within(sheet).getByRole('button', { name: 'Confirm your email or phone' }),
    ).toBeInTheDocument();
  });

  it('asks a signed-out visitor to log in', async () => {
    const refuse: RatingResult = { ok: false, problem: 'signed_out' };
    const user = renderRating({ summary: async () => refuse, rate: async () => refuse });
    await user.click(screen.getByRole('button', { name: 'Rate Dec 2024 Paper 1' }));
    const sheet = await screen.findByRole('dialog', { name: 'Rate this paper' });
    await user.click(within(sheet).getByRole('radio', { name: '3 stars' }));
    await user.click(within(sheet).getByRole('button', { name: 'Save rating' }));
    expect(await within(sheet).findByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });

  it('picks the ratings source by mode', () => {
    const start = { id: 'p1', average: null, count: 0 };
    expect(createRatingsSource('api', start, 'http://api.test')).toBeInstanceOf(ApiRatingsSource);
    expect(createRatingsSource('preview', start)).toBeInstanceOf(PreviewRatingsSource);
  });
});
