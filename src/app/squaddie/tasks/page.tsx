'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Eye, Lock, Play, Search, X } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay, formatTimeRange } from '@/lib/time';
import { ServiceRequest } from '@/types/database';

type TaskTab = 'All' | 'Progress' | 'Completed';

export default function SquaddieTasksPage() {
  const [tasks, setTasks] = useState<ServiceRequest[]>([]);
  const [isCheckedIn, setIsCheckedIn] = useState<boolean | null>(null);
  const [tab, setTab] = useState<TaskTab>('All');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<ServiceRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    try {
      const [attRes, tasksRes] = await Promise.all([
        fetch('/api/attendance'),
        fetch('/api/requests?scope=squaddie_tasks'),
      ]);
      if (attRes.ok) {
        const att = await attRes.json();
        setIsCheckedIn(Boolean(att.todayLog?.check_in_at && !att.todayLog?.check_out_at));
      }
      if (tasksRes.ok) {
        const data = await tasksRes.json();
        setTasks(data.requests ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
    const supabase = createClient();
    const channel = supabase
      .channel('squaddie-tasks-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadTasks();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadTasks]);

  async function runAction(taskId: string, action: 'start' | 'submit_completion') {
    setError(null);
    setActionLoading(true);
    try {
      const res = await fetch(`/api/requests/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update task status.');
        return;
      }
      await loadTasks();
      if (selectedTask?.id === taskId) {
        setSelectedTask((prev) => (prev ? { ...prev, status: data.request.status } : null));
      }
    } finally {
      setActionLoading(false);
    }
  }

  if (!loading && isCheckedIn === false) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <Lock className="mx-auto h-8 w-8 text-slate-400" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">
          Check In Required
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          My Assigned Tasks is locked until you check in on your Dashboard.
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

  const filtered = tasks.filter((t) => {
    const matchesSearch = t.title.toLowerCase().includes(search.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (tab === 'Progress') {
      return ['Scheduled', 'Pending Task', 'In Progress', 'Awaiting Confirmation'].includes(t.status);
    }
    if (tab === 'Completed') {
      return t.status === 'Completed';
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Assigned Tasks</h1>
        <p className="mt-1 text-sm text-slate-600">
          View your accepted tasks, start work, and submit completion for Faculty confirmation.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {(['All', 'Progress', 'Completed'] as TaskTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                tab === t
                  ? 'bg-[#007FFF] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by task name..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-[#007FFF] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading assigned tasks...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No tasks found in this view.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((task) => (
            <div
              key={task.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">{task.title}</h2>
                  <StatusBadge status={task.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Faculty: {task.faculty?.full_name || task.faculty?.username || '—'} (
                  {task.faculty?.department || '—'})
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  {formatISTDateDisplay(task.request_date)} •{' '}
                  {formatTimeRange(task.start_time, task.end_time)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedTask(task)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>View</span>
                </button>

                {(task.status === 'Scheduled' || task.status === 'Pending Task') && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => runAction(task.id, 'start')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#007FFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005BB5] disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Set In Progress</span>
                  </button>
                )}

                {task.status === 'In Progress' && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => runAction(task.id, 'submit_completion')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F28500] px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-[#d97706] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Completed</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Task Detail Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{selectedTask.title}</h2>
                <div className="mt-1">
                  <StatusBadge status={selectedTask.status} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-slate-700">
              <div>
                <span className="font-semibold text-slate-900">Faculty:</span>{' '}
                {selectedTask.faculty?.full_name || selectedTask.faculty?.username || '—'}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Department:</span>{' '}
                {selectedTask.faculty?.department || '—'}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Date &amp; Time:</span>{' '}
                {formatISTDateDisplay(selectedTask.request_date)} •{' '}
                {formatTimeRange(selectedTask.start_time, selectedTask.end_time)}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Description:</span>
                <p className="mt-1 rounded-lg bg-slate-50 p-3 text-slate-700">
                  {selectedTask.description}
                </p>
              </div>
              {selectedTask.decline_reason && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  <span className="font-semibold">Faculty Note:</span>{' '}
                  {selectedTask.decline_reason}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              {(selectedTask.status === 'Scheduled' || selectedTask.status === 'Pending Task') && (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => runAction(selectedTask.id, 'start')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#007FFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005BB5]"
                >
                  <Play className="h-4 w-4" />
                  <span>Set In Progress</span>
                </button>
              )}
              {selectedTask.status === 'In Progress' && (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => runAction(selectedTask.id, 'submit_completion')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F28500] px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-[#d97706]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Completed</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
