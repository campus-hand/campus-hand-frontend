import type { Metadata } from 'next';
import { RewardsScreen } from '@/features/rewards/components/rewards-screen';

export const metadata: Metadata = { title: 'Rewards' };

export default function RewardsPage() {
  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-7 px-5 pt-6 pb-10 sm:px-8 lg:px-10 lg:pt-10">
      <header>
        <h1 className="display text-[clamp(52px,7vw,84px)]">Rewards</h1>
        {/* TODO(content): invite-friends weeks join this screen when referrals are built. */}
        <p className="text-ink-2 mt-1 text-[17px]">
          Points and badges for the notes, past papers and books you share.
        </p>
      </header>
      <RewardsScreen />
    </div>
  );
}
