/**
 * Who shared a note or past paper, as the API says it (sharedBy). A student is
 * named only when they ticked "Show my name on this upload": first name and
 * last initial, never the full name. Verified lecturers are always named,
 * under "Official".
 */
export interface SharedByParts {
  readonly label?: 'student' | 'official';
  readonly name?: string | null;
  readonly programme?: string | null;
  readonly yearOfStudy?: number | null;
}

/** Common degree names shortened, as students write them. Longest first. */
const PROGRAMME_PREFIXES: readonly (readonly [string, string])[] = [
  ['Bachelor of Medicine and Bachelor of Surgery', 'MBChB'],
  ['Bachelor of Business Administration', 'BBA'],
  ['Bachelor of Science in ', 'BSc '],
  ['Bachelor of Engineering in ', 'BEng '],
  ['Bachelor of Arts in ', 'BA '],
  ['Bachelor of Education in ', 'BEd '],
  ['Bachelor of Commerce', 'BCom'],
  ['Bachelor of Laws', 'LLB'],
  ['Master of Science in ', 'MSc '],
  ['Master of Arts in ', 'MA '],
];

/** "Bachelor of Science in Computer Science" -> "BSc Computer Science"; others stay as they are. */
export function shortProgramme(name: string): string {
  const trimmed = name.trim();
  for (const [long, short] of PROGRAMME_PREFIXES) {
    if (trimmed.toLowerCase().startsWith(long.toLowerCase())) {
      return `${short}${trimmed.slice(long.length)}`.trim();
    }
  }
  return trimmed;
}

export class SharedBy {
  /** For uploads whose uploader is not named (the owner's wording, Dec 2026). */
  static readonly ANONYMOUS = 'Shared by a student';

  private constructor(
    readonly official: boolean,
    readonly name: string | null,
    private readonly programme: string | null,
    private readonly yearOfStudy: number | null,
  ) {}

  /** From the API; anything missing reads as "Shared by a student". */
  static from(parts: SharedByParts | null | undefined): SharedBy {
    const name = parts?.name?.trim() || null;
    return new SharedBy(
      parts?.label === 'official' && name !== null,
      name,
      parts?.programme?.trim() || null,
      parts?.yearOfStudy ?? null,
    );
  }

  /** "Sarah N., BSc Computer Science, Year 2", as the upload form previews it; null without a name. */
  static describe(parts: SharedByParts): string | null {
    return SharedBy.from(parts).description;
  }

  /** "Sarah N., BSc Computer Science, Year 2"; null when not named. */
  get description(): string | null {
    if (!this.name) return null;
    return [
      this.name,
      this.programme ? shortProgramme(this.programme) : null,
      this.yearOfStudy ? `Year ${this.yearOfStudy}` : null,
    ]
      .filter(Boolean)
      .join(', ');
  }

  /** On a file card: "Sarah N.", "Official: Okello Daniel" or "Shared by a student". */
  get short(): string {
    if (this.official) return `Official: ${this.name}`;
    return this.name ?? SharedBy.ANONYMOUS;
  }

  /** In the reader: "Shared by Sarah N., BSc Computer Science, Year 2". */
  get line(): string {
    if (this.official) return `Official: ${this.name}`;
    const description = this.description;
    return description ? `Shared by ${description}` : SharedBy.ANONYMOUS;
  }
}
