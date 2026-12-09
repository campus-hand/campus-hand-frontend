import type { DeviceClaim, UploadSource } from './upload';

/** The parts of localStorage this uses (faked in tests). */
export interface ClaimStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The claim a visitor's uploads sit under on this device. The token goes
 * back with every later visitor upload and once the person is signed in;
 * the code is what they write down to claim on another device. Storage can
 * be missing or full (private browsing), so every call is safe.
 */
export class DeviceClaimStore {
  static readonly KEY = 'ch-upload-claim';

  constructor(private readonly storage: ClaimStorage | null) {}

  /** This browser's store (none while rendering on the server). */
  static forBrowser(): DeviceClaimStore {
    if (typeof window === 'undefined') return new DeviceClaimStore(null);
    try {
      return new DeviceClaimStore(window.localStorage);
    } catch {
      return new DeviceClaimStore(null);
    }
  }

  current(): DeviceClaim | null {
    try {
      const raw = this.storage?.getItem(DeviceClaimStore.KEY);
      if (!raw) return null;
      const data = JSON.parse(raw) as Partial<DeviceClaim> | null;
      return typeof data?.token === 'string' && typeof data.code === 'string'
        ? { token: data.token, code: data.code }
        : null;
    } catch {
      return null;
    }
  }

  save(claim: DeviceClaim): void {
    try {
      this.storage?.setItem(DeviceClaimStore.KEY, JSON.stringify(claim));
    } catch {
      // Nothing to do: the visitor still sees the code on screen.
    }
  }

  clear(): void {
    try {
      this.storage?.removeItem(DeviceClaimStore.KEY);
    } catch {
      // Ignore.
    }
  }

  /**
   * Once someone is signed in on this device: moves the uploads under this
   * device's claim into their account. Resolves with how many moved, or null
   * when there was nothing to move or it should be tried again later (signed
   * out, offline). A claim that is gone (claimed by someone else) is forgotten.
   */
  async moveInto(source: Pick<UploadSource, 'claim'>): Promise<number | null> {
    const claim = this.current();
    if (!claim) return null;
    const result = await source.claim({ token: claim.token });
    if (result.ok || result.problem === 'not_found') this.clear();
    return result.ok ? result.claimed : null;
  }
}
