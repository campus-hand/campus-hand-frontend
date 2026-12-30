import type { MageziAllowance, MageziCitation } from '@/features/magezi/models/magezi';

export interface QuizQuestion {
  readonly id: string;
  /** Question in sentence case; the screen shows it in display type. */
  readonly prompt: string;
  readonly options: readonly string[];
  readonly correctIndex: number;
  /** Headline when right, e.g. "Right, height 3". */
  readonly rightTitle: string;
  /** Why the right answer is right (shown after answering). */
  readonly explanation: string;
}

export interface QuizDefinition {
  /** The saved quiz's id (its address is SiteRoutes.quiz(id)). */
  readonly id: string;
  /** What the quiz is on: the topic, else the file, else the course unit. */
  readonly topicTitle: string;
  /** "from Lecture 5 and the Dec 2024 paper" */
  readonly sources: string;
  readonly courseUnitId: string | null;
  readonly courseUnitCode: string;
  /**
   * False when nothing in the notes matched and Magezi wrote it from general
   * knowledge: the screen marks it to be checked with a lecturer.
   */
  readonly fromNotes: boolean;
  /** The note pages the questions came from. */
  readonly citations: readonly MageziCitation[];
  readonly questions: readonly QuizQuestion[];
}

/** What to quiz on: a course unit, and inside it a topic, a file (and page) or some words. */
export interface QuizScope {
  readonly courseUnitId: string;
  /** e.g. "CSC 2100", for the way back. */
  readonly courseUnitCode?: string;
  readonly topicId?: string;
  readonly resourceId?: string;
  readonly pageNumber?: number;
  /** e.g. the question just asked Magezi. */
  readonly about?: string;
}

/** "Practice quiz · Free" (a saved quiz to take) and whether the notes cover the scope. */
export interface QuizChoice {
  readonly practice: { readonly id: string; readonly fromNotes: boolean } | null;
  readonly notesMatch: boolean;
}

export type QuizProblem =
  | 'signed_out'
  | 'confirm_account'
  | 'confirm_adult'
  | 'out_of_credits'
  | 'too_many'
  | 'no_notes'
  | 'not_found'
  | 'already_reported'
  | 'off'
  | 'unavailable'
  | 'network';

export type QuizResult<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly problem: QuizProblem;
      /** Credits left, when the API sent them (e.g. with "out of credits"). */
      readonly allowance?: MageziAllowance | null;
    };

export const QUIZ_REPORT_REASONS = [
  'wrong_answer',
  'unclear',
  'off_topic',
  'abuse',
  'other',
] as const;
export type QuizReportReason = (typeof QUIZ_REPORT_REASONS)[number];

/** Quizzes: pick one, take it, and say how it was. */
export interface QuizSource {
  readonly mode: 'api' | 'preview';
  choice(scope: QuizScope): Promise<QuizResult<QuizChoice>>;
  /** New questions for 1 credit; `general` writes them from general knowledge when no notes match. */
  create(scope: QuizScope, options?: { general?: boolean }): Promise<QuizResult<QuizDefinition>>;
  get(id: string): Promise<QuizResult<QuizDefinition>>;
  /** Saves a finished run: the chosen option for each question, in order. */
  submit(
    id: string,
    answers: readonly number[],
  ): Promise<QuizResult<{ score: number; total: number }>>;
  rate(id: string, helpful: boolean): Promise<QuizResult<null>>;
  report(id: string, reason: QuizReportReason, note?: string): Promise<QuizResult<null>>;
}

export type QuizStatus = 'asking' | 'answered' | 'finished';

/**
 * A run through one quiz: answer, see why, go to the next question.
 * Immutable: every action returns the next state.
 */
export class Quiz {
  private constructor(
    readonly definition: QuizDefinition,
    readonly index: number,
    readonly chosen: number | null,
    readonly correctCount: number,
    readonly status: QuizStatus,
    /** The option chosen for each question answered so far. */
    readonly answers: readonly number[],
  ) {}

  static start(definition: QuizDefinition): Quiz {
    if (definition.questions.length === 0) throw new Error('A quiz needs at least one question');
    return new Quiz(definition, 0, null, 0, 'asking', []);
  }

  get question(): QuizQuestion {
    return this.definition.questions[this.index];
  }

  get total(): number {
    return this.definition.questions.length;
  }

  /** "3 of 5" */
  get positionLabel(): string {
    return `${this.index + 1} of ${this.total}`;
  }

  get isRight(): boolean {
    return this.chosen === this.question.correctIndex;
  }

  get isLast(): boolean {
    return this.index === this.total - 1;
  }

  /** Progress segment state for question i: done, current or upcoming. */
  segment(i: number): 'done' | 'current' | 'upcoming' {
    if (this.status === 'finished' || i < this.index) return 'done';
    return i === this.index ? 'current' : 'upcoming';
  }

  answer(optionIndex: number): Quiz {
    if (this.status !== 'asking') return this;
    if (optionIndex < 0 || optionIndex >= this.question.options.length) return this;
    const right = optionIndex === this.question.correctIndex;
    return new Quiz(
      this.definition,
      this.index,
      optionIndex,
      this.correctCount + (right ? 1 : 0),
      'answered',
      [...this.answers, optionIndex],
    );
  }

  next(): Quiz {
    if (this.status !== 'answered') return this;
    const { definition, index, chosen, correctCount, answers } = this;
    if (this.isLast) return new Quiz(definition, index, chosen, correctCount, 'finished', answers);
    return new Quiz(definition, index + 1, null, correctCount, 'asking', answers);
  }

  /** "4 out of 5" */
  get scoreLabel(): string {
    return `${this.correctCount} out of ${this.total}`;
  }

  restart(): Quiz {
    return Quiz.start(this.definition);
  }
}
