import type { PlanId } from '../models/plan';

/** Pro prices and allowances in one place (the owner's decisions). */
export const PLAN_CONTENT: readonly {
  id: PlanId;
  label: string;
  days: number;
  priceUgx: number;
  /** Shown under the label; null to show the price per week instead. */
  note: string | null;
  /** A card can renew it by itself (owner's decision: week and month; the semester is paid once). */
  cardRenews: boolean;
}[] = [
  {
    id: 'week',
    label: '1 week',
    days: 7,
    priceUgx: 500,
    note: 'Exam week top-up',
    cardRenews: true,
  },
  { id: 'month', label: '1 month', days: 30, priceUgx: 1_500, note: null, cardRenews: true },
  {
    id: 'semester',
    label: 'Whole semester',
    days: 120,
    priceUgx: 5_000,
    note: null,
    cardRenews: false,
  },
];

/** Free vs Pro, row by row. */
export const PLAN_COMPARISON: readonly { feature: string; free: string; pro: string }[] = [
  {
    feature: 'Magezi credits (questions and quizzes)',
    free: '3 credits every 5 hours',
    pro: '300 credits a month (Pro Week: 70)',
  },
  { feature: 'How credits refill', free: 'Every 5 hours', pro: 'Monthly pool' },
  { feature: 'Study plans', free: '1 a semester', pro: 'Weekly re-plans' },
  {
    feature: 'Notes and past papers, online',
    free: 'Free for verified students',
    pro: 'Free for verified students',
  },
  { feature: 'Offline reading, inside the app', free: 'No', pro: 'Yes' },
  { feature: 'Ads', free: 'Yes', pro: 'None' },
];
