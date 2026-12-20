const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * When an exam was sat, as the uploader gave it: a year, and a month
 * (1 = January) when they knew it. Labels it for lists, the reader and the shelf.
 */
export class ExamDate {
  private constructor(
    readonly year: number,
    readonly month: number | null,
  ) {}

  /** null when there is no usable year; a month outside 1 to 12 is dropped. */
  static from(year: number | null | undefined, month?: number | null): ExamDate | null {
    if (typeof year !== 'number' || !Number.isInteger(year) || year < 1900) return null;
    const m = typeof month === 'number' && Number.isInteger(month) && month >= 1 && month <= 12;
    return new ExamDate(year, m ? month : null);
  }

  /** "December 2024", or "2024" without a month. */
  get long(): string {
    return this.month ? `${MONTHS[this.month - 1]} ${this.year}` : String(this.year);
  }

  /** "Dec 2024", or "2024" without a month. */
  get short(): string {
    return this.month ? `${MONTHS[this.month - 1].slice(0, 3)} ${this.year}` : String(this.year);
  }

  /** "DEC 2024" for the shelf stamp. */
  get stamp(): string {
    return this.short.toUpperCase();
  }
}
