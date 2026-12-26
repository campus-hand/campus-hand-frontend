import { PreviewCatalogueSource } from '@/features/catalogue/models/preview-catalogue-source';
import type {
  PlaceInstitution,
  PlaceProgramme,
  PlaceResult,
  PlaceSource,
  SetPlace,
  StudentPlace,
} from './place';

const KEY = 'ch-place-preview';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Same rule as the API: until verified, the institution changes once every 30 days. */
const CHANGE_DAYS = 30;

interface Stored {
  place: StudentPlace;
  chosenAt: number;
}

/** The bit of Storage the preview needs (sessionStorage in the browser). */
export interface PlaceStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function memoryStore(): PlaceStore {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

function browserStore(): PlaceStore {
  try {
    return window.sessionStorage;
  } catch {
    return memoryStore();
  }
}

/**
 * The design's sample catalogue, and a place kept for this browser tab, so
 * the picker can be tried without the API. Institutions use their slug as id.
 */
export class PreviewPlaceSource implements PlaceSource {
  readonly mode = 'preview' as const;
  private readonly catalogue = new PreviewCatalogueSource();

  constructor(
    private readonly store: PlaceStore = browserStore(),
    private readonly now: () => number = () => Date.now(),
  ) {}

  async current(): Promise<PlaceResult> {
    return { ok: true, summary: this.summary(this.read()) };
  }

  async save(input: SetPlace): Promise<PlaceResult> {
    const institution = (await this.institutions()).find((i) => i.id === input.institutionId);
    if (!institution) return { ok: false, problem: 'institution_not_found' };
    const programme = (await this.programmes(institution.slug)).find(
      (p) => p.id === input.programmeId,
    );
    if (!programme) return { ok: false, problem: 'programme_not_found' };
    if (input.yearOfStudy < 1 || input.yearOfStudy > programme.durationYears) {
      return { ok: false, problem: 'year_out_of_range' };
    }
    const stored = this.read();
    const changing = !stored || stored.place.institution.id !== institution.id;
    const locked = stored ? this.lockedUntil(stored.chosenAt) : null;
    if (stored && changing && locked) {
      return { ok: false, problem: 'institution_locked', nextChangeAt: locked };
    }
    const next: Stored = {
      place: { institution, programme, yearOfStudy: input.yearOfStudy, semester: input.semester },
      chosenAt: stored && !changing ? stored.chosenAt : this.now(),
    };
    this.store.setItem(KEY, JSON.stringify(next));
    return { ok: true, summary: this.summary(next) };
  }

  async institutions(): Promise<PlaceInstitution[]> {
    const list = await this.catalogue.listInstitutions();
    return list.map((i) => ({ id: i.slug, ...i }));
  }

  async programmes(institutionSlug: string): Promise<PlaceProgramme[]> {
    return this.catalogue.listProgrammes(institutionSlug);
  }

  async termUnitCodes(programmeId: string, year: number, semester: number): Promise<string[]> {
    const units = await this.catalogue.termCourseUnits(programmeId, year, semester);
    return units.map((u) => u.code);
  }

  private read(): Stored | null {
    try {
      const raw = this.store.getItem(KEY);
      return raw ? (JSON.parse(raw) as Stored) : null;
    } catch {
      return null;
    }
  }

  private summary(stored: Stored | null) {
    return {
      place: stored?.place ?? null,
      institutionLockedUntil: stored ? this.lockedUntil(stored.chosenAt) : null,
    };
  }

  private lockedUntil(chosenAt: number): Date | null {
    const until = chosenAt + CHANGE_DAYS * DAY_MS;
    return until > this.now() ? new Date(until) : null;
  }
}
