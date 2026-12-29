import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

const SESSION_TTL_MS = 65 * 1000;

export async function GET() {
  const auth = await requireApiRole(['admin']);
  if (auth.error) return auth.error;

  const adminClient = createAdminClient();
  const cutoffIso = new Date(Date.now() - SESSION_TTL_MS).toISOString();

  // Remove expired sessions (>65s without heartbeat)
  await adminClient.from('active_sessions').delete().lt('last_seen_at', cutoffIso);

  const { data, error } = await adminClient
    .from('active_sessions')
    .select('user_id, role')
    .gte('last_seen_at', cutoffIso);

  if (error) {
    return NextResponse.json({ squaddie: 0, faculty: 0, coordinator: 0 });
  }

  let squaddie = 0;
  let faculty = 0;
  let coordinator = 0;
  for (const row of data ?? []) {
    if (row.role === 'squaddie') squaddie += 1;
    else if (row.role === 'faculty') faculty += 1;
    else if (row.role === 'coordinator') coordinator += 1;
  }

  return NextResponse.json({ squaddie, faculty, coordinator });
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
