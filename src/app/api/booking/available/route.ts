import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTodayISTDateString } from '@/lib/time';
import { AssignedWorkSlot, Profile, SERVICE_TYPES } from '@/types/database';

export async function GET() {
  const auth = await requireApiRole(['faculty', 'admin']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const todayIST = getTodayISTDateString();
  const adminClient = createAdminClient();

  // Only Squaddies currently checked in today (check_in_at IS NOT NULL AND check_out_at IS NULL)
  const [{ data: activeAttendance, error: attErr }, { data: activeBookings, error: bookErr }] =
    await Promise.all([
      adminClient
        .from('attendance_logs')
        .select(
          'squaddie_id, check_in_at, status, squaddie:profiles!attendance_logs_squaddie_id_fkey(id, username, full_name, dno, department, skills, preferred_tools, is_active)'
        )
        .eq('attendance_date', todayIST)
        .not('check_in_at', 'is', null)
        .is('check_out_at', null),
      adminClient
        .from('service_requests')
        .select(
          'id, squaddie_id, faculty_id, service_type, request_date, start_time, end_time, squaddie:profiles!service_requests_squaddie_id_fkey(username, full_name)'
        )
        .gte('request_date', todayIST)
        .not('status', 'in', '("Rejected","Cancelled")')
        .order('request_date', { ascending: true })
        .order('start_time', { ascending: true }),
    ]);

  if (attErr) {
    return NextResponse.json({ error: attErr.message }, { status: 500 });
  }
  if (bookErr) {
    return NextResponse.json({ error: bookErr.message }, { status: 500 });
  }

  const availableSquaddies: Array<
    Pick<
      Profile,
      'id' | 'username' | 'full_name' | 'dno' | 'department' | 'skills' | 'preferred_tools'
    > & { check_in_at: string | null }
  > = [];

  for (const row of activeAttendance ?? []) {
    const sq = Array.isArray(row.squaddie) ? row.squaddie[0] : row.squaddie;
    if (sq && sq.is_active) {
      availableSquaddies.push({
        id: sq.id,
        username: sq.username,
        full_name: sq.full_name,
        dno: sq.dno,
        department: sq.department,
        skills: sq.skills ?? [],
        preferred_tools: sq.preferred_tools ?? null,
        check_in_at: row.check_in_at,
      });
    }
  }

  const grouped: Record<string, typeof availableSquaddies> = {};
  for (const service of SERVICE_TYPES) {
    grouped[service] = availableSquaddies.filter((sq) => sq.skills.includes(service));
  }

  // Strictly strip all hidden fields (title, service_type, description, faculty_id)
  // for other Faculty's bookings in Assigned Works.
  const assignedWorks: AssignedWorkSlot[] = [];
  const myActiveBookings: Array<{
    id: string;
    squaddie_id: string;
    service_type: string;
    request_date: string;
    start_time: string;
    end_time: string;
  }> = [];

  for (const row of activeBookings ?? []) {
    const sq = Array.isArray(row.squaddie) ? row.squaddie[0] : row.squaddie;
    if (row.faculty_id === profile.id) {
      myActiveBookings.push({
        id: row.id,
        squaddie_id: row.squaddie_id,
        service_type: row.service_type,
        request_date: row.request_date,
        start_time: row.start_time,
        end_time: row.end_time,
      });
    } else {
      assignedWorks.push({
        id: row.id,
        squaddie_id: row.squaddie_id,
        squaddie_name: sq?.full_name || sq?.username || 'Squaddie',
        request_date: row.request_date,
        start_time: row.start_time,
        end_time: row.end_time,
      });
    }
  }

  return NextResponse.json({
    date: todayIST,
    grouped,
    assignedWorks,
    myActiveBookings,
    totalAvailable: availableSquaddies.length,
  });
}
