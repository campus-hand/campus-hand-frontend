import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { AiPrivacySettings } from '@/features/magezi/components/ai-privacy-settings';
import { PlaceSettings } from '@/features/place/components/place-settings';
import { ProSettings } from '@/features/pro/components/pro-settings';
import { requestTimeMs } from '@/features/student-app/data';

export const metadata: Metadata = { title: 'Settings' };

async function Settings() {
  const nowMs = await requestTimeMs(); // whether Pro still runs counts from now
  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-7 px-5 pt-6 pb-10 sm:px-8 lg:pt-10">
      <header>
        <h1 className="display text-[clamp(52px,7vw,84px)]">Settings</h1>
        {/* TODO(content): more settings (profile, notifications) join Pro here. */}
      </header>
      <PlaceSettings />
      <ProSettings nowMs={nowMs} />
      <AiPrivacySettings />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<ScreenLoading label="Opening settings" />}>
      <Settings />
    </Suspense>
  );
}
