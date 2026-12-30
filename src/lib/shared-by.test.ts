import { describe, expect, it } from 'vitest';
import { SharedBy, shortProgramme } from './shared-by';

describe('SharedBy', () => {
  const sarah = {
    label: 'student' as const,
    name: 'Sarah N.',
    programme: 'Bachelor of Science in Computer Science',
    yearOfStudy: 2,
  };

  it('names a student who chose to show their name', () => {
    const s = SharedBy.from(sarah);
    expect(s.description).toBe('Sarah N., BSc Computer Science, Year 2');
    expect(s.short).toBe('Sarah N.');
    expect(s.line).toBe('Shared by Sarah N., BSc Computer Science, Year 2');
  });

  it('says "Shared by a student" when no name is given', () => {
    for (const parts of [
      null,
      undefined,
      { label: 'student' as const, name: null, programme: null, yearOfStudy: null },
      { label: 'student' as const, name: '  ' },
    ]) {
      const s = SharedBy.from(parts);
      expect(s.short).toBe('Shared by a student');
      expect(s.line).toBe('Shared by a student');
      expect(s.description).toBeNull();
    }
  });

  it('shows a lecturer under Official', () => {
    const s = SharedBy.from({ label: 'official', name: 'Okello Daniel' });
    expect(s.official).toBe(true);
    expect(s.short).toBe('Official: Okello Daniel');
    expect(s.line).toBe('Official: Okello Daniel');
    // Official with no name is not shown as official.
    expect(SharedBy.from({ label: 'official', name: null }).short).toBe('Shared by a student');
  });

  it('leaves out what the student has not filled in', () => {
    expect(SharedBy.describe({ name: 'Okello' })).toBe('Okello');
    expect(SharedBy.describe({ name: 'Okello', yearOfStudy: 3 })).toBe('Okello, Year 3');
    expect(SharedBy.describe({ name: null, yearOfStudy: 3 })).toBeNull();
  });
});

describe('shortProgramme', () => {
  it('shortens common degree names and keeps the rest', () => {
    expect(shortProgramme('Bachelor of Science in Computer Science')).toBe('BSc Computer Science');
    expect(shortProgramme('bachelor of arts in Economics')).toBe('BA Economics');
    expect(shortProgramme('Bachelor of Laws')).toBe('LLB');
    expect(shortProgramme('Bachelor of Medicine and Bachelor of Surgery')).toBe('MBChB');
    expect(shortProgramme(' Diploma in Computer Science ')).toBe('Diploma in Computer Science');
  });
});
