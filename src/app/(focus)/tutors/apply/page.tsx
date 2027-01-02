import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { getProgrammeUnits, getViewer } from '@/features/student-app/data';
import { ApplyScreen } from '@/features/tutors/components/apply-screen';

export const metadata: Metadata = { title: 'Apply to tutor' };

async function Apply() {
  const viewer = await getViewer();
  const units = await getProgrammeUnits(viewer.studyPlace);
  return <ApplyScreen units={units} />;
}

export default function ApplyPage() {
  return (
    <Suspense fallback={<ScreenLoading label="Opening the application" />}>
      <Apply />
    </Suspense>
  );
}
