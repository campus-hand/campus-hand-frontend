import type { Metadata } from 'next';
import { StudentIdScreen } from '@/features/verify/components/student-id-screen';

export const metadata: Metadata = {
  title: 'Verify with your student ID',
};

/** Verify with a photo of a student ID or admission letter, checked by a moderator (AUTH-09). */
export default function StudentIdPage() {
  return <StudentIdScreen />;
}
