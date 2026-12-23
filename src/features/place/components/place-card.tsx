'use client';

import { ArrowRight, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { createPlaceSource } from '../models/create-place-source';
import type { PlaceSource } from '../models/place';

/**
 * On Home: asks a signed-in student who has not picked a place yet (e.g. after
 * Google sign-in, which skips the code step) to pick one. Hidden otherwise.
 */
export function PlaceCard({ source: sourceProp }: { source?: PlaceSource }) {
  const [source] = useState<PlaceSource>(() => sourceProp ?? createPlaceSource());
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let live = true;
    void source.current().then((result) => {
      if (live) setMissing(result.ok && result.summary.place === null);
    });
    return () => {
      live = false;
    };
  }, [source]);

  if (!missing) return null;
  return (
    <section
      aria-labelledby="place-h"
      className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-center"
    >
      <span className="bg-note-bg text-link grid size-11 flex-none place-items-center rounded-[12px]">
        <GraduationCap className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="place-h" className="text-[17px] font-bold">
          Pick your course
        </h2>
        <p className="text-ink-2 text-[15px]">
          Tell us your university, programme and year to see your course units.
        </p>
      </div>
      <Link
        href={ReturnTo.append(SiteRoutes.place, SiteRoutes.appHome)}
        className="btn btn-sun flex-none"
      >
        Pick your course
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
