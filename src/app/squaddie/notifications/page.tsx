'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Lock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatISTTimeFromTimestamp, getMsUntilNextISTMidnight } from '@/lib/time';
import { NotificationItem } from '@/types/database';

export default function SquaddieNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isCheckedIn, setIsCheckedIn] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [attRes, notifRes] = await Promise.all([
        fetch('/api/attendance'),
        fetch('/api/notifications'),
      ]);
      if (attRes.ok) {
        const att = await attRes.json();
        setIsCheckedIn(Boolean(att.todayLog?.check_in_at && !att.todayLog?.check_out_at));
      }
      if (notifRes.ok) {
        const data = await notifRes.json();
        setNotifications(data.notifications ?? []);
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
      .channel('squaddie-notif-page-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        void loadData();
      })
      .subscribe();

    return () => {
      clearTimeout(midnightTimer);
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  async function markAllRead() {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true }),
    });
    window.dispatchEvent(new Event('jostel:notifications-updated'));
    await loadData();
  }

  if (!loading && isCheckedIn === false) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <Lock className="mx-auto h-8 w-8 text-slate-400" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">Check In Required</h1>
        <p className="mt-1 text-sm text-slate-600">
          Notification Center is locked until you check in on your Dashboard.
        </p>
        <Link
          href="/squaddie"
          className="mt-4 inline-flex rounded-lg bg-[#007FFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005BB5]"
        >
          Go to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notification Center</h1>
          <p className="mt-1 text-sm text-slate-600">
            Updates on new bookings, task confirmations, and Faculty feedback.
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
    </div>
  );
}
