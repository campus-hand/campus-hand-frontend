import { appealMessageOk, MyPost, MyPostDetail, type PostContent } from './my-post';

/** Why a call about the student's own posts failed. */
export type MyPostsProblem =
  | 'signed_out'
  | 'confirm_account'
  | 'not_found'
  | 'in_review'
  | 'closed'
  | 'nothing_to_submit'
  | 'too_many_open'
  | 'nothing_to_appeal'
  | 'appeal_not_open_yet'
  | 'already_appealed'
  | 'appeal_closed'
  | 'too_many'
  | 'invalid'
  | 'network';

export type MyPostsResult<T> = { ok: true; value: T } | { ok: false; problem: MyPostsProblem };

/** The signed-in student's own posts: write, save, send to a moderator, delete. */
export interface MyPostsSource {
  list(): Promise<MyPostsResult<MyPost[]>>;
  get(id: string): Promise<MyPostsResult<MyPostDetail>>;
  /** A new post at the student's institution; submit sends it to a moderator straight away. */
  create(
    institutionSlug: string,
    content: PostContent,
    submit: boolean,
  ): Promise<MyPostsResult<MyPostDetail>>;
  update(id: string, content: PostContent, submit: boolean): Promise<MyPostsResult<MyPostDetail>>;
  submit(id: string): Promise<MyPostsResult<MyPostDetail>>;
  remove(id: string): Promise<MyPostsResult<null>>;
  /** Appeals the rejection or takedown once; staff answer and the answer is final. */
  appeal(id: string, message: string): Promise<MyPostsResult<null>>;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const CODES: Record<string, MyPostsProblem> = {
  CONFIRM_ACCOUNT: 'confirm_account',
  INSTITUTION_NOT_FOUND: 'not_found',
  POST_NOT_FOUND: 'not_found',
  IN_REVIEW: 'in_review',
  POST_REJECTED: 'closed',
  POST_REMOVED: 'closed',
  NOTHING_TO_SUBMIT: 'nothing_to_submit',
  TOO_MANY_OPEN: 'too_many_open',
  NOTHING_TO_APPEAL: 'nothing_to_appeal',
  APPEAL_NOT_OPEN_YET: 'appeal_not_open_yet',
  ALREADY_APPEALED: 'already_appealed',
  APPEAL_WINDOW_CLOSED: 'appeal_closed',
};

/** Reads an error answer: the API's code first, then the HTTP status. */
async function problemOf(response: Response): Promise<MyPostsProblem> {
  let code: unknown;
  try {
    const body = (await response.json()) as Record<string, unknown> | null;
    code = body?.code;
  } catch {
    code = undefined;
  }
  if (typeof code === 'string' && CODES[code]) return CODES[code];
  if (response.status === 401) return 'signed_out';
  if (response.status === 403) return 'confirm_account';
  if (response.status === 404) return 'not_found';
  if (response.status === 429) return 'too_many';
  if (response.status === 400) return 'invalid';
  return 'network';
}

function body(content: PostContent, submit: boolean) {
  return {
    category: content.category.toLowerCase(),
    title: content.title.trim(),
    summary: content.summary.trim(),
    body: content.body,
    ...(submit ? { submit: true } : {}),
  };
}

/** /me/blog-posts on the API, with the session cookie. */
export class ApiMyPostsSource implements MyPostsSource {
  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  private async call<T>(
    path: string,
    init: RequestInit,
    read: (data: unknown) => T | null,
  ): Promise<MyPostsResult<T>> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/blog-posts${path}`, {
        ...init,
        credentials: 'include',
        headers: {
          accept: 'application/json',
          ...(init.body ? { 'content-type': 'application/json' } : {}),
        },
      });
      if (!response.ok) return { ok: false, problem: await problemOf(response) };
      const data: unknown = response.status === 204 ? null : await response.json();
      const value = read(data);
      return value === null && response.status !== 204
        ? { ok: false, problem: 'network' }
        : { ok: true, value: value as T };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  list() {
    return this.call('', { method: 'GET' }, (data) => {
      const items = (data as { items?: unknown } | null)?.items;
      if (!Array.isArray(items)) return null;
      return items.map((i) => MyPost.fromApi(i)).filter((p): p is MyPost => p !== null);
    });
  }

  get(id: string) {
    return this.call(`/${encodeURIComponent(id)}`, { method: 'GET' }, MyPostDetail.fromApi);
  }

  create(institutionSlug: string, content: PostContent, submit: boolean) {
    return this.call(
      '',
      { method: 'POST', body: JSON.stringify({ institutionSlug, ...body(content, submit) }) },
      MyPostDetail.fromApi,
    );
  }

  update(id: string, content: PostContent, submit: boolean) {
    return this.call(
      `/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(body(content, submit)) },
      MyPostDetail.fromApi,
    );
  }

  submit(id: string) {
    return this.call(`/${encodeURIComponent(id)}/submit`, { method: 'POST' }, MyPostDetail.fromApi);
  }

  remove(id: string) {
    return this.call(`/${encodeURIComponent(id)}`, { method: 'DELETE' }, () => null);
  }

  async appeal(id: string, message: string): Promise<MyPostsResult<null>> {
    const sent = await this.call(
      `/${encodeURIComponent(id)}/appeal`,
      { method: 'POST', body: JSON.stringify({ message: message.trim() }) },
      (data) => (data ? true : null),
    );
    return sent.ok ? { ok: true, value: null } : sent;
  }
}

/**
 * Keeps posts in memory for the preview (nothing is saved between visits).
 * Sent posts wait "in review" forever, as no moderator works here.
 */
export class PreviewMyPostsSource implements MyPostsSource {
  private readonly posts = new Map<string, MyPostDetail>();
  private next = 1;

  constructor(seed: readonly MyPostDetail[] = []) {
    for (const d of seed) this.posts.set(d.post.id, d);
  }

  async list(): Promise<MyPostsResult<MyPost[]>> {
    const posts = [...this.posts.values()].map((d) => d.post);
    return { ok: true, value: posts.reverse() };
  }

  async get(id: string): Promise<MyPostsResult<MyPostDetail>> {
    const found = this.posts.get(id);
    return found ? { ok: true, value: found } : { ok: false, problem: 'not_found' };
  }

  async create(
    _institutionSlug: string,
    content: PostContent,
    submit: boolean,
  ): Promise<MyPostsResult<MyPostDetail>> {
    const id = `preview-${this.next++}`;
    return { ok: true, value: this.save(id, `my-post-${id}`, null, content, submit) };
  }

  async update(
    id: string,
    content: PostContent,
    submit: boolean,
  ): Promise<MyPostsResult<MyPostDetail>> {
    const found = this.posts.get(id);
    if (!found) return { ok: false, problem: 'not_found' };
    if (found.post.open?.status === 'in_review') return { ok: false, problem: 'in_review' };
    if (found.post.removed || found.post.rejected) return { ok: false, problem: 'closed' };
    return {
      ok: true,
      value: this.save(id, found.post.slug, found.post.publishedAt, content, submit),
    };
  }

  async submit(id: string): Promise<MyPostsResult<MyPostDetail>> {
    const found = this.posts.get(id);
    if (!found) return { ok: false, problem: 'not_found' };
    if (!found.post.canSubmit) return { ok: false, problem: 'nothing_to_submit' };
    return {
      ok: true,
      value: this.save(id, found.post.slug, found.post.publishedAt, found.content, true),
    };
  }

  /** Like the API: once, while the post can be appealed; the preview never answers. */
  async appeal(id: string, message: string): Promise<MyPostsResult<null>> {
    const found = this.posts.get(id);
    if (!found) return { ok: false, problem: 'not_found' };
    if (!found.post.appeal.canAppeal) return { ok: false, problem: 'nothing_to_appeal' };
    if (!appealMessageOk(message)) return { ok: false, problem: 'invalid' };
    const post = found.post.withAppeal({
      canAppeal: false,
      appeal: { status: 'open', note: null },
    });
    this.posts.set(id, new MyPostDetail(post, found.content));
    return { ok: true, value: null };
  }

  /** Like the API: drops the open version; a never-live post goes with it. */
  async remove(id: string): Promise<MyPostsResult<null>> {
    const found = this.posts.get(id);
    if (!found) return { ok: false, problem: 'not_found' };
    const { post } = found;
    if (post.open?.status === 'in_review') return { ok: false, problem: 'in_review' };
    if (post.publishedAt === null) {
      this.posts.delete(id);
    } else {
      const kept = new MyPost(
        post.id,
        post.slug,
        post.title,
        post.category,
        post.publishedAt,
        null,
        post.rejected,
        post.removed,
        post.createdAt,
      );
      this.posts.set(id, new MyPostDetail(kept, found.content));
    }
    return { ok: true, value: null };
  }

  private save(
    id: string,
    slug: string,
    publishedAt: string | null,
    content: PostContent,
    submit: boolean,
  ): MyPostDetail {
    const post = new MyPost(
      id,
      slug,
      content.title.trim(),
      content.category,
      publishedAt,
      { number: 1, status: submit ? 'in_review' : 'draft', reason: null, note: null },
      null,
      null,
      new Date().toISOString(),
    );
    const detail = new MyPostDetail(post, content);
    this.posts.set(id, detail);
    return detail;
  }
}

export interface MyPostsEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  appEnv?: string;
  apiUrl?: string;
}

let preview: PreviewMyPostsSource | null = null;

/** Same rule as sign-in: the API in production or with NEXT_PUBLIC_AUTH_MODE=api, else the preview. */
export function createMyPostsSource(
  env: MyPostsEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): MyPostsSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (useApi) return new ApiMyPostsSource(env.apiUrl ?? 'http://localhost:4000');
  // One preview store per tab, so a saved draft shows on My posts.
  preview ??= new PreviewMyPostsSource();
  return preview;
}
