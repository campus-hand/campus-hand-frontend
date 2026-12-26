import { connection } from 'next/server';
import { AuthLayout } from '@/features/auth/components/auth-layout';

// A blocking route: no prerendered shell, so every script can carry the nonce.
export const instant = false;

export default async function AuthGroupLayout({ children }: LayoutProps<'/'>) {
  // Rendered per request so Next can put the proxy's CSP nonce on every script.
  await connection();
  return <AuthLayout>{children}</AuthLayout>;
}
