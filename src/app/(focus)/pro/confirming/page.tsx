import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { ConfirmingScreen } from '@/features/pro/components/confirming-screen';

export const metadata: Metadata = { title: 'Confirming your payment' };

/**
 * Pesapal's return link: /pro/confirming?OrderTrackingId=…&OrderMerchantReference=<our payment id>.
 * Only our id is used; the status comes from the API, never from the link.
 */
export default function ConfirmingPage({ searchParams }: PageProps<'/pro/confirming'>) {
  return (
    <Suspense fallback={<ScreenLoading label="Confirming your payment" />}>
      {searchParams.then(({ OrderMerchantReference: reference }) => (
        <ConfirmingScreen reference={typeof reference === 'string' ? reference.trim() : ''} />
      ))}
    </Suspense>
  );
}
