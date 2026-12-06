import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { ProScreen } from '@/features/pro/components/pro-screen';
import { planCatalog } from '@/features/pro/components/plan-catalog';
import { getViewer, requestTimeMs } from '@/features/student-app/data';

export const metadata: Metadata = { title: 'Pro' };

async function Pro({ plan }: { plan: string }) {
  const nowMs = await requestTimeMs(); // renewal and end dates count from today
  const viewer = await getViewer();
  return (
    <ProScreen
      planId={planCatalog.find(plan).id}
      credits={viewer.credits}
      isPro={viewer.isPro}
      nowMs={nowMs}
    />
  );
}

/** ?plan=week|month|semester picks the plan (1 month by default). */
export default function ProPage({ searchParams }: PageProps<'/pro'>) {
  return (
    <Suspense fallback={<ScreenLoading label="Opening Pro" />}>
      {searchParams.then(({ plan }) => (
        <Pro plan={typeof plan === 'string' ? plan : ''} />
      ))}
    </Suspense>
  );
}
