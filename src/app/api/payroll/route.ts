import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

function getDurationMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}

export async function GET(request: Request) {
  const auth = await requireApiRole(['admin', 'coordinator']);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const squaddieId = searchParams.get('squaddieId') ?? 'all';
  const facultyId = searchParams.get('facultyId') ?? 'all';
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';
  const pageParam = searchParams.get('page');
  const pageSizeParam = searchParams.get('pageSize');
  const exportAll = searchParams.get('export') === 'all';

  const adminClient = createAdminClient();
  const buildFilteredQuery = (selectCols: string, countExact = false) => {
    let q = adminClient
      .from('payroll_records')
      .select(selectCols, countExact ? { count: 'exact' } : undefined)
      .order('work_date', { ascending: false })
      .order('start_time', { ascending: false })
      .order('created_at', { ascending: false });

    if (squaddieId !== 'all') q = q.eq('squaddie_id', squaddieId);
    if (facultyId !== 'all') q = q.eq('faculty_id', facultyId);
    if (from) q = q.gte('work_date', from);
    if (to) q = q.lte('work_date', to);
    return q;
  };

  const fullSelect = `
    *,
    squaddie:profiles!payroll_records_squaddie_id_fkey(id, username, full_name, dno, department),
    faculty:profiles!payroll_records_faculty_id_fkey(id, username, full_name, department)
  `;

  const usePagination = !exportAll && pageParam !== null;
  const page = Math.max(1, Number(pageParam ?? '1') || 1);
  const pageSize = Math.min(50, Math.max(1, Number(pageSizeParam ?? '10') || 10));

  let pagedQuery = buildFilteredQuery(fullSelect, true);
  if (usePagination) {
    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;
    pagedQuery = pagedQuery.range(start, end);
  }

  const [
    { data: records, count, error },
    { data: allDurations },
    { data: squaddies },
    { data: faculties },
    { data: setting },
  ] = await Promise.all([
    pagedQuery,
    buildFilteredQuery('start_time, end_time'),
    adminClient
      .from('profiles')
      .select('id, username, full_name')
      .eq('role', 'squaddie')
      .eq('is_active', true)
      .order('username'),
    adminClient
      .from('profiles')
      .select('id, username, full_name')
      .eq('role', 'faculty')
      .eq('is_active', true)
      .order('username'),
    adminClient
      .from('app_settings')
      .select('hourly_rate')
      .eq('id', 'default')
      .maybeSingle(),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const durationRows = (allDurations ?? []) as unknown as Array<{
    start_time: string;
    end_time: string;
  }>;
  const totalMinutes = durationRows.reduce(
    (sum, rec) => sum + getDurationMinutes(rec.start_time, rec.end_time),
    0
  );

  return NextResponse.json({
    records: records ?? [],
    total: count ?? (records?.length ?? 0),
    totalMinutes,
    squaddies: squaddies ?? [],
    faculties: faculties ?? [],
    hourlyRate: setting ? Number(setting.hourly_rate) : 50,
  });
}
