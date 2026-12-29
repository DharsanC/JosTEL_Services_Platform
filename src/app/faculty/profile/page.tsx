import { ProfileForm } from '@/components/ProfileForm';
import { requireRole } from '@/lib/auth';

export default async function FacultyProfilePage() {
  const profile = await requireRole(['faculty']);
  return <ProfileForm initialProfile={profile} />;
}
