import { ProfileForm } from '@/components/ProfileForm';
import { requireRole } from '@/lib/auth';

export default async function SquaddieProfilePage() {
  const profile = await requireRole(['squaddie']);
  return <ProfileForm initialProfile={profile} />;
}
