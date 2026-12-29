/** Where a question is asked from: a page in the reader, a course unit, or the campus assistant. */
export type MageziScope = 'page' | 'unit' | 'campus';

export interface MageziQuestion {
  readonly question: string;
  readonly scope: MageziScope;
  /** The file open in the reader, when asked from a page. */
  readonly resourceId?: string;
  /** The course unit's id from the catalogue, when asked about a course unit. */
  readonly courseUnitId?: string;
  /** e.g. "CSC 2100", when asked about a course unit. */
  readonly courseUnitCode?: string;
  /** The page open in the reader (from 1), when asked from a page. */
  readonly pageNumber?: number;
}

/** A note page an answer used: shown as "From {title}, page {page}". */
export interface MageziCitation {
  readonly title: string;
  /** From 1; missing when the source is a whole item (preview only). */
  readonly page?: number;
  /** The note or past paper, to open it at that page; missing in the preview. */
  readonly resourceId?: string;
}

export interface MageziAnswer {
  /** Text with **bold** and ==highlight== markers (see rich-text.ts). */
  readonly text: string;
  /** A drawing to show under the text. */
  readonly diagram?: 'bst-50-30-70-20-40';
  /** "Check your drawing: …" note beside the drawing. */
  readonly diagramNote?: string;
  /** The note pages the answer came from. */
  readonly citations?: readonly MageziCitation[];
  /**
   * True when nothing in the course unit's notes matched, so Magezi answered
   * from general knowledge: the chat marks it to be checked with a lecturer.
   */
  readonly notFromNotes?: boolean;
  /** Next questions to offer as chips. */
  readonly followUps: readonly string[];
  /** When set, "Quiz me on this" opens this saved quiz (the preview's sample). */
  readonly quizTopicId?: string;
}

export interface FreeCredits {
  readonly left: number;
  /** Credits in any 5-hour window (fewer while the daily spend guard is on). */
  readonly perRefill: number;
  /** When the next free credit comes back; null when none is used. */
  readonly nextRefillAt: Date | null;
}

export interface ProPool {
  readonly left: number;
  /** Infinity in the preview, which does not count Pro credits. */
  readonly total: number;
  readonly blockEndsAt: Date | null;
}

const KAMPALA_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Kampala',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/**
 * Magezi credits: 3 free every 5 hours (owner decision, 24 Nov 2026), then
 * the Pro pool. Free credits are always spent first.
 */
export class MageziAllowance {
  constructor(
    readonly free: FreeCredits,
    readonly pro: ProPool | null = null,
    readonly guardOn = false,
  ) {}

  /** The page's numbers before the API answers (and in the preview). */
  static fromPage(a: { left: number; perRefill: number; unlimited?: boolean }): MageziAllowance {
    return new MageziAllowance(
      { left: a.left, perRefill: a.perRefill, nextRefillAt: null },
      a.unlimited ? { left: Infinity, total: Infinity, blockEndsAt: null } : null,
    );
  }

  get onPro(): boolean {
    return this.pro !== null;
  }

  get canAsk(): boolean {
    return this.free.left > 0 || (this.pro?.left ?? 0) > 0;
  }

  /** The allowance after asking one question: free credits first, then Pro. */
  spend(): MageziAllowance {
    if (this.free.left > 0) {
      return new MageziAllowance(
        { ...this.free, left: this.free.left - 1 },
        this.pro,
        this.guardOn,
      );
    }
    if (this.pro && this.pro.left > 0 && Number.isFinite(this.pro.left)) {
      return new MageziAllowance(this.free, { ...this.pro, left: this.pro.left - 1 }, this.guardOn);
    }
    return this;
  }

  /** "2 of 3 free credits left", "68 of 70 Pro credits left", "No free credits left". */
  get label(): string {
    const { free, pro } = this;
    if (pro && !Number.isFinite(pro.total)) return 'Using your Pro credits';
    if (free.left > 0) {
      const base = `${free.left} of ${free.perRefill} free credit${free.perRefill === 1 ? '' : 's'} left`;
      return pro && pro.left > 0 ? `${base}, then ${pro.left} Pro` : base;
    }
    if (pro && pro.left > 0) return `${pro.left} of ${pro.total} Pro credits left`;
    return pro ? 'No credits left' : 'No free credits left';
  }

  /** "Next free credit at 3:00 pm" (Kampala time), when one is on its way. */
  get refillNote(): string | null {
    if (!this.free.nextRefillAt) return null;
    const time = KAMPALA_TIME.format(this.free.nextRefillAt).replace(/\s+/g, ' ');
    return `Next free credit at ${time}`;
  }

  /**
   * The Home meter: the credits being spent now ("2 of 3 left", then
   * "68 of 70 Pro left") and how full that bar is, 0 to 1.
   */
  get meter(): { readonly short: string; readonly share: number } {
    const { free, pro } = this;
    const share = (left: number, total: number) =>
      total > 0 ? Math.min(1, Math.max(0, left / total)) : 0;
    if (pro && !Number.isFinite(pro.total)) return { short: 'Pro', share: 1 };
    if (pro && free.left === 0) {
      return { short: `${pro.left} of ${pro.total} Pro left`, share: share(pro.left, pro.total) };
    }
    return {
      short: `${free.left} of ${free.perRefill} left`,
      share: share(free.left, free.perRefill),
    };
  }
}

/** Why Magezi could not answer. */
export type MageziProblem =
  | 'signed_out'
  | 'confirm_account'
  | 'confirm_adult'
  | 'out_of_credits'
  | 'off'
  | 'not_found'
  | 'too_many'
  | 'unavailable'
  | 'network';

export type MageziAskResult =
  | { readonly ok: true; readonly answer: MageziAnswer; readonly allowance: MageziAllowance | null }
  | {
      readonly ok: false;
      readonly problem: MageziProblem;
      readonly allowance: MageziAllowance | null;
    };

export interface MageziStatus {
  /** False when no AI model is set up on the API. */
  readonly available: boolean;
  /** A confirmed email or phone number. */
  readonly confirmedAccount: boolean;
  readonly adultConfirmed: boolean;
  /** "Help improve Campus Hand's AI": on unless turned off. */
  readonly trainingConsent: boolean;
  readonly allowance: MageziAllowance;
}

export type MageziStatusResult =
  | { readonly ok: true; readonly status: MageziStatus }
  | { readonly ok: false; readonly problem: 'signed_out' | 'network' };

export type MageziSaveResult =
  { readonly ok: true } | { readonly ok: false; readonly problem: 'signed_out' | 'network' };

export interface MageziSource {
  readonly mode: 'api' | 'preview';
  /** The student's Magezi settings and credits; null in the preview (use the page's numbers). */
  status(): Promise<MageziStatusResult | null>;
  ask(question: MageziQuestion): Promise<MageziAskResult>;
  confirmAdult(): Promise<MageziSaveResult>;
  setTrainingConsent(value: boolean): Promise<MageziSaveResult>;
}
