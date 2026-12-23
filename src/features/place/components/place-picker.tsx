'use client';

import { ArrowLeft, Check, GraduationCap, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { cn } from '@/lib/utils';
import { SiteRoutes } from '@/lib/routes';
import { createPlaceSource } from '../models/create-place-source';
import {
  changeDateLabel,
  matchesProgramme,
  PLACE_STEPS,
  PlaceDraft,
  type PlaceInstitution,
  type PlaceProblem,
  type PlaceProgramme,
  type PlaceSource,
  type PlaceStep,
  type PlaceSummary,
  placeProblemMessage,
  SEMESTERS,
} from '../models/place';

const noSubscribe = () => () => {};

/** ?returnTo= and ?from=signup, read after hydration. */
function usePickerParams(): { next: string; afterSignUp: boolean } {
  const search = useSyncExternalStore(
    noSubscribe,
    () => window.location.search,
    () => '',
  );
  return {
    next: ReturnTo.fromSearch(search),
    afterSignUp: new URLSearchParams(search).get('from') === 'signup',
  };
}

const segment =
  'min-h-[52px] rounded-[14px] text-[16px] font-semibold shadow-[inset_0_0_0_2px_var(--edge)] aria-checked:bg-inverse aria-checked:text-on-inverse aria-checked:shadow-none bg-surface';

const option =
  'flex min-h-[56px] w-full items-center gap-3 rounded-[16px] bg-surface px-4 py-3 text-left shadow-[inset_0_0_0_2px_var(--edge)] aria-checked:shadow-[inset_0_0_0_3px_var(--cobalt)] disabled:opacity-55';

type Phase =
  | { kind: 'loading' }
  | { kind: 'signed_out' }
  | { kind: 'error' }
  | { kind: 'pick' }
  | { kind: 'verify' };

/**
 * Pick your institution, programme, year and semester (AUTH-06). Right after
 * signing up it is skipped when a place is saved already, and ends with
 * "Verify now" or "Later"; otherwise it opens on the saved place to change it.
 */
export function PlacePicker({ source: sourceProp }: { source?: PlaceSource }) {
  const router = useRouter();
  const { next, afterSignUp } = usePickerParams();
  const [source] = useState<PlaceSource>(() => sourceProp ?? createPlaceSource());
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [round, setRound] = useState(0);
  const [summary, setSummary] = useState<PlaceSummary>({
    place: null,
    institutionLockedUntil: null,
  });
  const [draft, setDraft] = useState(new PlaceDraft());
  const [step, setStep] = useState<PlaceStep>('institution');
  const [institutions, setInstitutions] = useState<PlaceInstitution[] | null>(null);
  const [programmes, setProgrammes] = useState<PlaceProgramme[] | null>(null);
  const [query, setQuery] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{ problem: PlaceProblem; nextChangeAt?: Date } | null>(
    null,
  );

  useEffect(() => {
    let live = true;
    void (async () => {
      const result = await source.current();
      if (!live) return;
      if (!result.ok) {
        setPhase({ kind: result.problem === 'signed_out' ? 'signed_out' : 'error' });
        return;
      }
      const { place } = result.summary;
      if (place && afterSignUp) {
        router.replace(next);
        return;
      }
      setSummary(result.summary);
      setDraft(PlaceDraft.from(place));
      setStep(place ? 'term' : 'institution');
      setPhase({ kind: 'pick' });
      const list = await source.institutions();
      if (live) setInstitutions(list);
      if (place) {
        const [programmeList, termCodes] = await Promise.all([
          source.programmes(place.institution.slug),
          source.termUnitCodes(place.programme.id, place.yearOfStudy, place.semester),
        ]);
        if (!live) return;
        setProgrammes(programmeList);
        setCodes(termCodes);
      }
    })();
    return () => {
      live = false;
    };
  }, [source, afterSignUp, next, router, round]);

  const locked =
    summary.place && summary.institutionLockedUntil ? summary.institutionLockedUntil : null;

  async function pickInstitution(institution: PlaceInstitution) {
    setProblem(null);
    const changed = draft.institution?.id !== institution.id;
    setDraft(draft.withInstitution(institution));
    setStep('programme');
    if (!changed && programmes) return;
    setProgrammes(null);
    setQuery('');
    setProgrammes(await source.programmes(institution.slug));
  }

  function pickProgramme(programme: PlaceProgramme) {
    setProblem(null);
    const picked = draft.withProgramme(programme);
    setDraft(picked);
    setStep('term');
    void refreshCodes(picked);
  }

  async function refreshCodes(d: PlaceDraft) {
    if (!d.programme || d.year === null) {
      setCodes(null);
      return;
    }
    setCodes(await source.termUnitCodes(d.programme.id, d.year, d.semester));
  }

  function changeTerm(d: PlaceDraft) {
    setProblem(null);
    setDraft(d);
    void refreshCodes(d);
  }

  async function save() {
    const input = draft.toSave();
    if (!input || saving) return;
    setSaving(true);
    setProblem(null);
    const result = await source.save(input);
    setSaving(false);
    if (!result.ok) {
      setProblem({ problem: result.problem, nextChangeAt: result.nextChangeAt });
      return;
    }
    setSummary(result.summary);
    if (afterSignUp) {
      setPhase({ kind: 'verify' });
      window.scrollTo(0, 0);
    } else {
      router.push(next);
    }
  }

  function back() {
    setProblem(null);
    if (step === 'term') setStep('programme');
    else if (step === 'programme') setStep('institution');
  }

  if (phase.kind === 'loading') {
    return (
      <Shell>
        <p role="status" className="text-ink-2 text-[15.5px]">
          Opening your course…
        </p>
      </Shell>
    );
  }

  if (phase.kind === 'signed_out') {
    return (
      <Shell>
        <h1 className="display text-[clamp(40px,10vw,56px)]">Log in to pick your course</h1>
        <Link
          href={ReturnTo.append(SiteRoutes.login, `${SiteRoutes.place}${window.location.search}`)}
          className="btn btn-sun w-full"
        >
          Log in
        </Link>
      </Shell>
    );
  }

  if (phase.kind === 'error') {
    return (
      <Shell>
        <div role="alert" className="panel flex flex-col items-start gap-3 p-5">
          <p className="text-[15.5px]">{placeProblemMessage('network')}</p>
          <button type="button" className="btn btn-line" onClick={() => setRound((n) => n + 1)}>
            Try again
          </button>
        </div>
      </Shell>
    );
  }

  if (phase.kind === 'verify') {
    return (
      <Shell>
        <span className="bg-forest text-on-forest grid size-14 place-items-center rounded-[16px] shadow-[inset_0_0_0_2px_var(--edge),3px_3px_0_var(--drop)]">
          <Check className="size-7" aria-hidden="true" />
        </span>
        {/* TODO(content): verify choice copy (the canvas has the verify screen, not this choice). */}
        <h1 className="display text-[clamp(40px,10vw,56px)]">Verify you are a student</h1>
        <p className="text-ink-2 text-[16px]">
          You can read notes and past papers and ask Magezi now. Verified students can also comment,
          rate, message tutors and earn invite rewards.
        </p>
        <div className="flex flex-col gap-3">
          <Link
            href={ReturnTo.append(SiteRoutes.verifyStudent, next)}
            className="btn btn-sun w-full"
          >
            Verify now
          </Link>
          <Link href={next} className="btn btn-line w-full">
            Later
          </Link>
        </div>
        <p className="text-ink-2 text-[14.5px]">
          Use your university email, or your student ID if you do not have one.
        </p>
      </Shell>
    );
  }

  const index = PLACE_STEPS.indexOf(step);
  const shown = programmes?.filter((p) => matchesProgramme(p, query)) ?? null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col">
      <header className="flex items-center gap-2.5 py-2.5 pr-5 pl-2">
        {index > 0 ? (
          <button
            type="button"
            onClick={back}
            aria-label="Back"
            className="grid size-11 flex-none place-items-center rounded-[12px]"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </button>
        ) : (
          <span className="size-11 flex-none" aria-hidden="true" />
        )}
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={PLACE_STEPS.length}
          aria-valuenow={index + 1}
          aria-label={`Step ${index + 1} of ${PLACE_STEPS.length}`}
          className="grid flex-1 grid-cols-3 gap-1.5"
        >
          {PLACE_STEPS.map((s, i) => (
            <span
              key={s}
              className={cn('h-1.5 rounded-full', i <= index ? 'bg-cobalt' : 'bg-track')}
            />
          ))}
        </div>
        <span className="text-mute text-[13px] font-semibold">
          {index + 1} of {PLACE_STEPS.length}
        </span>
      </header>

      <main id="app-main" className="flex flex-1 flex-col gap-6 px-5 pt-3.5 pb-6">
        {step === 'institution' ? (
          <>
            <Heading
              title="Where do you study?"
              text="We show the notes, past papers and course units of your university."
            />
            {locked ? (
              <p className="panel text-ink-2 p-4 text-[15px]">
                You can change your university again on {changeDateLabel(locked)}.
              </p>
            ) : null}
            {institutions === null ? (
              <p role="status" className="text-ink-2 text-[15.5px]">
                Loading universities…
              </p>
            ) : institutions.length === 0 ? (
              <p className="panel text-ink-2 p-4 text-[15px]">
                No university is open on Campus Hand yet.
              </p>
            ) : (
              <div role="radiogroup" aria-label="University" className="flex flex-col gap-2.5">
                {institutions.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    role="radio"
                    aria-checked={draft.institution?.id === i.id}
                    disabled={Boolean(locked) && summary.place?.institution.id !== i.id}
                    onClick={() => void pickInstitution(i)}
                    className={option}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15.5px] font-bold">{i.name}</span>
                      <span className="text-mute block text-[13.5px]">{i.shortName}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <p className="text-ink-2 text-[14.5px]">
              Not listed?{' '}
              <Link href={SiteRoutes.universities} className="text-link font-bold">
                See which universities are coming
              </Link>
            </p>
          </>
        ) : step === 'programme' ? (
          <>
            <Heading
              title="What do you study?"
              text={draft.institution ? `Programmes at ${draft.institution.name}.` : ''}
            />
            <label className="relative block">
              <span className="sr-only">Search programmes</span>
              <Search
                className="text-mute pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Programme name or code"
                className="bg-surface placeholder:text-mute min-h-[54px] w-full rounded-[16px] pr-4 pl-12 text-[16px] shadow-[inset_0_0_0_2px_var(--edge)] outline-none"
              />
            </label>
            {shown === null ? (
              <p role="status" className="text-ink-2 text-[15.5px]">
                {programmes === null && draft.institution ? 'Loading programmes…' : ''}
              </p>
            ) : shown.length === 0 ? (
              <p className="text-ink-2 text-[15.5px]" role="status">
                {query ? `No programme matches “${query}”.` : 'No programmes listed yet.'}
              </p>
            ) : (
              <div role="radiogroup" aria-label="Programme" className="flex flex-col gap-2.5">
                {shown.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={draft.programme?.id === p.id}
                    onClick={() => pickProgramme(p)}
                    className={option}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15.5px] font-bold">{p.name}</span>
                      <span className="text-mute block text-[13.5px]">
                        {p.code}, {p.durationYears} years
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <Heading
              title="Which year and semester are you in?"
              text="We use this to show only the course units on your timetable. You can change it any time."
            />
            <div className="panel flex items-center gap-3 px-3.5 py-3">
              <span className="bg-note-bg text-link grid size-10 flex-none place-items-center rounded-[12px]">
                <GraduationCap className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold">{draft.programme?.name}</p>
                <p className="text-mute text-[13px]">{draft.institution?.name}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProblem(null);
                  setStep('institution');
                }}
                className="text-link min-h-11 px-1 text-[14px] font-bold"
              >
                Change
              </button>
            </div>

            <fieldset>
              <legend className="mb-2.5 text-[15px] font-bold">Year of study</legend>
              <div
                role="radiogroup"
                aria-label="Year of study"
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(draft.years.length, 5)}, minmax(0, 1fr))`,
                }}
              >
                {draft.years.map((y) => (
                  <button
                    key={y}
                    type="button"
                    role="radio"
                    aria-checked={draft.year === y}
                    aria-label={`Year ${y}`}
                    onClick={() => changeTerm(draft.withYear(y))}
                    className={segment}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2.5 text-[15px] font-bold">Semester</legend>
              <div role="radiogroup" aria-label="Semester" className="grid grid-cols-2 gap-2">
                {SEMESTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={draft.semester === s}
                    onClick={() => changeTerm(draft.withSemester(s))}
                    className={segment}
                  >
                    Semester {s}
                  </button>
                ))}
              </div>
            </fieldset>

            {codes !== null && draft.year !== null ? (
              <section
                aria-label="Your course units"
                className="bg-note-bg rounded-[18px] px-4 py-3.5"
              >
                <p className="text-note-fg text-[14px] font-bold">
                  {codes.length === 0
                    ? 'No course units listed for this semester yet'
                    : `${codes.length} course unit${codes.length === 1 ? '' : 's'} this semester`}
                </p>
                {codes.length > 0 ? (
                  <ul className="mt-2.5 flex flex-wrap gap-1.5">
                    {codes.map((c) => (
                      <li
                        key={c}
                        className="bg-surface rounded-[8px] px-2.5 py-1 text-[13px] font-semibold"
                      >
                        {c}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}
          </>
        )}

        {problem ? (
          <p role="alert" className="text-red-text text-[15px] font-semibold">
            {placeProblemMessage(problem.problem, problem.nextChangeAt)}
          </p>
        ) : null}
      </main>

      {step === 'term' ? (
        <footer className="px-5 pt-3.5 pb-6">
          <button
            type="button"
            onClick={() => void save()}
            disabled={!draft.toSave() || saving}
            className="btn btn-cobalt w-full disabled:opacity-55"
          >
            {saving ? 'Saving…' : 'Continue'}
          </button>
        </footer>
      ) : null}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main id="app-main" className="mx-auto flex max-w-[560px] flex-col gap-5 px-5 pt-10 pb-12">
      {children}
    </main>
  );
}

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h1 className="display text-[38px]">{title}</h1>
      {text ? <p className="text-mute mt-2 text-[15.5px]">{text}</p> : null}
    </div>
  );
}
