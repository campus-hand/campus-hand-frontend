import { describe, expect, it } from 'vitest';
import {
  APPROVAL_WINDOW_MS,
  countdownLabel,
  isOfferedMethod,
  isPaymentMethod,
  MobileNumber,
  OFFERED_METHODS,
  parseChipperTag,
  paymentReference,
} from './payment';
import { PlanCatalog, shortDate, ugx } from './plan';
import { PreviewPaymentSource } from './preview-payment-source';

const catalog = new PlanCatalog();

describe('plans', () => {
  it('sells Pro for a week, a month and a semester at the decided prices', () => {
    expect(catalog.plans.map((p) => [p.id, p.priceLabel])).toEqual([
      ['week', 'UGX 500'],
      ['month', 'UGX 1,500'],
      ['semester', 'UGX 5,000'],
    ]);
  });

  it('describes each plan', () => {
    expect(catalog.find('week').detail).toBe('Exam week top-up');
    expect(catalog.find('month').detail).toBe('About UGX 350 a week');
    expect(catalog.find('semester').detail).toBe('4 months, about UGX 290 a week');
    expect(catalog.find('month').title).toBe('Pro, 1 month');
    expect(catalog.find('semester').period).toBe('semester');
  });

  it('falls back to 1 month for a missing or unknown plan', () => {
    expect(catalog.find(undefined).id).toBe('month');
    expect(catalog.find('forever').id).toBe('month');
  });

  it('works out when Pro ends, in Kampala', () => {
    const now = new Date('2026-11-12T09:00:00Z');
    expect(shortDate(catalog.find('week').endsAfter(now))).toBe('19 Nov');
    expect(shortDate(catalog.find('month').endsAfter(now))).toBe('12 Dec');
    expect(ugx(1234567)).toBe('UGX 1,234,567');
  });
});

describe('MobileNumber', () => {
  it('reads the ways students type a Ugandan number', () => {
    for (const input of [
      '0772 123 456',
      '772123456',
      '+256 772 123 456',
      '256772123456',
      '0772-123-456',
    ]) {
      expect(MobileNumber.parse(input)?.international).toBe('+256772123456');
    }
    expect(MobileNumber.parse('0772 123 456')?.display).toBe('0772 123 456');
  });

  it('rejects numbers that are not Ugandan mobiles', () => {
    for (const input of [
      '',
      '0414 123 456',
      '07721234',
      '0772 123 4567',
      'call me',
      '+254712345678',
    ]) {
      expect(MobileNumber.parse(input)).toBeNull();
    }
  });

  it('tells MTN from Airtel by the prefix', () => {
    expect(MobileNumber.parse('0772123456')?.network).toBe('mtn');
    expect(MobileNumber.parse('0761123456')?.network).toBe('mtn');
    expect(MobileNumber.parse('0752123456')?.network).toBe('airtel');
    expect(MobileNumber.parse('0701123456')?.network).toBe('airtel');
    expect(MobileNumber.parse('0721123456')?.network).toBeNull();
  });
});

describe('payment helpers', () => {
  it('reads Chipper tags with or without the @', () => {
    expect(parseChipperTag('@Sarah.N')).toBe('sarah.n');
    expect(parseChipperTag(' nakato_s ')).toBe('nakato_s');
    expect(parseChipperTag('ab')).toBeNull();
    expect(parseChipperTag('two words')).toBeNull();
  });

  it('counts down in minutes and seconds', () => {
    expect(countdownLabel(102)).toBe('1:42');
    expect(countdownLabel(9.2)).toBe('0:10');
    expect(countdownLabel(-3)).toBe('0:00');
  });

  it('makes bank references without letters that are easy to misread', () => {
    expect(paymentReference(() => 0)).toBe('CH-22222');
    expect(paymentReference()).toMatch(/^CH-[2-9A-HJKMNP-Z]{5}$/);
  });

  it('knows the ways to pay, and offers all but Chipper Cash for now', () => {
    expect(isPaymentMethod('mobile-money')).toBe(true);
    expect(isPaymentMethod('chipper')).toBe(true);
    expect(isPaymentMethod('crypto')).toBe(false);
    expect(OFFERED_METHODS.map((m) => m.id)).toEqual(['mobile-money', 'card', 'bank']);
    expect(isOfferedMethod('bank')).toBe(true);
    expect(isOfferedMethod('chipper')).toBe(false);
  });
});

describe('plan codes', () => {
  it('matches the API plan codes, and only week and month renew by card', () => {
    expect(catalog.plans.map((p) => [p.apiCode, p.cardRenews])).toEqual([
      ['pro-week', true],
      ['pro-month', true],
      ['pro-semester', false],
    ]);
    expect(catalog.fromApiCode('pro-semester')?.id).toBe('semester');
    expect(catalog.fromApiCode('pro-forever')).toBeNull();
  });
});

describe('PreviewPaymentSource', () => {
  it('approves a request after a while, and lets it expire', async () => {
    let now = 1_000;
    const source = new PreviewPaymentSource(5_000, () => now);
    const request = await source.requestMobileMoney();
    expect(request.expiresAtMs).toBe(1_000 + APPROVAL_WINDOW_MS);
    expect(await source.status(request.id)).toBe('pending');
    now += 5_000;
    expect(await source.status(request.id)).toBe('paid');
    now += APPROVAL_WINDOW_MS;
    expect(await source.status(request.id)).toBe('expired');
    expect(await source.status('unknown')).toBe('failed');
  });

  it('makes bank references and Chipper requests in preview', async () => {
    const source = new PreviewPaymentSource();
    expect(await source.bankReference()).toMatch(/^CH-/);
    await expect(source.confirmBankTransfer()).resolves.toBeUndefined();
    expect((await source.requestChipper()).id).toMatch(/^preview-/);
  });
});
