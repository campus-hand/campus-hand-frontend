import type { Metadata } from 'next';
import { VerifyScreen } from '@/features/verify/components/verify-screen';

export const metadata: Metadata = {
  title: 'Verify you are a student',
};

/** Verify with a code sent to a university email (AUTH-08). */
export default function VerifyPage() {
  return <VerifyScreen />;
}
