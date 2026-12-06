import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { ChooseMethodScreen } from '@/features/pro/components/choose-method-screen';
import { planCatalog } from '@/features/pro/components/plan-catalog';

export const metadata: Metadata = { title: 'Choose how to pay' };

export default function ChooseHowToPayPage({ searchParams }: PageProps<'/pro/pay'>) {
  return (
    <Suspense fallback={<ScreenLoading label="Opening payment" />}>
      {searchParams.then(({ plan }) => (
        <ChooseMethodScreen plan={planCatalog.find(typeof plan === 'string' ? plan : '')} />
      ))}
    </Suspense>
  );
}
