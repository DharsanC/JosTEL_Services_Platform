import { UserManagementClient } from '@/components/UserManagementClient';
import { requireRole } from '@/lib/auth';

export default async function CoordinatorFacultyPage() {
  await requireRole(['coordinator']);
  return <UserManagementClient mode="coordinator" />;
}
