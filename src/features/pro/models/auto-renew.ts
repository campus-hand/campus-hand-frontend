import type { PreferenceStorage } from '@/features/theme/theme-store';
import { type Plan, PlanCatalog } from './plan';

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

/** A card set to renew Pro by itself (one card series at the partner). */
export class RenewingPlan {
  constructor(
    /** The series' first payment id. */
    readonly id: string,
    readonly planCode: string,
    readonly planName: string,
    readonly startedAt: Date,
  ) {}

  /** Reads one of GET /billing/auto-renew's items; null when it isn't one. */
  static fromApi(data: unknown): RenewingPlan | null {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const body = data as Record<string, unknown>;
    const plan = (body.plan ?? {}) as Record<string, unknown>;
    if (typeof body.id !== 'string') return null;
    const startedAt = typeof body.startedAt === 'string' ? new Date(body.startedAt) : null;
    return new RenewingPlan(
      body.id,
      typeof plan.code === 'string' ? plan.code : '',
      typeof plan.name === 'string' ? plan.name : '',
      startedAt && !Number.isNaN(startedAt.getTime()) ? startedAt : new Date(0),
    );
  }

  /** "Pro, 1 month", from our plans when it is one of them. */
  title(catalog: PlanCatalog): string {
    return catalog.fromApiCode(this.planCode)?.title ?? (this.planName || 'Pro');
  }
}

export type AutoRenewError = 'signed_out' | 'network';

export type AutoRenewLookup =
  | { readonly ok: true; readonly renewing: readonly RenewingPlan[] }
  | { readonly ok: false; readonly error: AutoRenewError };

export type AutoRenewStop =
  | { readonly ok: true; readonly stopped: number }
  | { readonly ok: false; readonly error: AutoRenewError };

/**
 * Card renewal of Pro: whether a card renews it, and turning that off. Pro
 * already paid for stays when it is turned off.
 */
export interface AutoRenewSource {
  readonly mode: 'api' | 'preview';
  renewing(): Promise<AutoRenewLookup>;
  stop(): Promise<AutoRenewStop>;
}

/**
 * GET /billing/auto-renew and POST /billing/auto-renew/stop (campus-hand-backend
 * src/billing/billing.controller.ts), with the session cookie.
 */
export class ApiAutoRenewSource implements AutoRenewSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
  ) {}

  async renewing(): Promise<AutoRenewLookup> {
    const body = await this.call('GET', '/billing/auto-renew');
    if (!body.ok) return body;
    const items = (body.data as { items?: unknown } | null)?.items;
    if (!Array.isArray(items)) return { ok: false, error: 'network' };
    const renewing = items.map(RenewingPlan.fromApi).filter((r) => r !== null);
    return { ok: true, renewing };
  }

  async stop(): Promise<AutoRenewStop> {
    const body = await this.call('POST', '/billing/auto-renew/stop');
    if (!body.ok) return body;
    const stopped = (body.data as { stopped?: unknown } | null)?.stopped;
    return typeof stopped === 'number' ? { ok: true, stopped } : { ok: false, error: 'network' };
  }

  private async call(
    method: 'GET' | 'POST',
    path: string,
  ): Promise<{ ok: true; data: unknown } | { ok: false; error: AutoRenewError }> {
    try {
      const response = await this.fetcher(`${this.apiUrl}${path}`, {
        method,
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
      if (response.status === 401) return { ok: false, error: 'signed_out' };
      if (!response.ok) return { ok: false, error: 'network' };
      return { ok: true, data: await response.json().catch(() => null) };
    } catch {
      return { ok: false, error: 'network' };
    }
  }
}

interface PreviewRenewal {
  planId: string;
  startedAt: number;
}

/**
 * The preview's stand-in, in sessionStorage: a preview card payment that asked
 * to renew is remembered here, so Settings can show and turn it off. Nothing
 * leaves the browser.
 */
export class PreviewAutoRenewSource implements AutoRenewSource {
  static readonly KEY = 'ch-preview-renewing';
  readonly mode = 'preview' as const;

  constructor(
    private readonly storage: PreferenceStorage | null,
    private readonly catalog = new PlanCatalog(),
  ) {}

  /** Called by the preview checkout when a card payment asks to renew. */
  remember(plan: Plan, startedAt: number): void {
    const kept = this.read().filter((r) => r.planId !== plan.id);
    this.write([{ planId: plan.id, startedAt }, ...kept]);
  }

  async renewing(): Promise<AutoRenewLookup> {
    return {
      ok: true,
      renewing: this.read().map((r) => {
        const plan = this.catalog.find(r.planId);
        return new RenewingPlan(
          `preview-${r.planId}-${r.startedAt}`,
          plan.apiCode,
          plan.title,
          new Date(r.startedAt),
        );
      }),
    };
  }

  async stop(): Promise<AutoRenewStop> {
    const stopped = this.read().length;
    this.write([]);
    return { ok: true, stopped };
  }

  private read(): PreviewRenewal[] {
    try {
      const raw = this.storage?.getItem(PreviewAutoRenewSource.KEY);
      const value: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(value)) return [];
      return value.filter(
        (r): r is PreviewRenewal =>
          typeof r?.planId === 'string' && typeof r?.startedAt === 'number',
      );
    } catch {
      return [];
    }
  }

  private write(value: PreviewRenewal[]): void {
    try {
      this.storage?.setItem(PreviewAutoRenewSource.KEY, JSON.stringify(value));
    } catch {
      // Storage blocked: the preview just forgets.
    }
  }

  static forBrowser(): PreviewAutoRenewSource {
    if (typeof window === 'undefined') return new PreviewAutoRenewSource(null);
    try {
      return new PreviewAutoRenewSource(window.sessionStorage);
    } catch {
      return new PreviewAutoRenewSource(null);
    }
  }
}

export interface AutoRenewSourceEnv {
  mode?: string;
  appEnv?: string;
  apiUrl?: string;
}

/** Same rule as checkout: production and NEXT_PUBLIC_AUTH_MODE=api use the API. */
export function createAutoRenewSource(
  env: AutoRenewSourceEnv = {
    mode: process.env.NEXT_PUBLIC_AUTH_MODE,
    appEnv: process.env.NEXT_PUBLIC_APP_ENV,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
  },
): AutoRenewSource {
  const useApi = env.appEnv === 'production' || env.mode === 'api';
  if (!useApi) return PreviewAutoRenewSource.forBrowser();
  return new ApiAutoRenewSource(env.apiUrl ?? 'http://localhost:4000');
}

let defaultSource: AutoRenewSource | null = null;

/** One auto-renew source for the app (the API or the preview, from the env). */
export function defaultAutoRenewSource(): AutoRenewSource {
  defaultSource ??= createAutoRenewSource();
  return defaultSource;
}
