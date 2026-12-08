import type { Metadata } from 'next';
import { ChangeEmailScreen } from '@/features/auth/components/change-email-screen';

export const metadata: Metadata = {
  title: 'Change your email',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ChangeEmailScreen />;
}
