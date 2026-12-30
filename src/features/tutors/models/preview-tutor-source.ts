import { CHECKS, type TutorProfile } from './tutors';
import type {
  ApplicationInput,
  MyTutorProfile,
  MyTutoring,
  ProfileChanges,
  ReceivedRequest,
  RequestInput,
  SentRequest,
  TutorApplication,
  TutoringResult,
  TutorSource,
} from './tutoring';

const HOUR = 3_600_000;

/**
 * The design's sample tutors (no prices: the fee is agreed with the tutor).
 * TODO(content): illustration only.
 */
export const PREVIEW_TUTORS: readonly TutorProfile[] = [
  {
    id: 'brian-okello',
    name: 'Brian Okello',
    initials: 'BO',
    tone: 'sun',
    kind: 'student',
    roleLine: 'Senior student, Year 4 BSc Computer Science',
    check: CHECKS.results_slip,
    units: [
      { id: 'csc-2100', code: 'CSC 2100', title: 'Data Structures and Algorithms', grade: 'A' },
      { id: 'csc-1202', code: 'CSC 1202', title: 'Programming Methodology', grade: 'A' },
    ],
    bio: 'I explain trees and recursion with drawings, then we go through past paper questions together. Bring the question you are stuck on.',
    teachingModes: ['in_person', 'online'],
    weeklyHours: [
      { day: 1, from: '16:00', to: '19:00' },
      { day: 3, from: '16:00', to: '19:00' },
      { day: 6, from: '10:00', to: '13:00' },
    ],
    rating: { average: 4.9, count: 21 },
    sessions: 32,
    takingRequests: true,
  },
  {
    id: 'kato-joseph',
    name: 'Kato Joseph',
    initials: 'KJ',
    tone: 'red',
    kind: 'external',
    roleLine: 'BSc Computer Science, Makerere',
    check: CHECKS.id_and_degree,
    units: [
      { id: 'csc-2100', code: 'CSC 2100', title: 'Data Structures and Algorithms', grade: null },
      { id: 'csc-2104', code: 'CSC 2104', title: 'Operating Systems', grade: null },
    ],
    bio: 'I tutor databases and networks, with lots of worked examples from past papers.',
    teachingModes: ['online'],
    weeklyHours: [
      { day: 2, from: '14:00', to: '17:00' },
      { day: 4, from: '14:00', to: '17:00' },
    ],
    rating: { average: 4.7, count: 12 },
    sessions: 19,
    takingRequests: true,
  },
  {
    id: 'nakato-sarah',
    name: 'Nakato Sarah',
    initials: 'NS',
    tone: 'forest',
    kind: 'student',
    roleLine: 'Senior student, Year 3 BSc Computer Science',
    check: CHECKS.results_slip,
    units: [
      { id: 'csc-2100', code: 'CSC 2100', title: 'Data Structures and Algorithms', grade: 'B+' },
    ],
    bio: 'Patient and practical. We work through the lecture notes one topic at a time.',
    teachingModes: ['in_person'],
    weeklyHours: [{ day: 0, from: '14:00', to: '18:00' }],
    rating: null,
    sessions: 0,
    takingRequests: true,
  },
];

const ok = <T>(value: T): TutoringResult<T> => ({ ok: true, value });

/**
 * Keeps requests in memory for the preview (nothing is saved between visits).
 * Brian has already accepted one request, so the contact sharing shows.
 */
export class PreviewTutorSource implements TutorSource {
  readonly mode = 'preview';
  private sentRequests: SentRequest[];
  private application: TutorApplication | null = null;
  private profile: MyTutorProfile | null = null;

  constructor(
    private readonly delayMs = 400,
    private readonly now: () => number = Date.now,
  ) {
    const t = now();
    this.sentRequests = [
      {
        id: 'preview-request-1',
        status: 'accepted',
        unit: { id: 'csc-2100', code: 'CSC 2100', title: 'Data Structures and Algorithms' },
        message: 'Can we go through binary trees before the test?',
        preferredTimes: ['Saturday morning'],
        createdAt: new Date(t - 30 * HOUR),
        expiresAt: new Date(t + 18 * HOUR),
        declineReason: null,
        rating: null,
        tutor: { id: 'brian-okello', name: 'Brian Okello' },
        contact: { whatsapp: '+256772000111', phone: null },
        canRate: true,
      },
    ];
  }

  private async wait() {
    if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs));
  }

  async list() {
    return ok([...PREVIEW_TUTORS]);
  }

  async find(id: string): Promise<TutoringResult<TutorProfile>> {
    const tutor = PREVIEW_TUTORS.find((t) => t.id === id);
    return tutor ? ok(tutor) : { ok: false, problem: 'not_found' };
  }

  async sendRequest(tutorId: string, input: RequestInput): Promise<TutoringResult<SentRequest>> {
    await this.wait();
    const tutor = PREVIEW_TUTORS.find((t) => t.id === tutorId);
    if (!tutor) return { ok: false, problem: 'not_found' };
    const unit = tutor.units.find((u) => u.id === input.courseUnitId);
    if (!unit) return { ok: false, problem: 'not_for_unit' };
    const waiting = this.sentRequests.filter((r) => r.status === 'open');
    if (waiting.some((r) => r.tutor.id === tutorId)) return { ok: false, problem: 'request_open' };
    if (waiting.length >= 3) return { ok: false, problem: 'too_many_open' };
    const request: SentRequest = {
      id: `preview-request-${this.sentRequests.length + 1}`,
      status: 'open',
      unit: { id: unit.id, code: unit.code, title: unit.title },
      message: input.message.trim(),
      preferredTimes: input.preferredTimes.map((t) => t.trim()).filter(Boolean),
      createdAt: new Date(this.now()),
      expiresAt: new Date(this.now() + 48 * HOUR),
      declineReason: null,
      rating: null,
      tutor: { id: tutor.id, name: tutor.name },
      contact: null,
      canRate: false,
    };
    this.sentRequests = [request, ...this.sentRequests];
    return ok(request);
  }

  async sent() {
    return ok([...this.sentRequests]);
  }

  private change(id: string, edit: (r: SentRequest) => SentRequest | null) {
    const at = this.sentRequests.findIndex((r) => r.id === id);
    if (at === -1) return { ok: false as const, problem: 'not_found' as const };
    const next = edit(this.sentRequests[at]);
    if (!next) return null;
    this.sentRequests = this.sentRequests.map((r, i) => (i === at ? next : r));
    return ok(next);
  }

  async cancel(id: string): Promise<TutoringResult<SentRequest>> {
    await this.wait();
    return (
      this.change(id, (r) => (r.status === 'open' ? { ...r, status: 'cancelled' } : null)) ?? {
        ok: false,
        problem: 'not_open',
      }
    );
  }

  async rate(id: string, stars: number, review: string): Promise<TutoringResult<SentRequest>> {
    await this.wait();
    return (
      this.change(id, (r) =>
        r.canRate
          ? { ...r, canRate: false, rating: { stars, review: review.trim() || null } }
          : null,
      ) ?? { ok: false, problem: 'cannot_rate' }
    );
  }

  async mine(): Promise<TutoringResult<MyTutoring>> {
    return ok({ profile: this.profile, application: this.application });
  }

  async received(): Promise<TutoringResult<ReceivedRequest[]>> {
    return ok([]);
  }

  async accept(): Promise<TutoringResult<ReceivedRequest>> {
    return { ok: false, problem: 'not_found' };
  }

  async decline(): Promise<TutoringResult<ReceivedRequest>> {
    return { ok: false, problem: 'not_found' };
  }

  async updateProfile(changes: ProfileChanges): Promise<TutoringResult<MyTutorProfile>> {
    await this.wait();
    if (!this.profile) return { ok: false, problem: 'not_found' };
    this.profile = { ...this.profile, ...changes } as MyTutorProfile;
    return ok(this.profile);
  }

  async apply(input: ApplicationInput): Promise<TutoringResult<TutorApplication>> {
    await this.wait();
    if (this.application?.status === 'open') return { ok: false, problem: 'application_waiting' };
    this.application = {
      id: 'preview-application',
      kind: input.kind,
      status: 'open',
      units: input.units.map((u) => ({
        id: u.courseUnitId,
        code: u.courseUnitId.toUpperCase().replace('-', ' '),
        title: '',
        grade: u.grade ?? null,
        decision: 'pending',
      })),
      reason: null,
      note: null,
    };
    return ok(this.application);
  }
}
