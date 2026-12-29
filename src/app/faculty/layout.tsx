import { Suspense } from 'react';
import { FacultyShell } from '@/components/FacultyShell';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

async function FacultyAuthGate({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(['faculty']);
  const supabase = await createClient();

  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_id', profile.id)
    .eq('is_read', false);

  return (
    <FacultyShell profile={profile} initialUnread={count ?? 0}>
      {children}
    </FacultyShell>
  );
}

export default function FacultyLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Faculty portal...</div>}>
      <FacultyAuthGate>{children}</FacultyAuthGate>
    </Suspense>
  );
}
