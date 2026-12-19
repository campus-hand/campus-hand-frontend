import type { RatingResult, RatingsSource } from './ratings';

/** Ratings kept in this tab for the preview; each paper starts from the list's numbers. */
export class PreviewRatingsSource implements RatingsSource {
  private readonly mine = new Map<string, number>();

  constructor(
    private readonly start: ReadonlyMap<
      string,
      { average: number | null; count: number }
    > = new Map(),
  ) {}

  async summary(resourceId: string): Promise<RatingResult> {
    return { ok: true, summary: this.view(resourceId) };
  }

  async rate(resourceId: string, stars: number): Promise<RatingResult> {
    this.mine.set(resourceId, stars);
    return { ok: true, summary: this.view(resourceId) };
  }

  private view(resourceId: string) {
    const base = this.start.get(resourceId) ?? { average: null, count: 0 };
    const stars = this.mine.get(resourceId);
    if (stars === undefined) return { ...base, mine: null };
    const total = (base.average ?? 0) * base.count + stars;
    const count = base.count + 1;
    return {
      average: Math.round((total / count) * 10) / 10,
      count,
      mine: { stars, comment: null },
    };
  }
}
