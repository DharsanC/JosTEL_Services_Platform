'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay, formatISTTimeFromTimestamp, formatTimeRange, getMsUntilNextISTMidnight } from '@/lib/time';
import { NotificationItem, ServiceRequest } from '@/types/database';

export default function FacultyNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [awaitingTasks, setAwaitingTasks] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Decline modal
  const [declineTarget, setDeclineTarget] = useState<ServiceRequest | null>(null);
  const [declineReason, setDeclineReason] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [notifRes, reqRes] = await Promise.all([
        fetch('/api/notifications'),
        fetch('/api/requests'),
      ]);
      if (notifRes.ok) {
        const nData = await notifRes.json();
        setNotifications(nData.notifications ?? []);
      }
      if (reqRes.ok) {
        const rData = await reqRes.json();
        const all: ServiceRequest[] = rData.requests ?? [];
        setAwaitingTasks(all.filter((r) => r.status === 'Awaiting Confirmation'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();

    let midnightTimer: ReturnType<typeof setTimeout>;
    const scheduleMidnightRefresh = () => {
      midnightTimer = setTimeout(() => {
        void loadData();
        scheduleMidnightRefresh();
      }, getMsUntilNextISTMidnight());
    };
    scheduleMidnightRefresh();

    const supabase = createClient();
    const channel = supabase
      .channel('faculty-notif-page-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        void loadData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadData();
      })
      .subscribe();

    return () => {
      clearTimeout(midnightTimer);
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  async function handleConfirm(reqId: string) {
    setError(null);
    setActionLoadingId(reqId);
    try {
      const res = await fetch(`/api/requests/${reqId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm_completion' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to confirm completion.');
        return;
      }
      await loadData();
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleDeclineSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!declineTarget) return;
    setError(null);
    setActionLoadingId(declineTarget.id);
    try {
      const res = await fetch(`/api/requests/${declineTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'decline_completion',
          reason: declineReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to decline completion.');
        return;
      }
      setDeclineTarget(null);
      setDeclineReason('');
      await loadData();
    } finally {
      setActionLoadingId(null);
    }
  }

  async function markAllRead() {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true }),
    });
    window.dispatchEvent(new Event('jostel:notifications-updated'));
    await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review acceptances, rejections, and confirm completed Squaddie work.
          </p>
        </div>
        {notifications.some((n) => !n.is_read) && (
          <button
            type="button"
            onClick={markAllRead}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Mark as Read
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Pending Completion Confirmations */}
      {awaitingTasks.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Pending Work Confirmations ({awaitingTasks.length})
          </h2>
          <div className="grid gap-4">
            {awaitingTasks.map((task) => {
              const squaddieName = task.squaddie?.full_name || task.squaddie?.username || 'Squaddie';
              return (
                <div
                  key={task.id}
                  className="rounded-xl border border-purple-200 bg-purple-50/40 p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        Confirmation of Work Completion from {squaddieName}
                      </div>
                      <div className="mt-1 text-sm font-medium text-[#004799]">
                        {task.title} ({task.service_type})
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        {formatISTDateDisplay(task.request_date)} •{' '}
                        {formatTimeRange(task.start_time, task.end_time)}
                      </div>
                    </div>
                    <StatusBadge status={task.status} />
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={actionLoadingId === task.id}
                      onClick={() => handleConfirm(task.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#007FFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005BB5] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Confirm</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionLoadingId === task.id}
                      onClick={() => {
                        setDeclineTarget(task);
                        setDeclineReason('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F28500] px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-[#d97706] disabled:opacity-50"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Not Completed</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Notification Feed */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Activity Feed</h2>
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading notifications...
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No notifications yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-xs">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`flex items-start gap-3 p-4 ${n.is_read ? '' : 'bg-blue-50/40'}`}
              >
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[#005BB5]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                    <span className="text-xs text-slate-400">
                      {formatISTTimeFromTimestamp(n.created_at)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Not Completed Reason Modal */}
      {declineTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Return Task to In Progress
              </h3>
              <button
                type="button"
                onClick={() => setDeclineTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleDeclineSubmit} className="mt-4 space-y-4">
              <p className="text-sm text-slate-600">
                Explain what still needs to be completed for &quot;{declineTarget.title}&quot;.
              </p>
              <textarea
                rows={3}
                required
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="Reason for returning to In Progress..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDeclineTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoadingId === declineTarget.id}
                  className="rounded-lg bg-[#F28500] px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-[#d97706]"
                >
                  Return Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
