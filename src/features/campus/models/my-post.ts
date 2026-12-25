import { CAMPUS_CATEGORIES, type CampusCategory, type PostBlock } from './campus-post';

/** The limits the blog API checks (keep in step with POST /me/blog-posts). */
export const POST_LIMITS = {
  titleMin: 8,
  titleMax: 120,
  summaryMin: 20,
  summaryMax: 300,
  paragraphMax: 3000,
  headingMax: 120,
  tipMax: 600,
  stepMax: 400,
  stepsMax: 20,
  blocksMin: 1,
  blocksMax: 80,
} as const;

/** Where a post stands, as My posts shows it. */
export type MyPostStatus =
  'draft' | 'in_review' | 'changes_requested' | 'live' | 'rejected' | 'removed';

/** Why a moderator sent a post back, rejected it or took it down (rule keys from the console). */
const REASON_LABELS: Record<string, string> = {
  'personal-data': 'It shares someone’s personal details, like a phone number or name.',
  harassment: 'It attacks a person or a group.',
  safety: 'It contains threats or talk of self-harm.',
  spam: 'It reads like an ad or spam.',
  misleading: 'Some of it is false or misleading.',
  'off-topic': 'It is not about campus or studies.',
  unclear: 'It is hard to read or looks unfinished.',
};

/** The words a student reads for a moderator's reason key. */
export function reasonLabel(key: string | null): string | null {
  if (!key) return null;
  return REASON_LABELS[key] ?? 'It does not follow the campus blog rules.';
}

/** What a moderator said when they sent it back, rejected it or took it down. */
export interface ModeratorWord {
  readonly reason: string | null;
  readonly note: string | null;
}

export interface MyPostOpen {
  readonly number: number;
  readonly status: 'draft' | 'in_review' | 'changes_requested';
  readonly reason: string | null;
  readonly note: string | null;
}

/** Appealing a rejection or takedown: once, answered by staff, final. */
export interface PostAppeal {
  /** The student can appeal now (10 minutes to 30 days after the decision, once). */
  readonly canAppeal: boolean;
  /** The latest appeal and its answer, when there is one. */
  readonly appeal: {
    readonly status: 'open' | 'reversed' | 'kept';
    readonly note: string | null;
  } | null;
}

export const NO_APPEAL: PostAppeal = { canAppeal: false, appeal: null };

/** The most a student writes in an appeal, and the least. */
export const APPEAL_MESSAGE = { min: 10, max: 1000 } as const;

/** An appeal says why in 10 to 1000 characters. */
export function appealMessageOk(message: string): boolean {
  const n = message.trim().length;
  return n >= APPEAL_MESSAGE.min && n <= APPEAL_MESSAGE.max;
}

/** One of the signed-in student's own posts (GET /me/blog-posts). */
export class MyPost {
  constructor(
    readonly id: string,
    readonly slug: string,
    readonly title: string,
    readonly category: CampusCategory,
    /** When it first went live; null while it never has. */
    readonly publishedAt: string | null,
    /** The version being written or checked; null when there is none. */
    readonly open: MyPostOpen | null,
    /** The newest version was rejected (and nothing newer is open). */
    readonly rejected: ModeratorWord | null,
    /** Staff took it down. */
    readonly removed: ModeratorWord | null,
    readonly createdAt: string,
    readonly appeal: PostAppeal = NO_APPEAL,
  ) {}

  /** The same post with a new appeal state (after the student sends one). */
  withAppeal(appeal: PostAppeal): MyPost {
    return new MyPost(
      this.id,
      this.slug,
      this.title,
      this.category,
      this.publishedAt,
      this.open,
      this.rejected,
      this.removed,
      this.createdAt,
      appeal,
    );
  }

  get isLive(): boolean {
    return this.publishedAt !== null && this.removed === null;
  }

  /** The one status a list shows, most urgent first. */
  get status(): MyPostStatus {
    if (this.removed) return 'removed';
    if (this.open?.status === 'changes_requested') return 'changes_requested';
    if (this.open?.status === 'in_review') return 'in_review';
    if (this.publishedAt) return 'live';
    if (this.rejected) return 'rejected';
    return 'draft';
  }

  /** A live post with a newer version still being written or checked. */
  get hasPendingEdit(): boolean {
    return this.isLive && this.open !== null;
  }

  /** What the moderator said, for the status shown. */
  get moderatorWord(): ModeratorWord | null {
    switch (this.status) {
      case 'removed':
        return this.removed;
      case 'changes_requested':
        return this.open ? { reason: this.open.reason, note: this.open.note } : null;
      case 'rejected':
      case 'live':
        // On a live post this is an edit the moderator did not accept.
        return this.rejected;
      default:
        return null;
    }
  }

  /** The author can open it in the editor. */
  get canEdit(): boolean {
    const s = this.status;
    return s !== 'removed' && s !== 'rejected' && s !== 'in_review';
  }

  /** Never live and not with a moderator: deleting removes the whole post. */
  get canDelete(): boolean {
    return this.publishedAt === null && this.open?.status !== 'in_review';
  }

  /** Live with unsent changes: they can be thrown away and the live post stays. */
  get canDiscardChanges(): boolean {
    return this.isLive && this.open !== null && this.open.status !== 'in_review';
  }

  /** A saved draft (or changes) can be sent to a moderator from the list. */
  get canSubmit(): boolean {
    return (
      this.open !== null &&
      (this.open.status === 'draft' || this.open.status === 'changes_requested')
    );
  }

  static fromApi(data: unknown): MyPost | null {
    const body = record(data);
    if (!body) return null;
    const { id, slug, title, createdAt } = body;
    if (typeof id !== 'string' || typeof slug !== 'string') return null;
    const category = categoryFromApi(body.category);
    const live = record(body.live);
    const open = record(body.open);
    const rejected = record(body.rejected);
    const openStatus = open?.status;
    return new MyPost(
      id,
      slug,
      typeof title === 'string' ? title : '',
      category,
      live && typeof live.publishedAt === 'string' ? live.publishedAt : null,
      open &&
        (openStatus === 'draft' || openStatus === 'in_review' || openStatus === 'changes_requested')
        ? {
            number: typeof open.number === 'number' ? open.number : 1,
            status: openStatus,
            reason: text(open.statusReason),
            note: text(open.statusNote),
          }
        : null,
      rejected ? { reason: text(rejected.reason), note: text(rejected.note) } : null,
      typeof body.removedAt === 'string'
        ? { reason: text(body.removedReason), note: text(body.removedNote) }
        : null,
      typeof createdAt === 'string' ? createdAt : '',
      appealFromApi(body.appeal),
    );
  }
}

function appealFromApi(value: unknown): PostAppeal {
  const body = record(value);
  if (!body) return NO_APPEAL;
  const latest = record(body.appeal);
  const status = latest?.status;
  return {
    canAppeal: body.canAppeal === true,
    appeal:
      latest && (status === 'open' || status === 'reversed' || status === 'kept')
        ? { status, note: text(latest.note) }
        : null,
  };
}

/** What the editor writes and sends. */
export interface PostContent {
  category: CampusCategory;
  title: string;
  summary: string;
  body: PostBlock[];
}

/** One of the student's posts with the text to edit (GET /me/blog-posts/:id). */
export class MyPostDetail {
  constructor(
    readonly post: MyPost,
    readonly content: PostContent,
  ) {}

  static fromApi(data: unknown): MyPostDetail | null {
    const post = MyPost.fromApi(data);
    const content = record(record(data)?.content);
    if (!post || !content) return null;
    return new MyPostDetail(post, {
      category: categoryFromApi(content.category),
      title: typeof content.title === 'string' ? content.title : '',
      summary: typeof content.summary === 'string' ? content.summary : '',
      body: Array.isArray(content.body)
        ? content.body.map(blockFromApi).filter((b): b is PostBlock => b !== null)
        : [],
    });
  }
}

export type BlockKind = PostBlock['kind'];

/** A field of the editor that needs fixing. */
export type DraftField = 'title' | 'summary' | 'body';

/** A post being written: empty blocks are dropped and the limits checked before it is sent. */
export class PostDraft {
  constructor(readonly content: PostContent) {}

  static empty(category: CampusCategory = CAMPUS_CATEGORIES[0]): PostDraft {
    return new PostDraft({ category, title: '', summary: '', body: [{ kind: 'p', text: '' }] });
  }

  with(change: Partial<Omit<PostContent, 'body'>>): PostDraft {
    return new PostDraft({ ...this.content, ...change });
  }

  /** Adds an empty block at the end. */
  addBlock(kind: BlockKind): PostDraft {
    if (this.content.body.length >= POST_LIMITS.blocksMax) return this;
    const block: PostBlock = kind === 'steps' ? { kind, items: [''] } : { kind, text: '' };
    return this.withBody([...this.content.body, block]);
  }

  replaceBlock(index: number, block: PostBlock): PostDraft {
    return this.withBody(this.content.body.map((b, i) => (i === index ? block : b)));
  }

  /** Moves a block up (-1) or down (+1); the ends stay put. */
  moveBlock(index: number, by: -1 | 1): PostDraft {
    const to = index + by;
    if (to < 0 || to >= this.content.body.length) return this;
    const body = [...this.content.body];
    [body[index], body[to]] = [body[to], body[index]];
    return this.withBody(body);
  }

  removeBlock(index: number): PostDraft {
    return this.withBody(this.content.body.filter((_, i) => i !== index));
  }

  private withBody(body: PostBlock[]): PostDraft {
    return new PostDraft({ ...this.content, body });
  }

  /** The body without empty blocks or empty steps, trimmed. */
  get cleanBody(): PostBlock[] {
    const out: PostBlock[] = [];
    for (const block of this.content.body) {
      if (block.kind === 'steps') {
        const items = block.items.map((i) => i.trim()).filter(Boolean);
        if (items.length) out.push({ kind: 'steps', items });
      } else {
        const t = block.text.trim();
        if (t) out.push({ kind: block.kind, text: t });
      }
    }
    return out;
  }

  /** What is sent: trimmed, without empty blocks. */
  get sendable(): PostContent {
    return {
      category: this.content.category,
      title: this.content.title.trim(),
      summary: this.content.summary.trim(),
      body: this.cleanBody,
    };
  }

  /** Each field that breaks a limit, with words for the student; empty when it can be sent. */
  problems(): Partial<Record<DraftField, string>> {
    const L = POST_LIMITS;
    const found: Partial<Record<DraftField, string>> = {};
    const title = this.content.title.trim();
    const summary = this.content.summary.trim();
    if (title.length < L.titleMin || title.length > L.titleMax) {
      found.title = `Give it a title of ${L.titleMin} to ${L.titleMax} characters.`;
    }
    if (summary.length < L.summaryMin || summary.length > L.summaryMax) {
      found.summary = `Sum it up in ${L.summaryMin} to ${L.summaryMax} characters.`;
    }
    const body = this.cleanBody;
    if (body.length < L.blocksMin) {
      found.body = 'Write at least one paragraph.';
    } else if (body.length > L.blocksMax) {
      found.body = `A post has at most ${L.blocksMax} parts.`;
    } else {
      const tooLong = body.find((b) => blockTooLong(b));
      if (tooLong) found.body = blockLimitMessage(tooLong);
    }
    return found;
  }

  get canSend(): boolean {
    return Object.keys(this.problems()).length === 0;
  }
}

function blockTooLong(block: PostBlock): boolean {
  const L = POST_LIMITS;
  switch (block.kind) {
    case 'p':
      return block.text.length > L.paragraphMax;
    case 'h':
      return block.text.length > L.headingMax;
    case 'tip':
      return block.text.length > L.tipMax;
    case 'steps':
      return block.items.length > L.stepsMax || block.items.some((i) => i.length > L.stepMax);
  }
}

function blockLimitMessage(block: PostBlock): string {
  const L = POST_LIMITS;
  switch (block.kind) {
    case 'p':
      return `Split long paragraphs: each one fits ${L.paragraphMax} characters.`;
    case 'h':
      return `Keep headings under ${L.headingMax} characters.`;
    case 'tip':
      return `Keep tips under ${L.tipMax} characters.`;
    case 'steps':
      return `A list has at most ${L.stepsMax} steps of ${L.stepMax} characters each.`;
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function categoryFromApi(value: unknown): CampusCategory {
  const key = typeof value === 'string' ? value.toLowerCase() : '';
  return CAMPUS_CATEGORIES.find((c) => c.toLowerCase() === key) ?? CAMPUS_CATEGORIES[0];
}

function blockFromApi(value: unknown): PostBlock | null {
  const b = record(value);
  if (!b) return null;
  if ((b.kind === 'p' || b.kind === 'h' || b.kind === 'tip') && typeof b.text === 'string') {
    return { kind: b.kind, text: b.text };
  }
  if (b.kind === 'steps' && Array.isArray(b.items)) {
    return { kind: 'steps', items: b.items.filter((i): i is string => typeof i === 'string') };
  }
  return null;
}
