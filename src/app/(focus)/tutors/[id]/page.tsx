import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { getTermUnits, getViewer } from '@/features/student-app/data';
import { TutorProfileScreen } from '@/features/tutors/components/tutor-profile-screen';

export const metadata: Metadata = { title: 'Tutor' };

/** The profile loads in the browser (the API needs the student's session). */
async function Profile({ id }: { id: string }) {
  const viewer = await getViewer();
  const { units } = await getTermUnits(viewer.studyPlace);
  return <TutorProfileScreen id={id} unitCodes={units.map((u) => u.code)} />;
}

export default function TutorPage({ params }: PageProps<'/tutors/[id]'>) {
  return (
    <Suspense fallback={<ScreenLoading label="Opening the tutor's profile" />}>
      {params.then(({ id }) => (
        <Profile id={id.slice(0, 80)} />
      ))}
    </Suspense>
  );
}
