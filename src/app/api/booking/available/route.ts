import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTodayISTDateString } from '@/lib/time';
import {
  Profile,
  SERVICE_TYPES,
  WorkAssignedSquaddieItem,
} from '@/types/database';

export async function GET() {
  const auth = await requireApiRole(['faculty', 'admin']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const todayIST = getTodayISTDateString();
  const adminClient = createAdminClient();

  const [
    { data: activeAttendance, error: attErr },
    { data: myBookings, error: bookErr },
    { data: todayAbsences },
    { data: todayAbsentLogs },
  ] = await Promise.all([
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
        'id, squaddie_id, service_type, request_date, start_time, end_time, squaddie:profiles!service_requests_squaddie_id_fkey(id, username, full_name, dno, department, phone, is_active)'
      )
      .eq('faculty_id', profile.id)
      .gte('request_date', todayIST)
      .not('status', 'in', '("Rejected","Cancelled")')
      .order('request_date', { ascending: true })
      .order('start_time', { ascending: true }),
    adminClient
      .from('absence_requests')
      .select('squaddie_id')
      .eq('absence_date', todayIST),
    adminClient
      .from('attendance_logs')
      .select('squaddie_id')
      .eq('attendance_date', todayIST)
      .eq('status', 'Absent'),
  ]);

  if (attErr) {
    return NextResponse.json({ error: attErr.message }, { status: 500 });
  }
  if (bookErr) {
    return NextResponse.json({ error: bookErr.message }, { status: 500 });
  }

  const absentTodayIds = new Set<string>([
    ...(todayAbsences ?? []).map((r) => r.squaddie_id),
    ...(todayAbsentLogs ?? []).map((r) => r.squaddie_id),
  ]);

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

  const myActiveBookings: Array<{
    id: string;
    squaddie_id: string;
    service_type: string;
    request_date: string;
    start_time: string;
    end_time: string;
  }> = [];

  // Deduplicated today-only list of active, non-absent Squaddies booked by this Faculty
  const mySquaddieMap = new Map<string, WorkAssignedSquaddieItem>();

  for (const row of myBookings ?? []) {
    const sq = Array.isArray(row.squaddie) ? row.squaddie[0] : row.squaddie;
    myActiveBookings.push({
      id: row.id,
      squaddie_id: row.squaddie_id,
      service_type: row.service_type,
      request_date: row.request_date,
      start_time: row.start_time,
      end_time: row.end_time,
    });

    if (
      row.request_date === todayIST &&
      sq &&
      sq.is_active &&
      !absentTodayIds.has(row.squaddie_id) &&
      !mySquaddieMap.has(row.squaddie_id)
    ) {
      mySquaddieMap.set(row.squaddie_id, {
        squaddie_id: row.squaddie_id,
        name: sq.full_name || sq.username || 'Squaddie',
        dno: sq.dno || '—',
        department: sq.department || '—',
        phone: sq.phone?.trim() || 'Not provided',
      });
    }
  }

  return NextResponse.json({
    date: todayIST,
    grouped,
    myActiveBookings,
    workAssignedSquaddies: Array.from(mySquaddieMap.values()),
    totalAvailable: availableSquaddies.length,
  });
}
