'use client';

import { Plus, X } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { Notice, SubmitButton } from '@/features/auth/components/auth-ui';
import { TextField } from '@/features/auth/components/fields';
import {
  type MyTutorProfile,
  PROBLEM_MESSAGES,
  type TutoringProblem,
  type TutorSource,
} from '../models/tutoring';
import type { TeachingMode } from '../models/tutors';
import { DAY_NAMES, WEEK_ORDER, WeeklyHours } from '../models/weekly-hours';

const MODES: { value: TeachingMode; label: string }[] = [
  { value: 'in_person', label: 'In person' },
  { value: 'online', label: 'Online' },
];

/** The tutor edits what students see, how to reach them once they accept, and can pause. */
export function TutorProfileForm({
  profile,
  source,
  onSaved,
}: {
  profile: MyTutorProfile;
  source: TutorSource;
  onSaved: (profile: MyTutorProfile) => void;
}) {
  const id = useId();
  const [bio, setBio] = useState(profile.bio);
  const [headline, setHeadline] = useState(profile.headline ?? '');
  const [modes, setModes] = useState<readonly TeachingMode[]>(profile.teachingModes);
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [hours, setHours] = useState(() => new WeeklyHours(profile.weeklyHours));
  const [paused, setPaused] = useState(profile.paused);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<TutoringProblem | string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    const hoursProblem = hours.problem();
    if (hoursProblem) return setProblem(hoursProblem);
    if (modes.length === 0) return setProblem('Choose in person, online or both.');
    setPending(true);
    setProblem(null);
    const result = await source.updateProfile({
      bio: bio.trim(),
      ...(profile.kind === 'external' ? { headline: headline.trim() || null } : {}),
      teachingModes: modes,
      whatsapp: whatsapp.trim() || null,
      phone: phone.trim() || null,
      weeklyHours: hours.rows,
      paused,
    });
    setPending(false);
    if (!result.ok) return setProblem(result.problem);
    setSaved(true);
    onSaved(result.value);
  }

  const message =
    problem && problem in PROBLEM_MESSAGES ? PROBLEM_MESSAGES[problem as TutoringProblem] : problem;

  return (
    <form
      className="panel flex flex-col gap-5 p-5 sm:p-6"
      noValidate
      onSubmit={(e) => void save(e)}
    >
      <div className="flex flex-col gap-2.5">
        <label htmlFor={`${id}-bio`} className="text-[16px] font-bold">
          About you
        </label>
        <div className="field field-area">
          <textarea
            id={`${id}-bio`}
            rows={4}
            maxLength={600}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
        </div>
      </div>
      {profile.kind === 'external' ? (
        <TextField
          id={`${id}-headline`}
          label="What you studied"
          value={headline}
          maxLength={120}
          onChange={(e) => setHeadline(e.target.value)}
        />
      ) : null}

      <fieldset>
        <legend className="mb-2.5 text-[16px] font-bold">How you tutor</legend>
        <div className="flex flex-wrap gap-4">
          {MODES.map((m) => (
            <label key={m.value} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-5"
                checked={modes.includes(m.value)}
                onChange={(e) =>
                  setModes((now) =>
                    e.target.checked ? [...now, m.value] : now.filter((v) => v !== m.value),
                  )
                }
              />
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>

      <TextField
        id={`${id}-whatsapp`}
        label="WhatsApp number"
        inputMode="tel"
        autoComplete="tel"
        value={whatsapp}
        onChange={(e) => setWhatsapp(e.target.value)}
        hint="Shared only with students whose request you accept."
      />
      <TextField
        id={`${id}-phone`}
        label="Phone number (if different)"
        inputMode="tel"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-[16px] font-bold">When you are usually free</legend>
        <p className="text-ink-2 -mt-1 text-[15px]">A guide for students. Kampala time.</p>
        {hours.rows.map((row, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <div className="field w-auto">
              <select
                aria-label={`Day ${i + 1}`}
                value={row.day}
                onChange={(e) =>
                  setHours((h) => h.replace(i, { ...row, day: Number(e.target.value) }))
                }
              >
                {WEEK_ORDER.map((d) => (
                  <option key={d} value={d}>
                    {DAY_NAMES[d]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field w-auto">
              <input
                type="time"
                aria-label={`From, row ${i + 1}`}
                value={row.from}
                onChange={(e) => setHours((h) => h.replace(i, { ...row, from: e.target.value }))}
              />
            </div>
            <span aria-hidden="true">to</span>
            <div className="field w-auto">
              <input
                type="time"
                aria-label={`To, row ${i + 1}`}
                value={row.to}
                onChange={(e) => setHours((h) => h.replace(i, { ...row, to: e.target.value }))}
              />
            </div>
            <button
              type="button"
              aria-label={`Remove row ${i + 1}`}
              className="hover:bg-sunken flex size-11 items-center justify-center rounded-full"
              onClick={() => setHours((h) => h.without(i))}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        ))}
        {hours.rows.length < WeeklyHours.MAX_ROWS ? (
          <button
            type="button"
            className="btn btn-line self-start"
            onClick={() => setHours((h) => h.with({ day: 1, from: '16:00', to: '18:00' }))}
          >
            <Plus className="size-5" aria-hidden="true" />
            Add a time
          </button>
        ) : null}
      </fieldset>

      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={paused}
          onChange={(e) => setPaused(e.target.checked)}
        />
        <span>
          <strong>Pause my profile.</strong> Students can’t find or request you until you turn this
          off.
        </span>
      </label>

      {message ? <Notice tone="error">{message}</Notice> : null}
      {saved ? <Notice tone="success">Saved.</Notice> : null}
      <SubmitButton pending={pending} pendingLabel="Saving" chevron={false}>
        Save profile
      </SubmitButton>
    </form>
  );
}
