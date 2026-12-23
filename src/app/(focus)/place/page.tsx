import type { Metadata } from 'next';
import { PlacePicker } from '@/features/place/components/place-picker';

export const metadata: Metadata = {
  title: 'Your course',
};

/** Pick or change your institution, programme, year and semester. */
export default function PlacePage() {
  return <PlacePicker />;
}
