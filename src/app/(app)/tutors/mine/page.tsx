import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { requestTimeMs } from '@/features/student-app/data';
import { MyTutoringScreen } from '@/features/tutors/components/my-tutoring-screen';

export const metadata: Metadata = { title: 'My tutoring' };

/** "Answer by" and "no answer" depend on the time now, so it renders per request. */
async function MyTutoring() {
  const nowMs = await requestTimeMs();
  return <MyTutoringScreen nowMs={nowMs} />;
}

export default function MyTutoringPage() {
  return (
    <Suspense fallback={<ScreenLoading label="Loading your tutoring" />}>
      <MyTutoring />
    </Suspense>
  );
}
