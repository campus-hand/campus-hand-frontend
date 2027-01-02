import type { WeeklyHour } from './tutors';

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
/** Monday first, as the week reads in Uganda. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "16:00" -> "4:00 pm" */
export function clockLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * A tutor's rough weekly hours: shown as a guide on the profile, and edited on
 * their own profile (at most 14 rows, each from before to).
 */
export class WeeklyHours {
  static readonly MAX_ROWS = 14;

  constructor(readonly rows: readonly WeeklyHour[]) {}

  /** "Mon: 4:00 pm to 7:00 pm, Sat: 10:00 am to 1:00 pm", one line per day, Monday first. */
  lines(): string[] {
    return WEEK_ORDER.flatMap((day) => {
      const spans = this.rows
        .filter((r) => r.day === day)
        .sort((a, b) => a.from.localeCompare(b.from))
        .map((r) => `${clockLabel(r.from)} to ${clockLabel(r.to)}`);
      return spans.length ? [`${DAY_NAMES[day]}: ${spans.join(', ')}`] : [];
    });
  }

  with(row: WeeklyHour): WeeklyHours {
    return new WeeklyHours([...this.rows, row]);
  }

  without(index: number): WeeklyHours {
    return new WeeklyHours(this.rows.filter((_, i) => i !== index));
  }

  replace(index: number, row: WeeklyHour): WeeklyHours {
    return new WeeklyHours(this.rows.map((r, i) => (i === index ? row : r)));
  }

  /** What is wrong with the rows, or null when they can be saved. */
  problem(): string | null {
    if (this.rows.length > WeeklyHours.MAX_ROWS) return `Keep it to ${WeeklyHours.MAX_ROWS} rows.`;
    for (const r of this.rows) {
      if (!TIME.test(r.from) || !TIME.test(r.to)) return 'Give each time as hours and minutes.';
      if (r.from >= r.to) return 'Each row must end after it starts.';
    }
    return null;
  }
}
