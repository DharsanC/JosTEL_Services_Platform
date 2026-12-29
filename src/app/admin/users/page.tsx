import { UserManagementClient } from '@/components/UserManagementClient';
import { requireRole } from '@/lib/auth';

export default async function AdminUsersPage() {
  const profile = await requireRole(['admin']);
  return <UserManagementClient mode="admin" currentUserId={profile.id} />;
}
