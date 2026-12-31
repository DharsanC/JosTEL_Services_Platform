'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarX2,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  Send,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import {
  formatDurationFromStart,
  formatISTDateDisplay,
  formatISTTimeFromTimestamp,
  formatTimeRange,
  getMsUntilNextISTMidnight,
} from '@/lib/time';
import { AbsenceRequest, AttendanceLog, ServiceRequest } from '@/types/database';

export default function SquaddieDashboardPage() {
  const [todayLog, setTodayLog] = useState<AttendanceLog | null>(null);
  const [presentCount, setPresentCount] = useState(0);
  const [absentCount, setAbsentCount] = useState(0);
  const [todayAbsence, setTodayAbsence] = useState<AbsenceRequest | null>(null);
  const [currentWork, setCurrentWork] = useState<ServiceRequest | null>(null);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [checkoutConfirmOpen, setCheckoutConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [absenceReason, setAbsenceReason] = useState('');
  const [submittingAbsence, setSubmittingAbsence] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadDashboard = useCallback(async () => {
    try {
      const [attRes, tasksRes] = await Promise.all([
        fetch('/api/attendance'),
        fetch('/api/requests?scope=squaddie_tasks'),
      ]);
      const attData = await attRes.json();
      if (attRes.ok) {
        setTodayLog(attData.todayLog ?? null);
        setPresentCount(attData.presentCount ?? 0);
        setAbsentCount(attData.absentCount ?? 0);
        setTodayAbsence(attData.todayAbsence ?? null);
      }

      if (tasksRes.ok) {
        const tasksData = await tasksRes.json();
        const tasks: ServiceRequest[] = tasksData.requests ?? [];
        const active =
          tasks.find((t) => t.status === 'In Progress') ??
          tasks.find((t) => t.status === 'Pending Task') ??
          tasks.find((t) => t.status === 'Awaiting Confirmation') ??
          tasks.find((t) => t.status === 'Scheduled') ??
          null;
        setCurrentWork(active);
      }
    } catch {
      setError('Unable to load dashboard status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDashboard();
    }, 0);
    const timer = setInterval(() => setNowMs(Date.now()), 30000);

    let midnightTimer: ReturnType<typeof setTimeout>;
    const scheduleMidnightRefresh = () => {
      midnightTimer = setTimeout(() => {
        void loadDashboard();
        scheduleMidnightRefresh();
      }, getMsUntilNextISTMidnight());
    };
    scheduleMidnightRefresh();

    const supabase = createClient();
    const channel = supabase
      .channel('squaddie-dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_logs' }, () => {
        void loadDashboard();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadDashboard();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      clearTimeout(midnightTimer);
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [loadDashboard]);

  async function handleCheckIn() {
    setError(null);
    setSuccess(null);
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/check-in', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to check in.');
        return;
      }
      setSuccess('Checked in successfully. All workspace sections are now unlocked.');
      await loadDashboard();
    } catch {
      setError('Network error during check-in.');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCheckOut() {
    setError(null);
    setSuccess(null);
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/check-out', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to check out.');
        return;
      }
      setCheckoutConfirmOpen(false);
      setSuccess('Checked out successfully. Thank you for today’s session.');
      await loadDashboard();
    } catch {
      setError('Network error during check-out.');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleAbsenceSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmittingAbsence(true);
    try {
      const res = await fetch('/api/absences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: absenceReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to submit absence reason.');
        return;
      }
      setAbsenceReason('');
      setSuccess('Absence permission submitted to the Co-Ordinator.');
      await loadDashboard();
    } catch {
      setError('Network error while submitting absence request.');
    } finally {
      setSubmittingAbsence(false);
    }
  }

  const isCheckedIn = Boolean(todayLog?.check_in_at && !todayLog?.check_out_at);
  const isCheckedOut = Boolean(todayLog?.check_in_at && todayLog?.check_out_at);
  const isMarkedAbsentToday = Boolean(todayAbsence || todayLog?.status === 'Absent');

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Squaddie workspace...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Squaddie Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            {isCheckedIn
              ? 'Your work session is active. Manage your tasks and incoming Faculty requests.'
              : isCheckedOut
              ? 'Today’s work session has been completed and checked out.'
              : 'Your workspace is ready. Check in to start today’s work session.'}
          </p>
        </div>
        {isCheckedIn && (
          <button
            type="button"
            onClick={() => setCheckoutConfirmOpen(true)}
            disabled={actionLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F28500] px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-xs hover:bg-[#d97706] disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
            <span>Check Out</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Attendance & Counts */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Today&apos;s Attendance
          </div>
          <div className="mt-2">
            <StatusBadge
              status={
                isCheckedIn || isCheckedOut
                  ? todayLog?.status ?? 'Present'
                  : todayLog?.status === 'Absent'
                  ? 'Absent'
                  : 'Not Checked In'
              }
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Check-In
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">
            {todayLog?.check_in_at
              ? formatISTTimeFromTimestamp(todayLog.check_in_at)
              : 'Not yet recorded'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Working Time
          </div>
          <div className="mt-2 flex items-center gap-2 text-lg font-bold text-slate-900">
            <Clock className="h-4 w-4 text-[#005BB5]" />
            <span>
              {isCheckedIn && todayLog?.check_in_at
                ? formatDurationFromStart(todayLog.check_in_at, nowMs)
                : isCheckedOut && todayLog?.total_hours != null
                ? `${todayLog.total_hours} hrs`
                : 'Not started'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Attendance Summary
          </div>
          <div className="mt-2 flex items-center gap-4 text-sm font-semibold">
            <span className="text-emerald-700">Present: {presentCount}</span>
            <span className="text-rose-700">Absent: {absentCount}</span>
          </div>
        </div>
      </div>

      {/* Before Check-In: Check-In CTA + Absence Permission Form */}
      {!isCheckedIn && !isCheckedOut && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Start Today&apos;s Session
              </h2>
              {isMarkedAbsentToday ? (
                <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
                  You are marked absent today. You can check in tomorrow.
                </p>
              ) : (
                <p className="mt-2 text-sm text-slate-600">
                  Your workspace is ready. Check in to start today&apos;s work session and unlock
                  My Assigned Tasks, Faculty Requests, and Notification Center.
                </p>
              )}
            </div>
            <div className="mt-6">
              {isMarkedAbsentToday ? (
                <button
                  type="button"
                  disabled
                  className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg bg-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-500"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Check In Unavailable Today</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCheckIn}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#007FFF] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#005BB5] disabled:opacity-50"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{actionLoading ? 'Checking in...' : 'Check In Now'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <CalendarX2 className="h-5 w-5 text-[#F28500]" />
              <h2 className="text-lg font-semibold text-slate-900">Unable to work?</h2>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Submit an absence permission reason to the Co-Ordinator.
            </p>

            {todayAbsence ? (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <div className="font-semibold">
                  Absence submitted ({todayAbsence.status})
                </div>
                <p className="mt-1 text-amber-800">{todayAbsence.reason}</p>
              </div>
            ) : (
              <form onSubmit={handleAbsenceSubmit} className="mt-4 space-y-3">
                <textarea
                  rows={3}
                  required
                  value={absenceReason}
                  onChange={(e) => setAbsenceReason(e.target.value)}
                  placeholder="Enter your reason for being unable to work today..."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
                />
                <button
                  type="submit"
                  disabled={submittingAbsence}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F28500] px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-[#d97706] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{submittingAbsence ? 'Sending...' : 'Send to Co-Ordinator'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* After Check-In: Current Work Card */}
      {isCheckedIn && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Current Work</h2>
            <Link
              href="/squaddie/tasks"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#005BB5] hover:underline"
            >
              <span>View Details</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {currentWork ? (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-base font-semibold text-slate-900">
                  {currentWork.title}
                </span>
                <StatusBadge status={currentWork.status} />
              </div>
              <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
                <div>
                  <span className="font-medium text-slate-800">Time Range:</span>{' '}
                  {formatTimeRange(currentWork.start_time, currentWork.end_time)}
                </div>
                <div>
                  <span className="font-medium text-slate-800">Faculty:</span>{' '}
                  {currentWork.faculty?.full_name || currentWork.faculty?.username || '—'}
                </div>
                <div>
                  <span className="font-medium text-slate-800">Department:</span>{' '}
                  {currentWork.faculty?.department || '—'}
                </div>
              </div>
              <div className="mt-2 text-xs text-slate-500">
                Date: {formatISTDateDisplay(currentWork.request_date)}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">
              No active assigned tasks right now. Check Faculty Requests for new bookings.
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        open={checkoutConfirmOpen}
        title="Check Out of Today’s Session"
        description="Checking out will record your end timestamp and remove you from today’s available Booking System list for Faculty."
        confirmLabel="Check Out"
        destructive={false}
        loading={actionLoading}
        onCancel={() => setCheckoutConfirmOpen(false)}
        onConfirm={handleCheckOut}
      />
    </div>
  );
}
