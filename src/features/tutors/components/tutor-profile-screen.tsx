'use client';

import { ArrowLeft, Clock, MapPin, Star } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Avatar } from '@/components/app/bits';
import { SiteRoutes } from '@/lib/routes';
import { createTutorSource } from '../models/create-tutor-source';
import type { TutorSource } from '../models/tutoring';
import {
  gradesOf,
  modesLabel,
  ratingLabel,
  sessionsLabel,
  type TutorProfile,
} from '../models/tutors';
import { WeeklyHours } from '../models/weekly-hours';
import { RequestForm } from './request-form';
import { CheckBadge, LoadFailed, useLoaded } from './tutor-bits';

/** A tutor's profile with the request form (full screen on phones). */
export function TutorProfileScreen({
  id,
  unitCodes,
  source: sourceProp,
}: {
  id: string;
  /** The viewer's course units this semester: the request starts on the first the tutor covers. */
  unitCodes: readonly string[];
  source?: TutorSource;
}) {
  const [source] = useState<TutorSource>(() => sourceProp ?? createTutorSource());
  const [round, setRound] = useState(0);
  const [loaded] = useLoaded(() => source.find(id), round);

  return (
    <div className="mx-auto max-w-[760px] px-5 pt-4 pb-10">
      <Link
        href={SiteRoutes.tutors}
        aria-label="Back to tutors"
        className="hover:bg-sunken -ml-2 flex size-11 items-center justify-center rounded-full"
      >
        <ArrowLeft className="size-6" aria-hidden="true" />
      </Link>
      {loaded.kind === 'loading' ? (
        <p role="status" className="text-ink-2 mt-6 text-[16px]">
          Opening the tutor’s profile
        </p>
      ) : loaded.kind === 'failed' ? (
        <div className="mt-6">
          {loaded.problem === 'not_found' ? (
            <h1 className="display text-[44px]">We can’t find that tutor</h1>
          ) : null}
          <LoadFailed problem={loaded.problem} onRetry={() => setRound((r) => r + 1)} />
        </div>
      ) : (
        <Profile
          tutor={loaded.value}
          unitCode={unitCodes.find((c) => loaded.value.units.some((u) => u.code === c)) ?? ''}
          source={source}
        />
      )}
    </div>
  );
}

function Profile({
  tutor,
  unitCode,
  source,
}: {
  tutor: TutorProfile;
  unitCode: string;
  source: TutorSource;
}) {
  const hours = new WeeklyHours(tutor.weeklyHours).lines();
  return (
    <>
      <header className="mt-4 flex items-center gap-5">
        <Avatar
          initials={tutor.initials}
          tone={tutor.tone}
          className="size-24 text-[40px] sm:size-28"
        />
        <div className="min-w-0">
          <h1 className="display text-[clamp(40px,10vw,60px)]">{tutor.name}</h1>
          <p className="text-ink-2 text-[17px]">{tutor.roleLine}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[17px] font-bold">
            <Star className="fill-sun text-paper-tag-fg size-5" aria-hidden="true" />
            {ratingLabel(tutor)}, {sessionsLabel(tutor)}
          </p>
        </div>
      </header>

      <div className="mt-5 flex flex-wrap gap-2">
        <CheckBadge check={tutor.check} />
        {gradesOf(tutor).map((g) => (
          <span key={g} className="tag bg-sunken text-ink h-auto min-h-8 px-2.5 text-[14.5px]">
            {g}
          </span>
        ))}
      </div>
      <p className="text-ink-2 mt-5 text-[17px] leading-relaxed">{tutor.bio}</p>

      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="panel p-5">
          <dt className="flex items-center gap-2 font-bold">
            <MapPin className="size-5" aria-hidden="true" />
            How they tutor
          </dt>
          <dd className="text-ink-2 mt-1">{modesLabel(tutor.teachingModes)}</dd>
          <dt className="mt-3 font-bold">Course units</dt>
          <dd className="text-ink-2 mt-1">
            {tutor.units.map((u) => `${u.code} ${u.title}`).join(', ')}
          </dd>
        </div>
        <div className="panel p-5">
          <dt className="flex items-center gap-2 font-bold">
            <Clock className="size-5" aria-hidden="true" />
            Usually free
          </dt>
          <dd className="text-ink-2 mt-1">
            {hours.length ? (
              <ul>
                {hours.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              'Ask in your request.'
            )}
            <p className="mt-2 text-[14.5px]">A guide only. You agree the time when they accept.</p>
          </dd>
        </div>
      </dl>

      <section aria-labelledby="request-h" className="mt-8">
        <h2 id="request-h" className="display mb-4 text-[34px]">
          Request help from {tutor.name}
        </h2>
        <RequestForm tutor={tutor} unitCode={unitCode} source={source} />
      </section>
    </>
  );
}
