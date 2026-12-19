import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { InviteWelcome } from '@/features/invite/components/invite-welcome';

/** What WhatsApp and SMS link previews show (the inviter's name is read after load). */
export const metadata: Metadata = {
  title: 'You are invited to Campus Hand',
  description: 'Past papers, notes and exam help for your course units. Join free.',
  openGraph: {
    title: 'You are invited to Campus Hand',
    description: 'Past papers, notes and exam help for your course units. Join free.',
  },
};

export default function InviteLinkPage({ params }: PageProps<'/i/[code]'>) {
  return (
    <Suspense fallback={<ScreenLoading label="Opening your invite" />}>
      {params.then(({ code }) => (
        <InviteWelcome code={code} />
      ))}
    </Suspense>
  );
}
