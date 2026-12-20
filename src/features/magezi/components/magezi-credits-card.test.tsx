import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MageziAllowance, type MageziSource, type MageziStatusResult } from '../models/magezi';
import { PreviewMageziSource } from '../models/preview-magezi-source';
import { MageziCreditsCard } from './magezi-credits-card';

function api(result: MageziStatusResult): MageziSource {
  return {
    mode: 'api',
    status: vi.fn(async () => result),
    ask: vi.fn(),
    confirmAdult: vi.fn(),
    setTrainingConsent: vi.fn(),
  };
}

const status = (allowance: MageziAllowance): MageziStatusResult => ({
  ok: true,
  status: {
    available: true,
    confirmedAccount: true,
    adultConfirmed: true,
    trainingConsent: true,
    allowance,
  },
});

const fallback = { left: 2, perRefill: 3 };

describe('MageziAllowance.meter', () => {
  it('shows the credits being spent now', () => {
    const pool = { left: 68, total: 70, blockEndsAt: null };
    const free = { left: 1, perRefill: 3, nextRefillAt: null };
    expect(new MageziAllowance(free).meter).toEqual({ short: '1 of 3 left', share: 1 / 3 });
    expect(new MageziAllowance(free, pool).meter.short).toBe('1 of 3 left');
    expect(new MageziAllowance({ ...free, left: 0 }, pool).meter).toEqual({
      short: '68 of 70 Pro left',
      share: 68 / 70,
    });
    expect(MageziAllowance.fromPage({ left: 0, perRefill: 3, unlimited: true }).meter).toEqual({
      short: 'Pro',
      share: 1,
    });
    expect(new MageziAllowance({ left: 0, perRefill: 0, nextRefillAt: null }).meter.share).toBe(0);
  });
});

describe('MageziCreditsCard', () => {
  it('shows the page’s numbers in the preview', () => {
    render(<MageziCreditsCard fallback={fallback} source={new PreviewMageziSource(0)} />);
    expect(screen.getByRole('heading', { name: 'Magezi credits' })).toBeInTheDocument();
    expect(screen.getByText('2 of 3 left')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: '2 of 3 free credits left' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get more with Pro' })).toHaveAttribute('href', '/pro');
  });

  it('shows the API’s free credits and when the next one comes back', async () => {
    const out = new MageziAllowance({
      left: 0,
      perRefill: 3,
      nextRefillAt: new Date('2026-12-18T12:00:00.000Z'),
    });
    render(<MageziCreditsCard fallback={fallback} source={api(status(out))} />);
    expect(screen.getByText('Checking your credits…')).toBeInTheDocument();
    expect(await screen.findByText('0 of 3 left')).toBeInTheDocument();
    expect(screen.getByText('Next free credit at 3:00 pm')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get more with Pro' })).toBeInTheDocument();
  });

  it('shows the Pro pool once the free refill is spent, with a link to ask', async () => {
    const pro = new MageziAllowance(
      { left: 0, perRefill: 3, nextRefillAt: null },
      { left: 68, total: 70, blockEndsAt: null },
    );
    render(<MageziCreditsCard fallback={fallback} source={api(status(pro))} />);
    expect(await screen.findByText('68 of 70 Pro left')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ask Magezi' })).toHaveAttribute('href', '/ask');
    expect(screen.queryByRole('link', { name: 'Get more with Pro' })).not.toBeInTheDocument();
  });

  it('says so when the credits cannot be loaded, without sample numbers', async () => {
    render(
      <MageziCreditsCard fallback={fallback} source={api({ ok: false, problem: 'network' })} />,
    );
    expect(await screen.findByText('We couldn’t load your credits just now.')).toBeInTheDocument();
    expect(screen.queryByText('2 of 3 left')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
