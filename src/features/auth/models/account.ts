import type { PreferenceStorage } from '@/features/theme/theme-store';

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

/** The signed-in person, as the API's GET /me describes them. */
export class Account {
  constructor(
    readonly id: string,
    readonly name: string,
    readonly email: string,
    readonly emailVerified: boolean,
    /** "+2567XXXXXXXX", only once proven with an SMS code. */
    readonly phoneNumber: string | null = null,
    /** When their paid Pro ends (null: no Pro now). */
    readonly proUntil: Date | null = null,
  ) {}

  /**
   * True when the person signed in without confirming their email (they
   * confirmed their phone by SMS instead), so the app asks them to confirm it.
   */
  get needsEmailConfirmation(): boolean {
    return !this.emailVerified && this.email.length > 0;
  }

  /** True while their Pro runs. */
  hasProAt(now: Date): boolean {
    return this.proUntil !== null && this.proUntil.getTime() > now.getTime();
  }

  /** Reads a /me body; null when it isn't one (so a bad answer never nags anyone). */
  static fromApi(data: unknown): Account | null {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const body = data as Record<string, unknown>;
    if (
      typeof body.id !== 'string' ||
      typeof body.email !== 'string' ||
      typeof body.emailVerified !== 'boolean'
    ) {
      return null;
    }
    const proUntil = typeof body.proUntil === 'string' ? new Date(body.proUntil) : null;
    return new Account(
      body.id,
      typeof body.name === 'string' ? body.name : '',
      body.email,
      body.emailVerified,
      typeof body.phoneNumber === 'string' ? body.phoneNumber : null,
      proUntil && !Number.isNaN(proUntil.getTime()) ? proUntil : null,
    );
  }
}

/** Who is signed in on this browser. */
export interface AccountSource {
  /** The signed-in account, or null when nobody is signed in (or the API can't say). */
  current(): Promise<Account | null>;
}

/** GET {API}/me with the session cookie. 401 means signed out. */
export class ApiAccountSource implements AccountSource {
  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async current(): Promise<Account | null> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
      if (!response.ok) return null;
      return Account.fromApi(await response.json());
    } catch {
      return null;
    }
  }
}

/** What the click-through preview remembers about the person who just signed up. */
export interface PreviewAccountState {
  email: string;
  emailVerified: boolean;
  phone?: string;
}

/**
 * The preview's stand-in for a session cookie, in sessionStorage, so the
 * staging preview can show screens that depend on who is signed in (like the
 * "confirm your email" nudge after confirming by SMS). Never used with the API.
 */
export class PreviewSession {
  static readonly KEY = 'ch-preview-session';

  constructor(private readonly storage: PreferenceStorage | null) {}

  read(): PreviewAccountState | null {
    let raw: string | null = null;
    try {
      raw = this.storage?.getItem(PreviewSession.KEY) ?? null;
    } catch {
      return null;
    }
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as Partial<PreviewAccountState> | null;
      if (!value || typeof value.email !== 'string' || typeof value.emailVerified !== 'boolean') {
        return null;
      }
      return {
        email: value.email,
        emailVerified: value.emailVerified,
        ...(typeof value.phone === 'string' ? { phone: value.phone } : {}),
      };
    } catch {
      return null;
    }
  }

  save(state: PreviewAccountState): void {
    try {
      this.storage?.setItem(PreviewSession.KEY, JSON.stringify(state));
    } catch {
      // Storage blocked: the preview just forgets.
    }
  }

  static forBrowser(): PreviewSession {
    if (typeof window === 'undefined') return new PreviewSession(null);
    try {
      return new PreviewSession(window.sessionStorage);
    } catch {
      return new PreviewSession(null);
    }
  }
}

/** The preview's signed-in person, from what the preview sign-up remembered. */
export class PreviewAccountSource implements AccountSource {
  constructor(private readonly session: PreviewSession) {}

  async current(): Promise<Account | null> {
    const state = this.session.read();
    if (!state) return null;
    return new Account('preview', '', state.email, state.emailVerified, state.phone ?? null);
  }
}

export interface AccountSourceEnv {
  /** NEXT_PUBLIC_AUTH_MODE: "api" or "preview". */
  mode?: string;
  /** NEXT_PUBLIC_APP_ENV: "production", "staging", … */
  appEnv?: string;
  apiUrl?: string;
}

/** Same rule as createAuthClient: production and NEXT_PUBLIC_AUTH_MODE=api use the API. */
export function createAccountSource(
  env: AccountSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): AccountSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return new PreviewAccountSource(PreviewSession.forBrowser());
  return new ApiAccountSource(env.apiUrl ?? 'http://localhost:4000');
}
