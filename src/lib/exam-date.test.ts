import { describe, expect, it } from 'vitest';
import { ExamDate } from './exam-date';

describe('ExamDate', () => {
  it('labels a year and month for lists, the reader and the shelf', () => {
    const d = ExamDate.from(2024, 12)!;
    expect(d.short).toBe('Dec 2024');
    expect(d.long).toBe('December 2024');
    expect(d.stamp).toBe('DEC 2024');
  });

  it('shows just the year when the month is missing or out of range', () => {
    expect(ExamDate.from(2023, null)!.short).toBe('2023');
    expect(ExamDate.from(2023, 13)!.long).toBe('2023');
    expect(ExamDate.from(2023, 0)!.stamp).toBe('2023');
  });

  it('is null without a usable year', () => {
    expect(ExamDate.from(null, 5)).toBeNull();
    expect(ExamDate.from(undefined)).toBeNull();
    expect(ExamDate.from(24.5, 5)).toBeNull();
    expect(ExamDate.from(1200, 5)).toBeNull();
  });
});
