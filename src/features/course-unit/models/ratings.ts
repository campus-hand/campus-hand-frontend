/** Stars for a note or past paper, and the person's own rating. */
export interface RatingSummary {
  /** Average to one decimal place; null until someone rates it. */
  readonly average: number | null;
  readonly count: number;
  readonly mine: { readonly stars: number; readonly comment: string | null } | null;
}

export type RatingProblem =
  | 'signed_out'
  /** No confirmed email or phone yet. */
  | 'confirm'
  /** People cannot rate what they shared. */
  | 'own_upload'
  | 'missing'
  | 'too_many'
  | 'network';

export type RatingResult =
  | { readonly ok: true; readonly summary: RatingSummary }
  | { readonly ok: false; readonly problem: RatingProblem };

export interface RatingsSource {
  summary(resourceId: string): Promise<RatingResult>;
  /** Rating again replaces the person's earlier rating. */
  rate(resourceId: string, stars: number): Promise<RatingResult>;
}

/** Words for the stars sheet. TODO(content) except the owner's confirm copy. */
export class RatingWords {
  static readonly PROBLEMS: Record<RatingProblem, string> = {
    signed_out: 'Log in to rate past papers.',
    confirm: 'Verify as a student to rate past papers.',
    own_upload: 'You shared this paper, so others rate it.',
    missing: 'This paper is no longer here.',
    too_many: 'Too many tries. Wait a minute, then try again.',
    network: 'We could not reach Campus Hand. Check your connection and try again.',
  };

  /** "4.8" or "New" for the list. */
  static average(average: number | null): string {
    return average === null ? 'New' : average.toFixed(1);
  }

  /** "Rated 4.8 out of 5 by 31 students", "Not rated yet". */
  static spoken(average: number | null, count: number): string {
    if (average === null || count === 0) return 'Not rated yet';
    return `Rated ${average.toFixed(1)} out of 5 by ${count} student${count === 1 ? '' : 's'}`;
  }

  /** "1 star", "4 stars" */
  static stars(n: number): string {
    return `${n} star${n === 1 ? '' : 's'}`;
  }
}
