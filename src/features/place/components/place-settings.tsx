'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { termLabel } from '@/features/catalogue/models/catalogue';
import { SiteRoutes } from '@/lib/routes';
import { createPlaceSource } from '../models/create-place-source';
import { changeDateLabel, type PlaceSource, type PlaceSummary } from '../models/place';

/** Settings: the student's place, with a link to change it. Hidden when signed out. */
export function PlaceSettings({ source: sourceProp }: { source?: PlaceSource }) {
  const [source] = useState<PlaceSource>(() => sourceProp ?? createPlaceSource());
  const [summary, setSummary] = useState<PlaceSummary | null>(null);

  useEffect(() => {
    let live = true;
    void source.current().then((result) => {
      if (live && result.ok) setSummary(result.summary);
    });
    return () => {
      live = false;
    };
  }, [source]);

  if (!summary) return null;
  const { place, institutionLockedUntil } = summary;
  const href = ReturnTo.append(SiteRoutes.place, SiteRoutes.settings);

  return (
    <section aria-labelledby="place-settings-h" className="panel flex flex-col gap-3 p-6">
      <h2 id="place-settings-h" className="display text-[30px]">
        Your course
      </h2>
      {place ? (
        <>
          <div>
            <p className="text-[16px] font-bold">{place.programme.name}</p>
            <p className="text-ink-2 text-[15px]">
              {place.institution.name}, {termLabel(place.yearOfStudy, place.semester)}
            </p>
          </div>
          {institutionLockedUntil ? (
            <p className="text-ink-2 text-[14.5px]">
              You can change your university again on {changeDateLabel(institutionLockedUntil)}.
              Programme, year and semester change any time.
            </p>
          ) : null}
          <Link href={href} className="btn btn-line self-start">
            Change your course
          </Link>
        </>
      ) : (
        <>
          <p className="text-ink-2 text-[15px]">You have not picked your course yet.</p>
          <Link href={href} className="btn btn-sun self-start">
            Pick your course
          </Link>
        </>
      )}
    </section>
  );
}
