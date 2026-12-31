'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, IndianRupee } from 'lucide-react';
import { PaginationControls } from '@/components/PaginationControls';
import { downloadCsv } from '@/lib/csv';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay, formatTimeRange } from '@/lib/time';
import { PayrollRecord } from '@/types/database';

interface FilterOption {
  id: string;
  username: string;
  full_name: string | null;
}

function formatTotalHoursDisplay(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) return String(hrs);
  return `${hrs} hrs ${mins} mins (${(totalMinutes / 60).toFixed(2)} hrs)`;
}

export default function CoordinatorPayrollPage() {
  const pageSize = 10;
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalMinutes, setTotalMinutes] = useState(0);
  const [squaddies, setSquaddies] = useState<FilterOption[]>([]);
  const [hourlyRate, setHourlyRate] = useState<number>(50);

  const [squaddieId, setSquaddieId] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showSalaryResult, setShowSalaryResult] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadPayroll = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (squaddieId !== 'all') params.set('squaddieId', squaddieId);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const res = await fetch(`/api/payroll?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const nextTotal = data.total ?? 0;
        const maxPage = Math.max(1, Math.ceil(nextTotal / pageSize));
        if (page > maxPage) {
          setPage(maxPage);
          return;
        }
        const nextSquaddies: FilterOption[] = data.squaddies ?? [];
        setRecords(data.records ?? []);
        setTotal(nextTotal);
        setTotalMinutes(data.totalMinutes ?? 0);
        setSquaddies(nextSquaddies);
        if (squaddieId !== 'all' && !nextSquaddies.some((s) => s.id === squaddieId)) {
          setSquaddieId('all');
          setShowSalaryResult(false);
        }
        if (typeof data.hourlyRate === 'number') {
          setHourlyRate(data.hourlyRate);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [fromDate, page, pageSize, squaddieId, toDate]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadPayroll();
    }, 0);
    const supabase = createClient();
    const channel = supabase
      .channel('coordinator-payroll-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payroll_records' }, () => {
        void loadPayroll();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, () => {
        void loadPayroll();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void loadPayroll();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [loadPayroll]);

  async function handleExportCsv() {
    setExporting(true);
    try {
      const params = new URLSearchParams({ export: 'all' });
      if (squaddieId !== 'all') params.set('squaddieId', squaddieId);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const res = await fetch(`/api/payroll?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      const allRecords: PayrollRecord[] = data.records ?? [];

      downloadCsv(
        'jostel-payroll-hours.csv',
        ['Squaddie', 'Assigned Work', 'Faculty', 'Date', 'Time', 'Hours Worked'],
        allRecords.map((r) => [
          r.squaddie?.username ?? '',
          r.work_title,
          r.faculty?.full_name || r.faculty?.username || '',
          formatISTDateDisplay(r.work_date),
          formatTimeRange(r.start_time, r.end_time),
          r.hours_worked,
        ])
      );
    } finally {
      setExporting(false);
    }
  }

  const isSingleSquaddieSelected = squaddieId !== 'all';
  const selectedSquaddieName =
    squaddies.find((s) => s.id === squaddieId)?.username ?? 'Selected Squaddie';

  const calculatedSalary = Math.round((totalMinutes / 60) * hourlyRate * 100) / 100;

  const dateRangeLabel =
    fromDate && toDate
      ? `${formatISTDateDisplay(fromDate)} – ${formatISTDateDisplay(toDate)}`
      : fromDate
      ? `From ${formatISTDateDisplay(fromDate)}`
      : toDate
      ? `Up to ${formatISTDateDisplay(toDate)}`
      : 'All dates';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payroll (Hours Worked)</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live payroll log generated strictly from Faculty-confirmed completed tasks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isSingleSquaddieSelected && (
            <button
              type="button"
              onClick={() => setShowSalaryResult(true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#007FFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#005BB5]"
            >
              <IndianRupee className="h-4 w-4" />
              <span>Salary</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={total === 0 || exporting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F28500] px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-xs hover:bg-[#d97706] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Salary Result Card (shown when Salary button clicked while filtered by one Squaddie) */}
      {isSingleSquaddieSelected && showSalaryResult && (
        <div className="rounded-xl border border-[#007FFF]/30 bg-blue-50/50 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/70 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Salary Summary — {selectedSquaddieName}
              </h2>
              <p className="text-xs text-slate-600">
                Hourly Rate: <span className="font-semibold">₹{hourlyRate}/hr</span> • Date Range:{' '}
                <span className="font-semibold">{dateRangeLabel}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSalaryResult(false)}
              className="text-xs font-semibold text-[#005BB5] hover:underline"
            >
              Hide
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-[320px] divide-y divide-blue-200/70 text-left text-sm">
              <thead>
                <tr className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-2 pr-6">Total Work Hours</th>
                  <th className="py-2">Salary</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-2.5 pr-6 text-lg font-bold text-slate-900">
                    {formatTotalHoursDisplay(totalMinutes)}
                  </td>
                  <td className="py-2.5 text-lg font-bold text-[#004799]">
                    ₹{calculatedSalary}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Squaddie</label>
          <select
            value={squaddieId}
            onChange={(e) => {
              setPage(1);
              setSquaddieId(e.target.value);
              if (e.target.value === 'all') {
                setShowSalaryResult(false);
              }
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
                <th className="px-4 py-3">Squaddie</th>
                <th className="px-4 py-3">Assigned Work</th>
                <th className="px-4 py-3">Faculty</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3 text-right">Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    Loading payroll records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No confirmed payroll records match the current filters.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {r.squaddie?.username ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.work_title}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {r.faculty?.full_name || r.faculty?.username || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatISTDateDisplay(r.work_date)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatTimeRange(r.start_time, r.end_time)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#004799]">
                      {r.hours_worked}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationControls
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
          itemLabel="records"
        />
      </div>
    </div>
  );
}
