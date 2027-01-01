import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { computeHoursBetween, getTodayISTDateString } from '@/lib/time';

export async function POST() {
  const auth = await requireApiRole(['squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const now = new Date();
  const todayIST = getTodayISTDateString(now);
  const adminClient = createAdminClient();

  const { data: existing, error: fetchErr } = await adminClient
    .from('attendance_logs')
    .select('*')
    .eq('squaddie_id', profile.id)
    .eq('attendance_date', todayIST)
    .maybeSingle();

  if (fetchErr || !existing || !existing.check_in_at) {
    return NextResponse.json(
      { error: 'You have not checked in today.' },
      { status: 400 }
    );
  }

  if (existing.check_out_at) {
    return NextResponse.json(
      { error: 'You have already checked out today.' },
      { status: 409 }
    );
  }

  const checkOutIso = now.toISOString();
  const totalHours = computeHoursBetween(existing.check_in_at, checkOutIso);

  const { data, error } = await adminClient
    .from('attendance_logs')
    .update({
      check_out_at: checkOutIso,
      total_hours: totalHours,
    })
    .eq('id', existing.id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ attendance: data });
}
