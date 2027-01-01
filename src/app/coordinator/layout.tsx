import { Suspense } from 'react';
import { AppShell, NavItem } from '@/components/AppShell';
import { requireRole } from '@/lib/auth';

const COORDINATOR_NAV: NavItem[] = [
  { label: 'Faculty Management', href: '/coordinator', icon: 'users' },
  { label: 'Payroll', href: '/coordinator/payroll', icon: 'payroll' },
  { label: 'Absence Requests', href: '/coordinator/absences', icon: 'absences' },
  { label: 'Settings', href: '/coordinator/settings', icon: 'profile' },
];

async function CoordinatorAuthGate({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(['coordinator']);
  return (
    <AppShell profile={profile} navItems={COORDINATOR_NAV}>
      {children}
    </AppShell>
  );
}

export default function CoordinatorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={<div className="p-8 text-sm text-slate-500">Loading Co-Ordinator portal...</div>}
    >
      <CoordinatorAuthGate>{children}</CoordinatorAuthGate>
    </Suspense>
  );
}
