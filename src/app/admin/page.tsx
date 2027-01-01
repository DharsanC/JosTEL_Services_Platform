'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay, formatTimeRange } from '@/lib/time';
import { ServiceRequest } from '@/types/database';

interface OnlineCounts {
  squaddie: number;
  faculty: number;
  coordinator: number;
}

export default function AdminDashboardPage() {
  const [onlineCounts, setOnlineCounts] = useState<OnlineCounts>({
    squaddie: 0,
    faculty: 0,
    coordinator: 0,
  });
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/requests');
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOnlineCounts = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/heartbeat');
      if (res.ok) {
        const data = await res.json();
        setOnlineCounts({
          squaddie: data.squaddie ?? 0,
          faculty: data.faculty ?? 0,
          coordinator: data.coordinator ?? 0,
        });
      }
    } catch {
      // Keep last known counts on transient error
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRequests();
      void loadOnlineCounts();
    }, 0);

    const supabase = createClient();

    const presenceChannel = supabase.channel('jostel-online-users');
    const syncPresence = () => {
      void loadOnlineCounts();
    };

    presenceChannel
      .on('presence', { event: 'sync' }, syncPresence)
      .on('presence', { event: 'join' }, syncPresence)
      .on('presence', { event: 'leave' }, syncPresence)
      .subscribe();

    const sessionsChannel = supabase
      .channel('admin-dashboard-sessions-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'active_sessions' }, () => {
        void loadOnlineCounts();
      })
      .subscribe();

    const requestsChannel = supabase
      .channel('admin-dashboard-requests-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadRequests();
      })
      .subscribe();

    const attendanceChannel = supabase
      .channel('admin-dashboard-attendance-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_logs' }, () => {
        void loadOnlineCounts();
      })
      .subscribe();

    // Refresh counts on periodic interval (30s) and window reconnect/focus
    const refreshTimer = setInterval(() => {
      void loadOnlineCounts();
    }, 30000);
    window.addEventListener('online', syncPresence);
    window.addEventListener('focus', syncPresence);

    return () => {
      clearTimeout(t);
      clearInterval(refreshTimer);
      window.removeEventListener('online', syncPresence);
      window.removeEventListener('focus', syncPresence);
      supabase.removeChannel(presenceChannel);
      supabase.removeChannel(sessionsChannel);
      supabase.removeChannel(requestsChannel);
      supabase.removeChannel(attendanceChannel);
    };
  }, [loadOnlineCounts, loadRequests]);

  const pendingRequests = requests.filter((r) => r.status === 'Pending').slice(0, 2);
  const pendingTasks = requests
    .filter((r) => ['Pending Task', 'In Progress', 'Awaiting Confirmation'].includes(r.status))
    .slice(0, 2);
  const scheduledTasks = requests.filter((r) => r.status === 'Scheduled').slice(0, 2);

  const sections = [
    { title: 'Pending Requests', items: pendingRequests, empty: 'No pending requests.' },
    { title: 'Pending Tasks', items: pendingTasks, empty: 'No pending tasks.' },
    { title: 'Scheduled Tasks', items: scheduledTasks, empty: 'No scheduled tasks.' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live overview of logged-in users and recent activity across JosTEL.
          </p>
        </div>
        <Link
          href="/admin/activities"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#007FFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#005BB5]"
        >
          <span>View All</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Live Checked-In Squaddies & Logged-In User Counts */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Checked-In Squaddies
            </span>
            <Users className="h-5 w-5 text-[#007FFF]" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{onlineCounts.squaddie}</div>
          <div className="mt-1 text-xs text-emerald-700 font-medium">Checked in today</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Logged-In Faculty
            </span>
            <GraduationCap className="h-5 w-5 text-[#007FFF]" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{onlineCounts.faculty}</div>
          <div className="mt-1 text-xs text-emerald-700 font-medium">Live presence</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Logged-In Co-Ordinators
            </span>
            <ShieldCheck className="h-5 w-5 text-[#F28500]" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{onlineCounts.coordinator}</div>
          <div className="mt-1 text-xs text-emerald-700 font-medium">Live presence</div>
        </div>
      </div>

      {/* 2 Most Recent Items Per Category */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading recent activities...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {sections.map((section) => (
            <div
              key={section.title}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">{section.title}</h2>
                <Link
                  href="/admin/activities"
                  className="text-xs font-semibold text-[#005BB5] hover:underline"
                >
                  View All
                </Link>
              </div>

              {section.items.length === 0 ? (
                <p className="text-sm text-slate-500">{section.empty}</p>
              ) : (
                <div className="space-y-3">
                  {section.items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                        <StatusBadge status={item.status} />
                      </div>
                      <div className="text-xs text-slate-600">
                        Faculty: {item.faculty?.full_name || item.faculty?.username || '—'}
                      </div>
                      <div className="text-xs text-slate-600">
                        Squaddie: {item.squaddie?.username || '—'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatISTDateDisplay(item.request_date)} •{' '}
                        {formatTimeRange(item.start_time, item.end_time)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
