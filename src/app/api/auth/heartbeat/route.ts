import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTodayISTDateString } from '@/lib/time';

const SESSION_TTL_MS = 65 * 1000;

export async function GET() {
  const auth = await requireApiRole(['admin']);
  if (auth.error) return auth.error;

  const adminClient = createAdminClient();
  const cutoffIso = new Date(Date.now() - SESSION_TTL_MS).toISOString();
  const todayIST = getTodayISTDateString();

  // Remove expired login sessions (>65s without heartbeat)
  await adminClient.from('active_sessions').delete().lt('last_seen_at', cutoffIso);

  const [{ data: sessionRows }, { data: checkedInRows }] = await Promise.all([
    adminClient
      .from('active_sessions')
      .select('user_id, role')
      .gte('last_seen_at', cutoffIso),
    adminClient
      .from('attendance_logs')
      .select('squaddie_id, squaddie:profiles!attendance_logs_squaddie_id_fkey(is_active)')
      .eq('attendance_date', todayIST)
      .not('check_in_at', 'is', null)
      .is('check_out_at', null),
  ]);

  const checkedInSquaddieIds = new Set(
    (checkedInRows ?? [])
      .filter((r) => {
        const sq = Array.isArray(r.squaddie) ? r.squaddie[0] : r.squaddie;
        return sq?.is_active !== false;
      })
      .map((r) => r.squaddie_id)
  );

  let faculty = 0;
  let coordinator = 0;
  for (const row of sessionRows ?? []) {
    if (row.role === 'faculty') faculty += 1;
    else if (row.role === 'coordinator') coordinator += 1;
  }

  return NextResponse.json({
    squaddie: checkedInSquaddieIds.size,
    faculty,
    coordinator,
  });
}

export async function POST() {
  const auth = await requireApiRole(['admin', 'coordinator', 'faculty', 'squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const adminClient = createAdminClient();
  const nowIso = new Date().toISOString();

  await adminClient.from('active_sessions').upsert(
    {
      user_id: profile.id,
      role: profile.role,
      last_seen_at: nowIso,
    },
    { onConflict: 'user_id' }
  );

  return NextResponse.json({ ok: true });
}
