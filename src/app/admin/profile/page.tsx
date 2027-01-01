import { ProfileForm } from '@/components/ProfileForm';
import { requireRole } from '@/lib/auth';

export default async function AdminProfilePage() {
  const profile = await requireRole(['admin']);
  return <ProfileForm initialProfile={profile} />;
}
