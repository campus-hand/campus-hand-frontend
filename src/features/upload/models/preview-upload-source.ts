import { DeviceClaimStore } from './device-claim';
import {
  type AppealResult,
  type ClaimResult,
  isReadingListEntry,
  type MyUpload,
  type SendResult,
  type UploaderMode,
  type UploadNameCard,
  type UploadSource,
  type UploadValues,
} from './upload';

/**
 * Click-through stand-in for the upload API: the file never leaves the
 * browser and progress is simulated. Visitors get a sample claim code.
 * TODO(content): sample uploads.
 */
export class PreviewUploadSource implements UploadSource {
  readonly mode = 'preview' as const;
  static readonly SAMPLE_CODE = 'K7QM-3XPA';

  constructor(
    private readonly stepMs = 120,
    private readonly steps = 10,
    private readonly claims: DeviceClaimStore = new DeviceClaimStore(null),
  ) {}

  private wait(ms: number) {
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  async send(
    values: UploadValues,
    mode: UploaderMode,
    file: Blob | null,
    onProgress: (share: number) => void,
  ): Promise<SendResult> {
    if (file) {
      for (let i = 0; i <= this.steps; i++) {
        await this.wait(this.stepMs);
        onProgress(i / this.steps);
      }
    }
    await this.wait(this.stepMs * 3);
    const prefix = isReadingListEntry(values) ? 'RL' : 'UP';
    let claimCode: string | null = null;
    if (mode === 'guest') {
      const claim = this.claims.current() ?? {
        token: 'preview-claim-token',
        code: PreviewUploadSource.SAMPLE_CODE,
      };
      this.claims.save(claim);
      claimCode = claim.code;
    }
    return {
      ok: true,
      reference: `${prefix}-${mode === 'guest' ? 'G' : 'M'}${Date.now() % 100000}`,
      claimCode,
    };
  }

  /** The preview student (TODO(content): sample only). */
  async nameCard(): Promise<UploadNameCard> {
    return {
      name: 'Sarah N.',
      programme: 'Bachelor of Science in Computer Science',
      yearOfStudy: 2,
      showName: false,
    };
  }

  async myUploads(): Promise<MyUpload[]> {
    return [
      {
        id: 'u1',
        title: 'Tree traversals cheat sheet',
        detail: 'CSC 2100, 214 views',
        status: 'live',
      },
      {
        id: 'u2',
        title: 'Deadlocks summary',
        detail: 'CSC 2104, sent yesterday',
        status: 'review',
      },
      {
        id: 'u3',
        title: 'Normalisation exercises',
        detail: 'CSC 2110',
        status: 'changes',
        moderatorNote: 'Page 3 is blurry, please retake the photo.',
      },
      {
        id: 'u4',
        title: 'Recursion past paper answers',
        detail: 'CSC 1102, sent 2 days ago',
        status: 'rejected',
        moderatorNote: 'This repeats an upload that is already live.',
        canAppeal: true,
      },
    ];
  }

  async appeal(uploadId: string, message: string): Promise<AppealResult> {
    await this.wait(this.stepMs);
    return uploadId && message ? { ok: true } : { ok: false, problem: 'not_found' };
  }

  async claim(by: { token?: string; code?: string }): Promise<ClaimResult> {
    await this.wait(this.stepMs);
    if (by.token) return { ok: true, claimed: 1 };
    return by.code === PreviewUploadSource.SAMPLE_CODE
      ? { ok: true, claimed: 2 }
      : { ok: false, problem: 'not_found' };
  }
}
