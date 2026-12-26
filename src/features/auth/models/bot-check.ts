/**
 * Proves a request comes from a person, for the sign-in routes a bot could
 * abuse (sign up, log in, anything that sends an email or SMS). The API
 * checks the token only once its Turnstile secret is set.
 */
export interface BotCheck {
  /** True when guarded requests must carry a token (a real check is on). */
  readonly required: boolean;
  /**
   * A single-use token: the one already fetched, or a new one (waits for it).
   * Undefined when there is no check, or Cloudflare gave none after a retry.
   */
  token(): Promise<string | undefined>;
  /** Starts fetching a token now, so it is ready before the person submits. */
  prepare(): void;
  /** True while a token is being fetched (forms show "Checking…"). */
  isChecking(): boolean;
  /** Called whenever isChecking() may have changed. */
  subscribe(listener: () => void): () => void;
}

/** No bot check (local, tests, or before the site key is set). */
export const noBotCheck: BotCheck = {
  required: false,
  token: () => Promise.resolve(undefined),
  prepare: () => {},
  isChecking: () => false,
  subscribe: () => () => {},
};

/** The parts of Cloudflare's Turnstile script this uses. */
export interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      execution: 'execute';
      appearance: 'interaction-only';
      callback: (token: string) => void;
      'error-callback': () => void;
      'expired-callback': () => void;
      'refresh-expired': 'never';
    },
  ): string | undefined;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
}

type Loader = () => Promise<TurnstileApi>;

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Loads Cloudflare's script once per page. */
function loadTurnstile(): Promise<TurnstileApi> {
  const existing = (window as { turnstile?: TurnstileApi }).turnstile;
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const api = (window as { turnstile?: TurnstileApi }).turnstile;
      if (api) resolve(api);
      else reject(new Error('Turnstile did not load'));
    };
    script.onerror = () => reject(new Error('Turnstile did not load'));
    document.head.append(script);
  });
}

/**
 * Cloudflare Turnstile, invisible unless Cloudflare wants the person to tick
 * a box: then the widget shows in the page's `#bot-check` slot (see
 * AuthLayout). Forms call prepare() when they open, so a token is waiting by
 * the time the person submits. Tokens work once: a request takes the held
 * token and the next one comes from a reset widget. A run that fails, times
 * out or expires is reset and tried once more before giving up.
 */
export class TurnstileBotCheck implements BotCheck {
  static readonly SLOT_ID = 'bot-check';
  /** Give up on one run after this long (then reset and try once more). */
  static readonly TIMEOUT_MS = 30_000;

  readonly required = true;

  private widget: Promise<{ api: TurnstileApi; id: string }> | null = null;
  /** The widget ran since its last reset, so it needs a reset before running again. */
  private used = false;
  private waiting: ((token: string | undefined) => void) | null = null;
  /** A token Cloudflare gave that no request has used yet. */
  private held: string | undefined;
  private fetching: Promise<string | undefined> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly siteKey: string,
    private readonly load: Loader = loadTurnstile,
  ) {}

  prepare(): void {
    if (this.held === undefined && !this.fetching) void this.fetch();
  }

  isChecking = (): boolean => this.fetching !== null;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async token(): Promise<string | undefined> {
    const token = this.held ?? (await (this.fetching ?? this.fetch()));
    if (this.held === token) this.held = undefined;
    return token;
  }

  private fetch(): Promise<string | undefined> {
    const run = this.attempt().then((token) => token ?? this.attempt());
    this.fetching = run;
    this.emit();
    void run.then((token) => {
      if (this.fetching !== run) return;
      this.fetching = null;
      this.held = token;
      this.emit();
    });
    return run;
  }

  private async attempt(): Promise<string | undefined> {
    try {
      const { api, id } = await this.ready();
      // A fresh widget runs as it is; one that ran before must be reset first.
      if (this.used) api.reset(id);
      this.used = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const token = new Promise<string | undefined>((resolve) => {
        this.waiting = resolve;
        timer = setTimeout(() => {
          if (this.waiting === resolve) this.settle(undefined);
        }, TurnstileBotCheck.TIMEOUT_MS);
      });
      api.execute(id);
      const result = await token;
      clearTimeout(timer);
      return result;
    } catch {
      this.widget = null; // try loading again next time
      this.used = false;
      return undefined;
    }
  }

  private settle(token: string | undefined): void {
    const resolve = this.waiting;
    this.waiting = null;
    resolve?.(token);
  }

  /** A token ran out: during a run, retry; if it was held unused, fetch a fresh one. */
  private expired(): void {
    if (this.waiting) {
      this.settle(undefined);
      return;
    }
    if (this.held === undefined) return;
    this.held = undefined;
    this.prepare();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private ready(): Promise<{ api: TurnstileApi; id: string }> {
    this.widget ??= this.load().then((api) => {
      const id = api.render(TurnstileBotCheck.slot(), {
        sitekey: this.siteKey,
        execution: 'execute',
        appearance: 'interaction-only',
        callback: (token) => this.settle(token),
        'error-callback': () => this.settle(undefined),
        'expired-callback': () => this.expired(),
        'refresh-expired': 'never', // expired() fetches the next one itself
      });
      if (!id) throw new Error('Turnstile did not render');
      return { api, id };
    });
    return this.widget;
  }

  /** The slot on the page, or one added at the end of the page. */
  private static slot(): HTMLElement {
    const found = document.getElementById(TurnstileBotCheck.SLOT_ID);
    if (found) return found;
    const div = document.createElement('div');
    div.id = TurnstileBotCheck.SLOT_ID;
    document.body.append(div);
    return div;
  }
}
