import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTodayISTDateString } from '@/lib/time';
import { SERVICE_TYPES } from '@/types/database';

const REQUEST_SELECT = `
  *,
  faculty:profiles!service_requests_faculty_id_fkey(id, username, full_name, department),
  squaddie:profiles!service_requests_squaddie_id_fkey(id, username, full_name, dno, department, skills)
`;

export async function GET(request: Request) {
  const auth = await requireApiRole(['admin', 'faculty', 'squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope') ?? '';
  const column = searchParams.get('column') ?? '';
  const pageParam = searchParams.get('page');
  const pageSizeParam = searchParams.get('pageSize');

  const adminClient = createAdminClient();
  const todayIST = getTodayISTDateString();

  // Promote accepted Scheduled requests whose date is today or earlier to Pending Task
  await adminClient
    .from('service_requests')
    .update({ status: 'Pending Task' })
    .eq('status', 'Scheduled')
    .lte('request_date', todayIST);

  let query = adminClient
    .from('service_requests')
    .select(REQUEST_SELECT, column ? { count: 'exact' } : undefined)
    .neq('status', 'Cancelled')
    .order('created_at', { ascending: false });

  if (profile.role === 'faculty') {
    query = query.eq('faculty_id', profile.id);
  } else if (profile.role === 'squaddie') {
    query = query.eq('squaddie_id', profile.id);
    if (scope === 'squaddie_tasks') {
      query = query.in('status', [
        'Scheduled',
        'Pending Task',
        'In Progress',
        'Awaiting Confirmation',
        'Completed',
      ]);
    }
  } else if (profile.role === 'admin' && column) {
    if (column === 'pending_requests') {
      query = query.eq('status', 'Pending');
    } else if (column === 'pending_tasks') {
      query = query.in('status', ['Pending Task', 'In Progress', 'Awaiting Confirmation']);
    } else if (column === 'scheduled_tasks') {
      query = query.eq('status', 'Scheduled');
    }

    const page = Math.max(1, Number(pageParam ?? '1') || 1);
    const pageSize = Math.min(50, Math.max(1, Number(pageSizeParam ?? '5') || 5));
    const start = (page - 1) * pageSize;
    query = query.range(start, start + pageSize - 1);
  }

  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    requests: data ?? [],
    ...(column ? { total: count ?? 0 } : {}),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(['faculty']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  try {
    const body = await request.json();
    const squaddieId = typeof body.squaddie_id === 'string' ? body.squaddie_id : '';
    const serviceType = typeof body.service_type === 'string' ? body.service_type : '';
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim()
        : serviceType;
    const requiredSkill =
      typeof body.required_skill === 'string' && body.required_skill.trim()
        ? body.required_skill.trim()
        : serviceType;
    const description =
      typeof body.description === 'string' ? body.description.trim() : '';
    const requestDate =
      typeof body.request_date === 'string' ? body.request_date.trim() : '';
    const startTime = typeof body.start_time === 'string' ? body.start_time.trim() : '';
    const endTime = typeof body.end_time === 'string' ? body.end_time.trim() : '';

    if (!squaddieId) {
      return NextResponse.json({ error: 'Please select a Squaddie.' }, { status: 400 });
    }

    if (!(SERVICE_TYPES as readonly string[]).includes(serviceType)) {
      return NextResponse.json({ error: 'Invalid service type.' }, { status: 400 });
    }

    if (!description) {
      return NextResponse.json(
        { error: 'Please enter a work description.' },
        { status: 400 }
      );
    }

    const todayIST = getTodayISTDateString();
    if (!requestDate || requestDate < todayIST) {
      return NextResponse.json(
        { error: 'Booking date must be today or a future date.' },
        { status: 400 }
      );
    }

    if (!startTime || !endTime || endTime <= startTime) {
      return NextResponse.json(
        { error: 'End time must be after start time.' },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();

    // Verify Squaddie is active and currently checked in today
    const { data: squaddieProfile } = await adminClient
      .from('profiles')
      .select('id, username, role, is_active, skills')
      .eq('id', squaddieId)
      .single();

    if (!squaddieProfile || squaddieProfile.role !== 'squaddie' || !squaddieProfile.is_active) {
      return NextResponse.json({ error: 'Selected Squaddie is unavailable.' }, { status: 400 });
    }

    const { data: todayAtt } = await adminClient
      .from('attendance_logs')
      .select('check_in_at, check_out_at')
      .eq('squaddie_id', squaddieId)
      .eq('attendance_date', todayIST)
      .maybeSingle();

    if (!todayAtt?.check_in_at || todayAtt.check_out_at) {
      return NextResponse.json(
        { error: 'Only currently checked-in Squaddies can be booked.' },
        { status: 400 }
      );
    }

    // Check Rule 1.1 (one Squaddie per work) & Rule 1.2 (no double booking of Squaddie)
    // across all active bookings (including any legacy_exempt rows)
    const normalizedStart = startTime.length === 5 ? `${startTime}:00` : startTime;
    const normalizedEnd = endTime.length === 5 ? `${endTime}:00` : endTime;

    const [{ data: sameWorkConflicts }, { data: squaddieConflicts }] = await Promise.all([
      adminClient
        .from('service_requests')
        .select('id')
        .eq('faculty_id', profile.id)
        .eq('service_type', serviceType)
        .eq('request_date', requestDate)
        .not('status', 'in', '("Rejected","Cancelled")')
        .lt('start_time', normalizedEnd)
        .gt('end_time', normalizedStart)
        .limit(1),
      adminClient
        .from('service_requests')
        .select('id')
        .eq('squaddie_id', squaddieId)
        .eq('request_date', requestDate)
        .not('status', 'in', '("Rejected","Cancelled")')
        .lt('start_time', normalizedEnd)
        .gt('end_time', normalizedStart)
        .limit(1),
    ]);

    if (sameWorkConflicts && sameWorkConflicts.length > 0) {
      return NextResponse.json(
        {
          error:
            'You already have an active booking for this service and overlapping time period. Remove or wait for rejection before booking another Squaddie.',
        },
        { status: 409 }
      );
    }

    if (squaddieConflicts && squaddieConflicts.length > 0) {
      return NextResponse.json(
        {
          error:
            'This Squaddie is already booked for an overlapping time period on that date.',
        },
        { status: 409 }
      );
    }

    const { data: created, error: insertErr } = await adminClient
      .from('service_requests')
      .insert({
        faculty_id: profile.id,
        squaddie_id: squaddieId,
        service_type: serviceType,
        title,
        required_skill: requiredSkill,
        description,
        request_date: requestDate,
        start_time: startTime,
        end_time: endTime,
        status: 'Pending',
      })
      .select(REQUEST_SELECT)
      .single();

    if (insertErr) {
      if (insertErr.code === '23P01') {
        const msg = insertErr.message.includes('no_duplicate_faculty_work_booking')
          ? 'You already have an active booking for this service and overlapping time period.'
          : 'This Squaddie is already booked for an overlapping time period on that date.';
        return NextResponse.json({ error: msg }, { status: 409 });
      }
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    await adminClient.from('notifications').insert({
      recipient_id: squaddieId,
      sender_id: profile.id,
      request_id: created.id,
      type: 'request_created',
      title: 'New Faculty Request',
      message: `${profile.full_name || profile.username} requested "${title}" (${serviceType}) on ${requestDate}.`,
    });

    return NextResponse.json({ request: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
