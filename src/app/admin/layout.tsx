import { Suspense } from 'react';
import { AppShell, NavItem } from '@/components/AppShell';
import { requireRole } from '@/lib/auth';

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/admin', icon: 'dashboard' },
  { label: 'Users Management', href: '/admin/users', icon: 'users' },
  { label: 'Pending Activities', href: '/admin/activities', icon: 'activities' },
  { label: 'Attendance', href: '/admin/attendance', icon: 'attendance' },
  { label: 'Reports', href: '/admin/reports', icon: 'reports' },
  { label: 'Profile', href: '/admin/profile', icon: 'profile' },
];

async function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(['admin']);
  return (
    <AppShell profile={profile} navItems={ADMIN_NAV}>
      {children}
    </AppShell>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Admin portal...</div>}>
      <AdminAuthGate>{children}</AdminAuthGate>
    </Suspense>
  );
}
