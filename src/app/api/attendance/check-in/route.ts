import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { evaluateCheckInIST } from '@/lib/attendance-rules';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTodayISTDateString } from '@/lib/time';

export async function POST() {
  const auth = await requireApiRole(['squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const now = new Date();
  const evaluation = evaluateCheckInIST(now);
  if (!evaluation.allowed) {
    return NextResponse.json(
      { error: evaluation.reason || 'Check-in is currently closed.' },
      { status: 403 }
    );
  }

  const todayIST = getTodayISTDateString(now);
  const adminClient = createAdminClient();

  const { data: existing } = await adminClient
    .from('attendance_logs')
    .select('*')
    .eq('squaddie_id', profile.id)
    .eq('attendance_date', todayIST)
    .maybeSingle();

  if (existing?.check_in_at) {
    return NextResponse.json(
      { error: 'You have already checked in today.' },
      { status: 409 }
    );
  }

  const payload = {
    squaddie_id: profile.id,
    attendance_date: todayIST,
    shift: evaluation.shift,
    check_in_at: now.toISOString(),
    check_out_at: null,
    total_hours: null,
    status: evaluation.status,
  };

  const { data, error } = existing
    ? await adminClient
        .from('attendance_logs')
        .update(payload)
        .eq('id', existing.id)
        .select('*')
        .single()
    : await adminClient.from('attendance_logs').insert(payload).select('*').single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'You have already checked in today.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ attendance: data });
}
