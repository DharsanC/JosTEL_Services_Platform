import { Suspense } from 'react';
import { SquaddieShell } from '@/components/SquaddieShell';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getTodayISTBoundsIso } from '@/lib/time';

async function SquaddieAuthGate({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(['squaddie']);
  const supabase = await createClient();
  const { todayIST, startIso, endIso } = getTodayISTBoundsIso();

  const [{ data: todayAtt }, { count }] = await Promise.all([
    supabase
      .from('attendance_logs')
      .select('check_in_at, check_out_at')
      .eq('squaddie_id', profile.id)
      .eq('attendance_date', todayIST)
      .maybeSingle(),
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', profile.id)
      .eq('is_read', false)
      .gte('created_at', startIso)
      .lt('created_at', endIso),
  ]);

  const isCheckedIn = Boolean(todayAtt?.check_in_at && !todayAtt?.check_out_at);

  return (
    <SquaddieShell
      profile={profile}
      initialCheckedIn={isCheckedIn}
      initialUnread={count ?? 0}
    >
      {children}
    </SquaddieShell>
  );
}

export default function SquaddieLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Squaddie portal...</div>}>
      <SquaddieAuthGate>{children}</SquaddieAuthGate>
    </Suspense>
  );
}
