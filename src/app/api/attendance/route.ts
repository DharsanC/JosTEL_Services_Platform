import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTodayISTDateString } from '@/lib/time';

export async function GET(request: Request) {
  const auth = await requireApiRole(['admin', 'coordinator', 'squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const adminClient = createAdminClient();
  const todayIST = getTodayISTDateString();

  if (profile.role === 'squaddie') {
    const [{ data: todayLog }, { data: allLogs }, { data: todayAbsence }] = await Promise.all([
      adminClient
        .from('attendance_logs')
        .select('*')
        .eq('squaddie_id', profile.id)
        .eq('attendance_date', todayIST)
        .maybeSingle(),
      adminClient
        .from('attendance_logs')
        .select('status')
        .eq('squaddie_id', profile.id),
      adminClient
        .from('absence_requests')
        .select('*')
        .eq('squaddie_id', profile.id)
        .eq('absence_date', todayIST)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const presentCount = (allLogs ?? []).filter(
      (r) => r.status === 'Present' || r.status === 'Late'
    ).length;
    const absentCount = (allLogs ?? []).filter((r) => r.status === 'Absent').length;

    return NextResponse.json({
      todayLog: todayLog ?? null,
      presentCount,
      absentCount,
      todayAbsence: todayAbsence ?? null,
    });
  }

  // Admin / Coordinator view
  const { searchParams } = new URL(request.url);
  const search = (searchParams.get('search') ?? '').trim().toLowerCase();
  const department = (searchParams.get('department') ?? 'all').trim();
  const statusFilter = (searchParams.get('status') ?? 'all').trim();
  const todayOnly = searchParams.get('todayOnly') === 'true';

  let query = adminClient
    .from('attendance_logs')
    .select(
      '*, squaddie:profiles!attendance_logs_squaddie_id_fkey(id, username, full_name, dno, department)'
    )
    .order('attendance_date', { ascending: false })
    .order('check_in_at', { ascending: false });

  if (todayOnly) {
    query = query.eq('attendance_date', todayIST);
  }

  const { data: logs, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { data: activeSquaddies } = await adminClient
    .from('profiles')
    .select('id, username, full_name, dno, department')
    .eq('role', 'squaddie')
    .eq('is_active', true);

  const activeSquaddieIds = new Set((activeSquaddies ?? []).map((s) => s.id));
  const todayLogs = (logs ?? []).filter(
    (l) => l.attendance_date === todayIST && activeSquaddieIds.has(l.squaddie_id)
  );
  const presentToday = todayLogs.filter((l) => l.status === 'Present' || l.status === 'Late').length;
  const lateTodayLogs = todayLogs.filter((l) => l.status === 'Late');
  const absentToday = Math.max(
    todayLogs.filter((l) => l.status === 'Absent').length,
    (activeSquaddies?.length ?? 0) - presentToday
  );

  let filtered = logs ?? [];
  if (search) {
    filtered = filtered.filter((row) => {
      const sq = Array.isArray(row.squaddie) ? row.squaddie[0] : row.squaddie;
      const name = `${sq?.username ?? ''} ${sq?.full_name ?? ''} ${sq?.dno ?? ''}`.toLowerCase();
      return name.includes(search);
    });
  }
  if (department !== 'all') {
    filtered = filtered.filter((row) => {
      const sq = Array.isArray(row.squaddie) ? row.squaddie[0] : row.squaddie;
      return (sq?.department ?? '') === department;
    });
  }
  if (statusFilter !== 'all') {
    filtered = filtered.filter((row) => row.status === statusFilter);
  }

  const departments = Array.from(
    new Set(
      (activeSquaddies ?? [])
        .map((s) => s.department)
        .filter((d): d is string => Boolean(d))
    )
  ).sort();

  return NextResponse.json({
    logs: filtered,
    departments,
    summary: {
      present: presentToday,
      absent: absentToday,
      lateCount: lateTodayLogs.length,
      lateSquaddies: lateTodayLogs.map((l) => {
        const sq = Array.isArray(l.squaddie) ? l.squaddie[0] : l.squaddie;
        return {
          id: l.id,
          username: sq?.username ?? 'Unknown',
          dno: sq?.dno ?? '—',
          department: sq?.department ?? '—',
          check_in_at: l.check_in_at,
        };
      }),
    },
  });
}
