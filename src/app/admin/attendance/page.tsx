'use client';

import { useCallback, useEffect, useState } from 'react';
import { Clock, Download, Search, Users } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { downloadCsv } from '@/lib/csv';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay, formatISTTimeFromTimestamp } from '@/lib/time';
import { AttendanceLog } from '@/types/database';

interface LateSquaddie {
  id: string;
  username: string;
  dno: string;
  department: string;
  check_in_at: string | null;
}

export default function AdminAttendancePage() {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [summary, setSummary] = useState({
    present: 0,
    absent: 0,
    lateCount: 0,
    lateSquaddies: [] as LateSquaddie[],
  });

  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [loading, setLoading] = useState(true);

  const loadAttendance = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (department !== 'all') params.set('department', department);
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const res = await fetch(`/api/attendance?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs ?? []);
        setDepartments(data.departments ?? []);
        if (data.summary) setSummary(data.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [department, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAttendance();
    }, 0);
    const supabase = createClient();
    const channel = supabase
      .channel('admin-attendance-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_logs' }, () => {
        void loadAttendance();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [loadAttendance]);

  function handleExportCsv() {
    downloadCsv(
      'jostel-attendance.csv',
      ['Username', 'DNO', 'Department', 'Check-In', 'Check-Out', 'Total Hours', 'Status', 'Date'],
      logs.map((row) => [
        row.squaddie?.username ?? '',
        row.squaddie?.dno ?? '',
        row.squaddie?.department ?? '',
        formatISTTimeFromTimestamp(row.check_in_at),
        formatISTTimeFromTimestamp(row.check_out_at),
        row.total_hours ?? '',
        row.status,
        formatISTDateDisplay(row.attendance_date),
      ])
    );
  }

  const totalPages = Math.max(1, Math.ceil(logs.length / pageSize));
  const paginated = logs.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Attendance</h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor today&apos;s Squaddie check-ins, late arrivals, and full attendance history.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={logs.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F28500] px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-xs hover:bg-[#d97706] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Present Today
          </div>
          <div className="mt-2 flex items-center gap-2 text-2xl font-bold text-emerald-700">
            <Users className="h-5 w-5" />
            <span>{summary.present}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Absent Today
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-700">{summary.absent}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Late Arrivals Today
          </div>
          <div className="mt-2 flex items-center gap-2 text-2xl font-bold text-amber-700">
            <Clock className="h-5 w-5" />
            <span>{summary.lateCount}</span>
          </div>
        </div>
      </div>

      {/* Late Squaddies List */}
      {summary.lateSquaddies.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-900">Late Squaddies Today</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {summary.lateSquaddies.map((s) => (
              <span
                key={s.id}
                className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
              >
                {s.username} ({s.dno}) — {s.department} •{' '}
                {formatISTTimeFromTimestamp(s.check_in_at)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by Squaddie name or DNO..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-[#007FFF] focus:outline-none"
          />
        </div>
        <select
          value={department}
          onChange={(e) => {
            setPage(1);
            setDepartment(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="Present">Present</option>
          <option value="Absent">Absent</option>
          <option value="Late">Late</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">DNO</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Check-In</th>
                <th className="px-4 py-3">Check-Out</th>
                <th className="px-4 py-3">Total Hours</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Loading attendance logs...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No attendance records match the current filters.
                  </td>
                </tr>
              ) : (
                paginated.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {row.squaddie?.username ?? '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {row.squaddie?.dno ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.squaddie?.department ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatISTTimeFromTimestamp(row.check_in_at)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatISTTimeFromTimestamp(row.check_out_at)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {row.total_hours !== null ? `${row.total_hours} hrs` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatISTDateDisplay(row.attendance_date)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <span>
            Showing {paginated.length} of {logs.length} records
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 disabled:opacity-50"
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
