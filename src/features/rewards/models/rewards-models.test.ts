import { describe, expect, it } from 'vitest';
import { ApiRewardsSource, pointsEntryFromApi, rewardsFromApi } from './api-rewards-source';
import { createRewardsSource } from './create-rewards-source';
import { PreviewRewardsSource } from './preview-rewards-source';
import { type PointsEntry, type RewardsSummary, RewardsView } from './rewards';

const API = 'https://api.example';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const apiRow = {
  id: 'e1',
  amount: 30,
  reason: 'upload_approved',
  resource: { id: 'r1', title: 'Lecture 5: Trees', kind: 'lecture_notes' },
  earnedAt: '2026-12-10T09:00:00.000Z',
  availableAt: '2026-12-17T09:00:00.000Z',
  expiresAt: '2027-12-10T09:00:00.000Z',
  state: 'pending',
  cappedFrom: null,
};

const entry = (over: Partial<PointsEntry> = {}): PointsEntry => ({
  ...pointsEntryFromApi(apiRow)!,
  ...over,
});

const summary = (over: Partial<RewardsSummary> = {}): RewardsSummary => ({
  available: 0,
  pending: 0,
  week: { earned: 30, cap: 100 },
  history: [],
  badges: [],
  ...over,
});

describe('reading GET /me/points', () => {
  it('turns the API answer into the summary', () => {
    const s = rewardsFromApi({
      available: 12,
      pending: 30,
      week: { earned: 30, cap: 100 },
      history: [apiRow, { id: 'broken' }],
      badges: [
        { badge: 'helper', awardedAt: '2026-12-10T09:00:00.000Z' },
        { badge: 'mystery', awardedAt: '2026-12-10T09:00:00.000Z' },
      ],
    });
    expect(s.available).toBe(12);
    expect(s.pending).toBe(30);
    expect(s.week).toEqual({ earned: 30, cap: 100 });
    expect(s.history).toHaveLength(1);
    expect(s.history[0]).toMatchObject({
      id: 'e1',
      amount: 30,
      resource: { id: 'r1', title: 'Lecture 5: Trees' },
      state: 'pending',
      cappedFrom: null,
    });
    expect(s.history[0].availableAt.toISOString()).toBe('2026-12-17T09:00:00.000Z');
    expect(s.badges.map((b) => b.badge)).toEqual(['helper']);
  });

  it('copes with an empty or odd answer', () => {
    expect(rewardsFromApi(null)).toEqual({
      available: 0,
      pending: 0,
      week: { earned: 0, cap: 0 },
      history: [],
      badges: [],
    });
    expect(
      pointsEntryFromApi({ ...apiRow, reason: 'takedown', state: 'odd', resource: null }),
    ).toMatchObject({ reason: 'takedown', state: 'pending', resource: null });
    expect(pointsEntryFromApi('nope')).toBeNull();
  });
});

describe('ApiRewardsSource', () => {
  it('reads the summary with the session cookie', async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const source = new ApiRewardsSource(API, (input, init) => {
      calls.push([input, init]);
      return Promise.resolve(json(200, { available: 5, week: { earned: 0, cap: 100 } }));
    });
    const result = await source.summary();
    expect(calls[0][0]).toBe(`${API}/me/points`);
    expect(calls[0][1]).toMatchObject({ credentials: 'include', method: 'GET' });
    expect(result).toMatchObject({ ok: true, summary: { available: 5 } });
  });

  it('says when the person is signed out or the API is out of reach', async () => {
    const answer = (r: Response | Error) =>
      new ApiRewardsSource(API, () =>
        r instanceof Error ? Promise.reject(r) : Promise.resolve(r),
      );
    expect(await answer(json(401, {})).summary()).toEqual({ ok: false, problem: 'signed_out' });
    expect(await answer(json(500, {})).summary()).toEqual({ ok: false, problem: 'network' });
    expect(await answer(new Error('offline')).summary()).toEqual({
      ok: false,
      problem: 'network',
    });
  });
});

describe('createRewardsSource', () => {
  it('uses the API in production and api mode, the preview elsewhere', () => {
    expect(createRewardsSource({ appEnv: 'production' }).mode).toBe('api');
    expect(createRewardsSource({ mode: 'api', apiUrl: API }).mode).toBe('api');
    expect(createRewardsSource({ mode: 'preview' }).mode).toBe('preview');
  });
});

describe('PreviewRewardsSource', () => {
  it('fills the screen with sample points', async () => {
    const result = await new PreviewRewardsSource(() =>
      Date.parse('2026-12-13T09:00:00Z'),
    ).summary();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.summary.history.map((e) => e.state)).toContain('pending');
    expect(result.summary.history.some((e) => e.reason === 'takedown')).toBe(true);
  });
});

describe('RewardsView', () => {
  it('signs amounts and counts points', () => {
    expect(RewardsView.signed(30)).toBe('+30');
    expect(RewardsView.signed(-30)).toBe('−30');
    expect(RewardsView.signed(0)).toBe('0');
    expect(RewardsView.points(1)).toBe('1 point');
    expect(RewardsView.points(100)).toBe('100 points');
  });

  it('measures the week against its limit', () => {
    const view = new RewardsView(summary());
    expect(view.weekShare).toBe(0.3);
    expect(view.weekLine).toBe('30 of 100 points this week');
    expect(view.weekFull).toBe(false);
    expect(new RewardsView(summary({ week: { earned: 100, cap: 100 } })).weekFull).toBe(true);
    expect(new RewardsView(summary({ week: { earned: 0, cap: 0 } })).weekShare).toBe(0);
  });

  it('explains each history row', () => {
    expect(RewardsView.note(entry())).toBe('Ready to use on 17 Dec.');
    expect(RewardsView.note(entry({ state: 'available' }))).toBe(
      'Earned 10 Dec, use by 10 Dec 2027.',
    );
    expect(RewardsView.note(entry({ state: 'expired' }))).toBe('Expired 10 Dec 2027.');
    expect(RewardsView.note(entry({ amount: 10, cappedFrom: 30 }))).toBe(
      'Ready to use on 17 Dec; cut from 30 by the weekly limit.',
    );
    expect(RewardsView.note(entry({ amount: 0, cappedFrom: 30 }))).toBe(
      'Ready to use on 17 Dec; the weekly limit was already reached (worth 30).',
    );
    expect(RewardsView.note(entry({ reason: 'takedown', amount: -30 }))).toBe(
      'Taken back 10 Dec: the upload was removed.',
    );
    expect(RewardsView.title(entry({ resource: null }))).toBe('An upload that is no longer listed');
    expect(RewardsView.stateLabel(entry())).toBe('Waiting');
    expect(RewardsView.stateLabel(entry({ state: 'available' }))).toBe('Ready');
    expect(RewardsView.stateLabel(entry({ reason: 'takedown' }))).toBe('Taken back');
  });
});
