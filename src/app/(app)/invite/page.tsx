import type { Metadata } from 'next';
import { InviteScreen } from '@/features/invite/components/invite-screen';

export const metadata: Metadata = { title: 'Invite friends' };

export default function InvitePage() {
  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-7 px-5 pt-6 pb-10 sm:px-8 lg:px-10 lg:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-ink-2 text-[13px] font-bold tracking-[.09em] uppercase">
            Invite friends
          </p>
          <h1 className="display text-[clamp(52px,7vw,84px)]">Bring your coursemates</h1>
        </div>
        <a
          href="#how-it-works"
          className="underline-link inline-flex min-h-11 items-center font-bold"
        >
          How it works
        </a>
      </header>
      <InviteScreen />
    </div>
  );
}
