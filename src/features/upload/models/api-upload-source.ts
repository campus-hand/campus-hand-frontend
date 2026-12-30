import type { BotCheck } from '@/features/auth/models/bot-check';
import { noBotCheck } from '@/features/auth/models/bot-check';
import { DeviceClaimStore } from './device-claim';
import {
  type AppealResult,
  type ClaimResult,
  type MyUpload,
  type SendProblem,
  type SendResult,
  type UploaderMode,
  type UploadErrors,
  type UploadKind,
  type UploadNameCard,
  type UploadSource,
  type UploadStatus,
  type UploadValues,
  EXAM_SITTINGS,
  isReadingListEntry,
} from './upload';

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

/** PUTs the file straight to storage; resolves true once it has arrived. */
export type FilePut = (
  url: string,
  headers: Record<string, string>,
  body: Blob,
  onProgress: (share: number) => void,
) => Promise<boolean>;

/** fetch can't report upload progress, so the PUT uses XMLHttpRequest. */
export const xhrPut: FilePut = (url, headers, body, onProgress) =>
  new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.onabort = () => resolve(false);
    xhr.send(body);
  });

const API_KIND: Record<UploadKind, string> = {
  lecture: 'lecture_notes',
  daily: 'daily_notes',
  paper: 'past_paper',
  tutorial: 'tutorial',
  book: 'book',
  other: 'other',
};

const API_SITTING: Record<(typeof EXAM_SITTINGS)[number], string> = {
  'Final exam': 'final',
  'Supplementary exam': 'supplementary',
  'Mid-semester test': 'mid_semester',
};

/** API field paths to the form's field ids. */
const FORM_FIELD: Record<string, string> = {
  programmeId: 'programme',
  courseUnitId: 'courseUnit',
  topicId: 'courseUnit',
  kind: 'kind',
  title: 'title',
  description: 'description',
  examYear: 'examYear',
  examSitting: 'examSitting',
  rightsConfirmed: 'rights',
  file: 'file',
  'book.authors': 'bookAuthors',
  'book.editionYear': 'bookEdition',
  'book.isbn': 'bookIsbn',
  'book.places': 'bookPlaces',
  'guest.contact': 'guestContact',
};

const STATUS: Record<string, UploadStatus> = {
  live: 'live',
  in_review: 'review',
  changes_requested: 'changes',
  rejected: 'rejected',
  removed: 'removed',
  refused: 'refused',
  awaiting_file: 'sending',
  expired: 'expired',
};

/** What went wrong with a refused file, in words (the API sends a code). */
const CHECK_NOTE: Record<string, string> = {
  FILE_TYPE_MISMATCH: 'The file is not the type its name says. Upload it again.',
  FILE_SIZE_MISMATCH: 'Only part of the file arrived. Upload it again.',
};

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** The form's values as the body of POST /uploads. */
export function uploadBody(values: UploadValues, mode: UploaderMode, file: Blob | null) {
  const p = values.placement;
  const listing = isReadingListEntry(values);
  const body: Record<string, unknown> = {
    programmeId: p.programmeId,
    courseUnitId: p.courseUnitId,
    kind: values.kind ? API_KIND[values.kind] : undefined,
    title: (listing ? values.book.title : values.title).trim(),
  };
  if (p.topicId) body.topicId = p.topicId;
  if (values.description.trim()) body.description = values.description.trim();
  if (values.kind === 'paper') {
    body.examYear = Number(values.examYear);
    body.examSitting = API_SITTING[values.examSitting as keyof typeof API_SITTING];
  }
  if (!listing && file && values.file) {
    body.file = { name: values.file.name, sizeBytes: values.file.sizeBytes };
    body.rightsConfirmed = values.rightsConfirmed;
  }
  if (listing) {
    const b = values.book;
    body.book = {
      authors: b.authors.trim(),
      editionYear: b.editionYear.trim(),
      places: b.places,
      ...(b.isbn.trim() ? { isbn: b.isbn.trim() } : {}),
      ...(b.shelf.trim() ? { shelf: b.shelf.trim() } : {}),
      ...(b.whyItHelps.trim() ? { whyItHelps: b.whyItHelps.trim() } : {}),
    };
  }
  if (mode === 'member') body.showName = values.showName;
  if (mode === 'guest') {
    const name = values.guestName.trim();
    const contact = values.guestContact.trim();
    if (name || contact) {
      body.guest = { ...(name ? { name } : {}), ...(contact ? { contact } : {}) };
    }
  }
  return body;
}

/** GET /me/upload-name as the form uses it; null when it is not that shape. */
export function uploadNameCardFromApi(data: unknown): UploadNameCard | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  return {
    name: typeof d.name === 'string' ? d.name : null,
    programme: typeof d.programme === 'string' ? d.programme : null,
    yearOfStudy: typeof d.yearOfStudy === 'number' ? d.yearOfStudy : null,
    showName: d.showName === true,
  };
}

/** An upload from GET /me/uploads, as Your uploads lists it. */
export function myUploadFromApi(data: unknown): MyUpload | null {
  if (!data || typeof data !== 'object') return null;
  const u = data as Record<string, unknown>;
  const unit = u.courseUnit as { code?: unknown } | undefined;
  if (typeof u.id !== 'string' || typeof u.title !== 'string') return null;
  const status = STATUS[String(u.status)] ?? 'review';
  const code = typeof unit?.code === 'string' ? unit.code : '';
  const created = typeof u.createdAt === 'string' ? new Date(u.createdAt) : null;
  const when = created && !Number.isNaN(created.getTime()) ? `sent ${DAY.format(created)}` : null;
  const note =
    typeof u.statusNote === 'string' && u.statusNote
      ? u.statusNote
      : status === 'refused'
        ? (CHECK_NOTE[String(u.statusReason)] ?? 'The file did not pass the checks.')
        : status === 'expired'
          ? 'The file never arrived. Upload it again.'
          : undefined;
  return {
    id: u.id,
    title: u.title,
    detail: [code, when].filter(Boolean).join(', '),
    status,
    ...(note ? { moderatorNote: note } : {}),
    ...(u.canAppeal === true ? { canAppeal: true } : {}),
    ...appealFromApi(u.appeal),
  };
}

const APPEAL_STATUSES = ['open', 'reversed', 'kept'] as const;

function appealFromApi(data: unknown): { appeal?: MyUpload['appeal'] } {
  if (!data || typeof data !== 'object') return {};
  const a = data as { status?: unknown; note?: unknown };
  const status = APPEAL_STATUSES.find((s) => s === a.status);
  if (!status) return {};
  const note = typeof a.note === 'string' && a.note ? a.note : undefined;
  return { appeal: note ? { status, note } : { status } };
}

function problemFor(status: number, code: unknown): SendProblem {
  if (status === 403 && code === 'BOT_CHECK_FAILED') return 'bot_check';
  if (status === 401) return 'signed_out';
  if (status === 429) return 'too_many';
  if (status === 503) return 'uploads_off';
  if (status === 502 || status === 504) return 'storage';
  if (status === 410) return 'expired';
  if (status === 422) return 'file_mismatch';
  if (status === 400) return 'invalid';
  return 'network';
}

/** 400 answers as the form's per-field messages. */
function fieldErrors(data: Record<string, unknown> | null): UploadErrors {
  const errors: UploadErrors = {};
  const list = Array.isArray(data?.errors) ? (data.errors as unknown[]) : [];
  for (const item of list) {
    const e = item as { field?: unknown; message?: unknown };
    if (typeof e.field !== 'string' || typeof e.message !== 'string') continue;
    const field = FORM_FIELD[e.field] ?? FORM_FIELD[e.field.split('.')[0] ?? ''] ?? 'title';
    errors[field] ??= e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.';
  }
  const code = data?.code;
  if (code === 'PLACEMENT_NOT_FOUND') {
    errors.courseUnit = 'That course unit is not in this programme any more. Choose it again.';
  } else if (code === 'FILE_TYPE_NOT_ALLOWED') {
    errors.file = 'Choose a PDF, Word or PowerPoint file, or a photo (JPG or PNG).';
  } else if (code === 'FILE_TOO_LARGE') {
    errors.file = 'This file is over 25 MB. Choose a smaller file.';
  }
  return errors;
}

/** What POST /uploads answers. */
interface Started {
  upload?: { id?: unknown };
  file?: { uploadUrl?: unknown; headers?: unknown } | null;
  uploadToken?: unknown;
  claim?: { token?: unknown; code?: unknown } | null;
}

/**
 * Uploads through the Campus Hand API (campus-hand-backend
 * src/content/uploads.controller.ts): the details first, then the file
 * straight to storage with a signed link, then "finished" so the API checks
 * it. Visitors pass the bot check and keep a claim on this device.
 */
export class ApiUploadSource implements UploadSource {
  readonly mode = 'api' as const;

  constructor(
    private readonly apiUrl: string,
    readonly botCheck: BotCheck = noBotCheck,
    private readonly claims: DeviceClaimStore = DeviceClaimStore.forBrowser(),
    private readonly fetcher: Fetcher = (input, init) => fetch(input, init),
    private readonly put: FilePut = xhrPut,
  ) {}

  async send(
    values: UploadValues,
    mode: UploaderMode,
    file: Blob | null,
    onProgress: (share: number) => void,
  ): Promise<SendResult> {
    const begun = await this.start(values, mode, file);
    if (!begun.ok) return begun;
    const started = begun.started;

    const id = typeof started.upload?.id === 'string' ? started.upload.id : null;
    if (!id) return { ok: false, problem: 'network' };
    if (typeof started.claim?.token === 'string' && typeof started.claim.code === 'string') {
      this.claims.save({ token: started.claim.token, code: started.claim.code });
    }
    const claimCode = mode === 'guest' ? (this.claims.current()?.code ?? null) : null;
    const reference = `${isReadingListEntry(values) ? 'RL' : 'UP'}-${id.slice(0, 8).toUpperCase()}`;

    const signed = started.file;
    if (!signed) return { ok: true, reference, claimCode };
    if (!file || typeof signed.uploadUrl !== 'string') return { ok: false, problem: 'network' };

    const putHeaders =
      signed.headers && typeof signed.headers === 'object'
        ? (signed.headers as Record<string, string>)
        : {};
    onProgress(0);
    const arrived = await this.put(signed.uploadUrl, putHeaders, file, onProgress);
    if (!arrived) return { ok: false, problem: 'storage' };
    onProgress(1);

    try {
      const done = await this.fetcher(`${this.apiUrl}/uploads/${encodeURIComponent(id)}/finished`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          accept: 'application/json',
          'x-upload-token': typeof started.uploadToken === 'string' ? started.uploadToken : '',
        },
      });
      if (!done.ok) {
        const data = (await done.json().catch(() => null)) as Record<string, unknown> | null;
        return { ok: false, problem: problemFor(done.status, data?.code) };
      }
    } catch {
      return { ok: false, problem: 'network' };
    }
    return { ok: true, reference, claimCode };
  }

  /**
   * Sends the details. A visitor's request waits for a bot-check token and
   * is never sent without one; when the API turns the token down (expired or
   * already used) it gets a fresh token and is sent once more.
   */
  private async start(
    values: UploadValues,
    mode: UploaderMode,
    file: Blob | null,
    retry = true,
  ): Promise<{ ok: true; started: Started } | Extract<SendResult, { ok: false }>> {
    const headers: Record<string, string> = {
      accept: 'application/json',
      'content-type': 'application/json',
    };
    if (mode === 'guest') {
      const captcha = await this.botCheck.token();
      if (!captcha && this.botCheck.required) return { ok: false, problem: 'bot_check' };
      if (captcha) headers['x-captcha-response'] = captcha;
      const claim = this.claims.current();
      if (claim) headers['x-claim-token'] = claim.token;
    }
    try {
      const response = await this.fetcher(`${this.apiUrl}/uploads`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers,
        body: JSON.stringify(uploadBody(values, mode, file)),
      });
      const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (response.ok) return { ok: true, started: (data ?? {}) as Started };
      const problem = problemFor(response.status, data?.code);
      if (problem === 'bot_check' && mode === 'guest' && retry) {
        return this.start(values, mode, file, false);
      }
      return problem === 'invalid'
        ? { ok: false, problem, fieldErrors: fieldErrors(data) }
        : { ok: false, problem };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  async nameCard(): Promise<UploadNameCard | null> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/upload-name`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
      if (!response.ok) return null;
      return uploadNameCardFromApi(await response.json());
    } catch {
      return null;
    }
  }

  async myUploads(): Promise<MyUpload[] | null> {
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/uploads`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
      if (!response.ok) return null;
      const data = (await response.json()) as { items?: unknown };
      if (!Array.isArray(data.items)) return [];
      return data.items.map(myUploadFromApi).filter((u): u is MyUpload => u !== null);
    } catch {
      return null;
    }
  }

  async appeal(uploadId: string, message: string): Promise<AppealResult> {
    try {
      const response = await this.fetcher(
        `${this.apiUrl}/me/uploads/${encodeURIComponent(uploadId)}/appeal`,
        {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: { accept: 'application/json', 'content-type': 'application/json' },
          body: JSON.stringify({ message }),
        },
      );
      if (response.ok) return { ok: true };
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (response.status === 404) return { ok: false, problem: 'not_found' };
      if (response.status === 409) {
        const data = (await response.json().catch(() => null)) as { code?: unknown } | null;
        if (data?.code === 'ALREADY_APPEALED') return { ok: false, problem: 'already' };
        return { ok: false, problem: 'closed' };
      }
      return { ok: false, problem: 'network' };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }

  async claim(by: { token?: string; code?: string }): Promise<ClaimResult> {
    const body: Record<string, string> = {};
    if (by.token) body.claimToken = by.token;
    if (by.code) body.claimCode = by.code;
    try {
      const response = await this.fetcher(`${this.apiUrl}/me/uploads/claim`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.status === 401) return { ok: false, problem: 'signed_out' };
      if (response.status === 404 || response.status === 400) {
        return { ok: false, problem: 'not_found' };
      }
      if (response.status === 429) return { ok: false, problem: 'too_many' };
      if (!response.ok) return { ok: false, problem: 'network' };
      const data = (await response.json().catch(() => null)) as { claimed?: unknown } | null;
      return { ok: true, claimed: typeof data?.claimed === 'number' ? data.claimed : 0 };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }
}
