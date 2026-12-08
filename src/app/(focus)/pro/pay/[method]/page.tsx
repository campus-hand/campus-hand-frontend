import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { PayScreen } from '@/features/pro/components/pay-screen';
import { planCatalog } from '@/features/pro/components/plan-catalog';
import { isOfferedMethod, OFFERED_METHODS } from '@/features/pro/models/payment';
import { requestTimeMs } from '@/features/student-app/data';

export async function generateMetadata({
  params,
}: PageProps<'/pro/pay/[method]'>): Promise<Metadata> {
  const { method } = await params;
  const found = OFFERED_METHODS.find((m) => m.id === method);
  return { title: found ? `Pay with ${found.title}` : 'Pay' };
}

async function Pay({ method, plan }: { method: string; plan: string }) {
  if (!isOfferedMethod(method)) notFound(); // Chipper Cash is hidden at launch
  const nowMs = await requestTimeMs(); // renewal and end dates count from today
  return <PayScreen method={method} planId={planCatalog.find(plan).id} nowMs={nowMs} />;
}

export default function PayPage({ params, searchParams }: PageProps<'/pro/pay/[method]'>) {
  return (
    <Suspense fallback={<ScreenLoading label="Opening payment" />}>
      {Promise.all([params, searchParams]).then(([{ method }, { plan }]) => (
        <Pay method={method} plan={typeof plan === 'string' ? plan : ''} />
      ))}
    </Suspense>
  );
}
