import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTodayISTBoundsIso } from '@/lib/time';

export async function GET() {
  const auth = await requireApiRole(['admin', 'coordinator', 'faculty', 'squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const { startIso, endIso } = getTodayISTBoundsIso();
  const adminClient = createAdminClient();
  const { data, error } = await adminClient
    .from('notifications')
    .select('*')
    .eq('recipient_id', profile.id)
    .gte('created_at', startIso)
    .lt('created_at', endIso)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ notifications: data ?? [] });
}

export async function PATCH(request: Request) {
  const auth = await requireApiRole(['admin', 'coordinator', 'faculty', 'squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  try {
    const body = await request.json();
    const id = typeof body?.id === 'string' ? body.id : '';
    const markAll = Boolean(body?.markAll);

    const adminClient = createAdminClient();
    if (markAll) {
      await adminClient
        .from('notifications')
        .update({ is_read: true })
        .eq('recipient_id', profile.id)
        .eq('is_read', false);
      return NextResponse.json({ ok: true });
    }

    if (id) {
      await adminClient
        .from('notifications')
        .update({ is_read: true })
        .eq('id', id)
        .eq('recipient_id', profile.id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Specify id or markAll.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
