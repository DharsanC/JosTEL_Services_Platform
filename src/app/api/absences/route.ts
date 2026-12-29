import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTodayISTDateString } from '@/lib/time';

export async function GET() {
  const auth = await requireApiRole(['admin', 'coordinator', 'squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const adminClient = createAdminClient();
  let query = adminClient
    .from('absence_requests')
    .select(
      '*, squaddie:profiles!absence_requests_squaddie_id_fkey(id, username, full_name, dno, department)'
    )
    .order('created_at', { ascending: false });

  if (profile.role === 'squaddie') {
    query = query.eq('squaddie_id', profile.id);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ absences: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(['squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  try {
    const body = await request.json();
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';

    if (reason.length < 3) {
      return NextResponse.json(
        { error: 'Please provide a clear reason for your absence.' },
        { status: 400 }
      );
    }

    const todayIST = getTodayISTDateString();
    const adminClient = createAdminClient();

    const { data, error } = await adminClient
      .from('absence_requests')
      .insert({
        squaddie_id: profile.id,
        absence_date: todayIST,
        reason,
        status: 'Submitted',
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Record today's attendance as Absent if not already checked in
    const { data: existingAtt } = await adminClient
      .from('attendance_logs')
      .select('id, check_in_at')
      .eq('squaddie_id', profile.id)
      .eq('attendance_date', todayIST)
      .maybeSingle();

    if (!existingAtt) {
      await adminClient.from('attendance_logs').insert({
        squaddie_id: profile.id,
        attendance_date: todayIST,
        status: 'Absent',
        total_hours: 0,
        notes: 'Submitted absence permission',
      });
    }

    return NextResponse.json({ absence: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiRole(['admin', 'coordinator']);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const id = typeof body?.id === 'string' ? body.id : '';
    const status = body?.status === 'Acknowledged' ? 'Acknowledged' : 'Submitted';

    if (!id) {
      return NextResponse.json({ error: 'Absence ID is required.' }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from('absence_requests')
      .update({ status })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ absence: data });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
