/**
 * Proves a request comes from a person, for the sign-in routes a bot could
 * abuse (sign up, log in, anything that sends an email or SMS). The API
 * checks the token only once its Turnstile secret is set.
 */
export interface BotCheck {
  /** A fresh, single-use token, or undefined when there is no check. */
  token(): Promise<string | undefined>;
}

/** No bot check (local, tests, or before the site key is set). */
export const noBotCheck: BotCheck = { token: () => Promise.resolve(undefined) };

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
 * AuthLayout). Each request gets a new token, since tokens work once.
 */
export class TurnstileBotCheck implements BotCheck {
  static readonly SLOT_ID = 'bot-check';
  /** Give up after this long and let the API answer (it refuses without a token). */
  static readonly TIMEOUT_MS = 30_000;

  private widget: Promise<{ api: TurnstileApi; id: string }> | null = null;
  private waiting: ((token: string | undefined) => void) | null = null;

  constructor(
    private readonly siteKey: string,
    private readonly load: Loader = loadTurnstile,
  ) {}

  async token(): Promise<string | undefined> {
    try {
      const { api, id } = await this.ready();
      api.reset(id);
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
      return undefined;
    }
  }

  private settle(token: string | undefined): void {
    const resolve = this.waiting;
    this.waiting = null;
    resolve?.(token);
  }

  private ready(): Promise<{ api: TurnstileApi; id: string }> {
    this.widget ??= this.load().then((api) => {
      const id = api.render(TurnstileBotCheck.slot(), {
        sitekey: this.siteKey,
        execution: 'execute',
        appearance: 'interaction-only',
        callback: (token) => this.settle(token),
        'error-callback': () => this.settle(undefined),
        'expired-callback': () => this.settle(undefined),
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
