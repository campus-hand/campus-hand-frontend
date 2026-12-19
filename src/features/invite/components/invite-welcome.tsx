'use client';

import { BookOpen, Check, FileText, Library, Sparkles, Star } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Logo } from '@/components/brand/logo';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { createInviteSource } from '../models/create-invite-source';
import { type InviteSource, type InviterResult, normaliseCode } from '../models/invite';

/** TODO(content): "what you get" lines (from the design, without the numbers the API owns). */
const GETS = [
  {
    icon: Star,
    title: 'Free Pro days from the invite',
    line: 'Once you confirm your email or phone',
  },
  {
    icon: FileText,
    title: 'Past papers for your course units',
    line: 'Sorted by year and semester',
  },
  {
    icon: BookOpen,
    title: 'Notes from verified students and lecturers',
    line: 'Checked before they go up',
  },
  { icon: Sparkles, title: 'Magezi explains any question', line: 'A few free questions every day' },
  {
    icon: Library,
    title: 'A shelf for your course units',
    line: 'Add notes and past papers to find them fast',
  },
] as const;

/** The page an invite link opens: who invited the friend, and how to join. */
export function InviteWelcome({
  code,
  source: sourceProp,
}: {
  code: string;
  source?: InviteSource;
}) {
  const [source] = useState<InviteSource>(() => sourceProp ?? createInviteSource());
  const [result, setResult] = useState<InviterResult | null>(null);
  const [round, setRound] = useState(0);
  const clean = normaliseCode(code);

  useEffect(() => {
    let live = true;
    void source.inviter(clean).then((r) => {
      if (live) setResult(r);
    });
    return () => {
      live = false;
    };
  }, [source, clean, round]);

  const next = SiteRoutes.inviteWith(clean);
  const join = ReturnTo.append(SiteRoutes.signup, next);
  const login = ReturnTo.append(SiteRoutes.login, next);

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-7 px-5 pt-5 pb-12">
      <header className="flex items-center justify-between gap-3">
        <Logo size={40} wordmarkClassName="text-[23px]" />
        <Link href={login} className="btn btn-line">
          Log in
        </Link>
      </header>

      <main id="app-main" className="flex flex-col gap-7">
        {result === null ? (
          <p role="status" className="text-ink-2 text-[15.5px]">
            Opening your invite…
          </p>
        ) : !result.ok && result.problem === 'network' ? (
          <div role="alert" className="panel flex flex-col items-start gap-3 p-5">
            <p className="text-[15.5px]">
              We could not reach Campus Hand. Check your connection and try again.
            </p>
            <button type="button" className="btn btn-line" onClick={() => setRound((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : !result.ok ? (
          <section className="flex flex-col items-start gap-4">
            <h1 className="display text-[clamp(44px,11vw,64px)]">This invite link does not work</h1>
            <p className="text-ink-2 text-[16.5px]">
              Check the link with the friend who sent it. You can still join Campus Hand free.
            </p>
            <Link href={SiteRoutes.signup} className="btn btn-sun">
              Join free
            </Link>
          </section>
        ) : (
          <>
            <section className="flex flex-col items-start gap-4">
              <span className="sticker text-[14px] font-bold">Invited you</span>
              <h1 className="display text-[clamp(48px,12vw,72px)]">
                {result.firstName} invited you to Campus Hand
              </h1>
              <p className="text-ink-2 text-[17px]">
                Past papers, notes and exam help for your course units, from students at your
                university.
              </p>
              {/* TODO(content): the design shows "+2 days of Pro"; the number is the API's, not public here yet. */}
              <p className="bg-forest text-on-forest rounded-[14px] px-4 py-3 text-[16px] font-bold shadow-[inset_0_0_0_2px_var(--edge),3px_3px_0_var(--drop)]">
                Free Pro days when you confirm your email or phone
              </p>
            </section>

            <section aria-labelledby="join-h" className="panel flex flex-col gap-3 p-5">
              <h2 id="join-h" className="display text-[30px]">
                Join free
              </h2>
              <Link href={join} className="btn btn-sun w-full">
                Join free with {result.firstName}’s invite
              </Link>
              <Link href={login} className="btn btn-line w-full">
                I already have an account
              </Link>
              <p className="text-ink-2 text-[14.5px]">
                Invites are for new accounts. After you join, confirm your email or phone and use{' '}
                {result.firstName}’s invite to get your free Pro days.
              </p>
            </section>

            <section aria-labelledby="gets-h" className="flex flex-col gap-3">
              <h2 id="gets-h" className="display text-[30px]">
                What you get
              </h2>
              <ul className="flex flex-col gap-2.5">
                {GETS.map(({ icon: Icon, title, line }) => (
                  <li key={title} className="panel flex items-start gap-3 p-4">
                    <span className="bg-sun text-on-sun grid size-9 flex-none place-items-center rounded-[11px] shadow-[inset_0_0_0_2px_var(--edge)]">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-[15.5px] font-bold">{title}</span>
                      <span className="text-ink-2 block text-[14px]">{line}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>

      <footer className="text-ink-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px]">
        <Link href={SiteRoutes.help} className="inline-flex min-h-11 items-center">
          Help centre
        </Link>
        <Link href={SiteRoutes.terms} className="inline-flex min-h-11 items-center">
          Terms
        </Link>
        <Link href={SiteRoutes.privacy} className="inline-flex min-h-11 items-center">
          Privacy
        </Link>
        <span className="inline-flex items-center gap-1">
          <Check className="size-4" aria-hidden="true" />© 2026 Campus Hand · Made in Kampala
        </span>
      </footer>
    </div>
  );
}
