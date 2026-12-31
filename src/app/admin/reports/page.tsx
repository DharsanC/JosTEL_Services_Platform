'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay, formatTimeRange } from '@/lib/time';
import { PayrollRecord } from '@/types/database';

interface FilterOption {
  id: string;
  username: string;
  full_name: string | null;
}

export default function AdminReportsPage() {
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [squaddies, setSquaddies] = useState<FilterOption[]>([]);
  const [faculties, setFaculties] = useState<FilterOption[]>([]);

  const [facultyId, setFacultyId] = useState('all');
  const [squaddieId, setSquaddieId] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (facultyId !== 'all') params.set('facultyId', facultyId);
      if (squaddieId !== 'all') params.set('squaddieId', squaddieId);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const res = await fetch(`/api/payroll?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const nextSquaddies: FilterOption[] = data.squaddies ?? [];
        const nextFaculties: FilterOption[] = data.faculties ?? [];
        setRecords(data.records ?? []);
        setSquaddies(nextSquaddies);
        setFaculties(nextFaculties);
        if (facultyId !== 'all' && !nextFaculties.some((f) => f.id === facultyId)) {
          setFacultyId('all');
        }
        if (squaddieId !== 'all' && !nextSquaddies.some((s) => s.id === squaddieId)) {
          setSquaddieId('all');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [facultyId, fromDate, squaddieId, toDate]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadReports();
    }, 0);
    const supabase = createClient();
    const channel = supabase
      .channel('admin-reports-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payroll_records' }, () => {
        void loadReports();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void loadReports();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [loadReports]);

  function handleExportCsv() {
    downloadCsv(
      'jostel-completed-work-reports.csv',
      ['Faculty', 'Work Assigned', 'Squaddie', 'Time Range', 'Date'],
      records.map((r) => [
        r.faculty?.full_name || r.faculty?.username || '',
        r.work_title,
        r.squaddie?.username ?? '',
        formatTimeRange(r.start_time, r.end_time),
        formatISTDateDisplay(r.work_date),
      ])
    );
  }

  const totalPages = Math.max(1, Math.ceil(records.length / pageSize));
  const paginated = records.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports (Completed Work)</h1>
          <p className="mt-1 text-sm text-slate-600">
            Finalized tasks confirmed by Faculty.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={records.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F28500] px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-xs hover:bg-[#d97706] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Count Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:max-w-xs">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Finalized Tasks Count
        </div>
        <div className="mt-2 flex items-center gap-2 text-2xl font-bold text-emerald-700">
          <CheckCircle2 className="h-5 w-5" />
          <span>{records.length}</span>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Faculty</label>
          <select
            value={facultyId}
            onChange={(e) => {
              setPage(1);
              setFacultyId(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">All Faculty</option>
            {faculties.map((f) => (
              <option key={f.id} value={f.id}>
                {f.full_name || f.username}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Squaddie</label>
          <select
            value={squaddieId}
            onChange={(e) => {
              setPage(1);
              setSquaddieId(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">All Squaddies</option>
            {squaddies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.username}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setPage(1);
              setFromDate(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setPage(1);
              setToDate(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Faculty</th>
                <th className="px-4 py-3">Work Assigned</th>
                <th className="px-4 py-3">Squaddie</th>
                <th className="px-4 py-3">Time Range</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    Loading completed work reports...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    No finalized tasks match the current filters.
                  </td>
                </tr>
              ) : (
                paginated.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {r.faculty?.full_name || r.faculty?.username || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.work_title}</td>
                    <td className="px-4 py-3 text-slate-700">{r.squaddie?.username ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatTimeRange(r.start_time, r.end_time)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatISTDateDisplay(r.work_date)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <span>
            Showing {paginated.length} of {records.length} records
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
