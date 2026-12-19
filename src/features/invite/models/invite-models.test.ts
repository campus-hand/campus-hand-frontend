import { describe, expect, it } from 'vitest';
import { ApiInviteSource, inviteFromApi } from './api-invite-source';
import { createInviteSource } from './create-invite-source';
import { type InviteSummary, looksLikeCode, normaliseCode } from './invite';
import { InviteMessage, InviteView } from './invite-view';
import { PREVIEW_CODE, PreviewInviteSource } from './preview-invite-source';

const rules = {
  friendsPerWeek: 5,
  weekDays: 7,
  friendDays: 2,
  classBuilderFriends: 20,
  classBuilderDays: 30,
};

const summary = (over: Partial<InviteSummary> = {}): InviteSummary => ({
  code: 'K7MZ4QPA',
  counted: 13,
  held: 1,
  waiting: 2,
  weeksEarned: 2,
  classBuilder: false,
  toNextWeek: 2,
  rules,
  friends: [],
  invitedBy: null,
  canJoin: false,
  ...over,
});

function respond(status: number, body: unknown = {}) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

describe('InviteView', () => {
  it('works out progress toward the next week and Class builder', () => {
    const view = new InviteView(summary());
    expect(view.towardWeek).toBe(3);
    expect(view.weekTicks).toEqual([true, true, true, false, false]);
    expect(view.weeksLine).toBe('2 weeks earned');
    expect(view.nextWeekLine).toBe('2 more coursemates and you get another week of Pro.');
    expect(view.classBuilderTitle).toBe('Class builder: 13 of 20');
    expect(view.classBuilderLine).toBe('7 more for 1 month of Pro and the badge');
    expect(view.waitingLine).toBe('Also: 2 not confirmed yet, 1 being checked.');
  });

  it('words the first week, the badge earned and paused rewards', () => {
    expect(
      new InviteView(summary({ counted: 4, weeksEarned: 0, toNextWeek: 1 })).nextWeekLine,
    ).toBe('1 more coursemate and you get 1 week of Pro.');
    const done = new InviteView(summary({ counted: 22, classBuilder: true }));
    expect(done.classBuilderTitle).toBe('Class builder: 20 of 20');
    expect(done.classBuilderLine).toMatch(/^Done/);
    const paused = new InviteView(summary({ rules: null }));
    expect(paused.paused).toBe(true);
    expect(paused.weekTicks).toEqual([]);
    expect(paused.nextWeekLine).toMatch(/paused/);
    expect(new InviteView(summary({ held: 0, waiting: 0 })).waitingLine).toBeNull();
  });

  it('names lengths of Pro', () => {
    expect(InviteView.proLength(1)).toBe('1 day of Pro');
    expect(InviteView.proLength(2)).toBe('2 days of Pro');
    expect(InviteView.proLength(30)).toBe('1 month of Pro');
  });
});

describe('InviteMessage', () => {
  it('adds the link, counts SMS characters and builds share links', () => {
    const link = InviteMessage.linkFor('K7MZ4QPA', 'https://staging.campushand.com/');
    expect(link).toBe('https://staging.campushand.com/i/K7MZ4QPA');
    expect(InviteMessage.shown(link)).toBe('staging.campushand.com/i/K7MZ4QPA');
    const m = new InviteMessage('Join me:', link);
    expect(m.text).toBe(`Join me: ${link}`);
    expect(m.smsLine).toBe(`${m.text.length} of 160 for SMS`);
    expect(m.tooLongForSms).toBe(false);
    expect(new InviteMessage('x'.repeat(200), link).tooLongForSms).toBe(true);
    expect(new InviteMessage('   ', link).text).toBe(link);
    expect(m.whatsapp()).toBe(`https://wa.me/?text=${encodeURIComponent(m.text)}`);
    expect(m.sms()).toContain(encodeURIComponent(link));
    expect(m.x()).toContain(`url=${encodeURIComponent(link)}`);
    expect(InviteMessage.linkFor('AB', undefined)).toBe('https://campushand.com/i/AB');
  });

  it('cleans typed codes', () => {
    expect(normaliseCode(' k7mz-4qpa ')).toBe('K7MZ4QPA');
    expect(looksLikeCode('k7mz 4qpa')).toBe(true);
    expect(looksLikeCode('ab')).toBe(false);
    expect(looksLikeCode('<script>')).toBe(false);
  });
});

describe('ApiInviteSource', () => {
  it('reads GET /me/invite, skipping rows it cannot read', async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const source = new ApiInviteSource('https://api.test', (url, init) => {
      calls.push([url, init]);
      return respond(200, {
        code: 'K7MZ4QPA',
        counted: 3,
        held: 1,
        waiting: 0,
        weeksEarned: 0,
        classBuilder: false,
        toNextWeek: 2,
        rules,
        friends: [
          { firstName: 'Joan', status: 'counted', joinedAt: '2026-12-18T09:00:00.000Z' },
          { firstName: 'Odd', status: 'weird', joinedAt: '2026-12-18T09:00:00.000Z' },
          { firstName: 7, status: 'counted', joinedAt: 'x' },
        ],
        invitedBy: { firstName: 'Sarah' },
        canJoin: false,
      });
    });
    const r = await source.summary();
    expect(calls[0][0]).toBe('https://api.test/me/invite');
    expect(calls[0][1]?.credentials).toBe('include');
    expect(r.ok && r.summary.friends.map((f) => [f.firstName, f.status])).toEqual([
      ['Joan', 'counted'],
      ['Odd', 'joined'],
    ]);
    expect(r.ok && r.summary.invitedBy).toEqual({ firstName: 'Sarah' });
  });

  it('treats missing rules as paused and junk as empty', () => {
    expect(inviteFromApi({ rules: { friendsPerWeek: 0 } }).rules).toBeNull();
    expect(inviteFromApi(null)).toMatchObject({
      code: '',
      counted: 0,
      friends: [],
      canJoin: false,
    });
  });

  it('maps summary failures', async () => {
    expect(await new ApiInviteSource('a', () => respond(401)).summary()).toEqual({
      ok: false,
      problem: 'signed_out',
    });
    expect(await new ApiInviteSource('a', () => respond(500)).summary()).toEqual({
      ok: false,
      problem: 'network',
    });
    expect(
      await new ApiInviteSource('a', () => Promise.reject(new Error('down'))).summary(),
    ).toEqual({ ok: false, problem: 'network' });
  });

  it('joins with a cleaned code and maps every refusal', async () => {
    let sent: unknown;
    const ok = new ApiInviteSource('https://api.test', (url, init) => {
      sent = [url, init?.body];
      return respond(200, { status: 'held' });
    });
    expect(await ok.join(' k7mz-4qpa ')).toEqual({ ok: true, status: 'held' });
    expect(sent).toEqual(['https://api.test/me/invite/join', '{"code":"K7MZ4QPA"}']);

    const cases: [number, unknown, string][] = [
      [404, { code: 'CODE_NOT_FOUND' }, 'not_found'],
      [409, { code: 'OWN_CODE' }, 'own_code'],
      [409, { code: 'ALREADY_INVITED' }, 'already_invited'],
      [409, { code: 'ACCOUNT_TOO_OLD' }, 'too_old'],
      [409, {}, 'network'],
      [400, {}, 'not_found'],
      [401, {}, 'signed_out'],
      [429, {}, 'too_many'],
      [500, {}, 'network'],
    ];
    for (const [status, body, problem] of cases) {
      const r = await new ApiInviteSource('a', () => respond(status, body)).join('ABCD1234');
      expect(r).toEqual({ ok: false, problem });
    }
  });

  it('asks who an invite is from', async () => {
    let url = '';
    const source = new ApiInviteSource('https://api.test', (u) => {
      url = u;
      return respond(200, { firstName: 'Sarah' });
    });
    expect(await source.inviter('k7mz4qpa')).toEqual({ ok: true, firstName: 'Sarah' });
    expect(url).toBe('https://api.test/invites/K7MZ4QPA');
    expect(await new ApiInviteSource('a', () => respond(404)).inviter('ABCD')).toEqual({
      ok: false,
      problem: 'not_found',
    });
    expect(await new ApiInviteSource('a', () => respond(503)).inviter('ABCD')).toEqual({
      ok: false,
      problem: 'network',
    });
    expect(await new ApiInviteSource('a', () => respond(200, {})).inviter('ABCD')).toEqual({
      ok: false,
      problem: 'not_found',
    });
    expect(await new ApiInviteSource('a', () => respond(200)).inviter('')).toEqual({
      ok: false,
      problem: 'not_found',
    });
  });
});

describe('PreviewInviteSource and createInviteSource', () => {
  it('joins once with a friend code and refuses its own', async () => {
    const preview = new PreviewInviteSource();
    expect(await preview.join(PREVIEW_CODE)).toEqual({ ok: false, problem: 'own_code' });
    expect(await preview.join('NOPE1234')).toEqual({ ok: false, problem: 'not_found' });
    expect(await preview.join('abcd1234')).toEqual({ ok: true, status: 'counted' });
    expect(await preview.join('ABCD1234')).toEqual({ ok: false, problem: 'already_invited' });
    const r = await preview.summary();
    expect(r.ok && r.summary.invitedBy).toEqual({ firstName: 'Sarah' });
    expect(r.ok && r.summary.canJoin).toBe(false);
  });

  it('reads the API in production or api mode, else the preview', () => {
    expect(createInviteSource({ appEnv: 'production' }).mode).toBe('api');
    expect(createInviteSource({ mode: 'api', apiUrl: 'x' }).mode).toBe('api');
    expect(createInviteSource({}).mode).toBe('preview');
  });
});
