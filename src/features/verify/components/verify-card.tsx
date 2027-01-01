'use client';

import { ArrowRight, BadgeCheck, Clock } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { createVerifySource } from '../models/create-verify-source';
import type { VerifySource } from '../models/verification';

/**
 * On Home: reminds a student who picked a place but chose "Later" to verify
 * (AUTH-07). Hidden before a place is picked (the place card asks for that)
 * and once verified.
 */
export function VerifyCard({ source: sourceProp }: { source?: VerifySource }) {
  const [source] = useState<VerifySource>(() => sourceProp ?? createVerifySource());
  const [institution, setInstitution] = useState<string | null>(null);
  /** A photo is with a moderator: say so rather than ask again. */
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    let live = true;
    void source.status().then((result) => {
      if (!live || !result.ok) return;
      const { institution: place, verified, idCheck } = result.status;
      setInstitution(place && !verified ? place.name : null);
      setWaiting(idCheck?.status === 'open');
    });
    return () => {
      live = false;
    };
  }, [source]);

  if (!institution) return null;
  if (waiting) {
    return (
      <section aria-labelledby="verify-h" className="panel flex gap-3 p-5">
        <span className="bg-note-bg text-link grid size-11 flex-none place-items-center rounded-[12px]">
          <Clock className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          {/* TODO(content): waiting card copy. */}
          <h2 id="verify-h" className="text-[17px] font-bold">
            Checking your student ID
          </h2>
          <p className="text-ink-2 text-[15px]">
            A moderator usually checks it within a day.{' '}
            <Link
              href={ReturnTo.append(SiteRoutes.verifyStudentId, SiteRoutes.appHome)}
              className="text-link inline-flex min-h-11 items-center font-bold"
            >
              See the check
            </Link>
          </p>
        </div>
      </section>
    );
  }
  return (
    <section
      aria-labelledby="verify-h"
      className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-center"
    >
      <span className="bg-note-bg text-link grid size-11 flex-none place-items-center rounded-[12px]">
        <BadgeCheck className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        {/* TODO(content): reminder card copy. */}
        <h2 id="verify-h" className="text-[17px] font-bold">
          Verify you are a student
        </h2>
        <p className="text-ink-2 text-[15px]">
          Show you study at {institution} to comment, rate, message tutors and earn invite rewards.
        </p>
      </div>
      <Link
        href={ReturnTo.append(SiteRoutes.verifyStudent, SiteRoutes.appHome)}
        className="btn btn-sun flex-none"
      >
        Verify now
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
