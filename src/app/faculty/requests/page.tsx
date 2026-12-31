'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import {
  formatISTDateDisplay,
  formatTimeRange,
  getMsUntilNextISTMidnight,
} from '@/lib/time';
import { ServiceRequest } from '@/types/database';

function getFacultyDisplayStatus(status: ServiceRequest['status']): string {
  return status === 'In Progress' ? 'Pending Task' : status;
}

export default function FacultyRequestsPage() {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<ServiceRequest | null>(null);
  const [removing, setRemoving] = useState(false);

  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [declineTarget, setDeclineTarget] = useState<ServiceRequest | null>(null);
  const [declineReason, setDeclineReason] = useState('');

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

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRequests();
    }, 0);

    let midnightTimer: ReturnType<typeof setTimeout>;
    const scheduleMidnightRefresh = () => {
      midnightTimer = setTimeout(() => {
        void loadRequests();
        scheduleMidnightRefresh();
      }, getMsUntilNextISTMidnight());
    };
    scheduleMidnightRefresh();

    const supabase = createClient();
    const channel = supabase
      .channel('faculty-requests-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadRequests();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      clearTimeout(midnightTimer);
      supabase.removeChannel(channel);
    };
  }, [loadRequests]);

  async function handleConfirmRemove() {
    if (!removeTarget) return;
    setError(null);
    setRemoving(true);
    try {
      const res = await fetch(`/api/requests/${removeTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not remove request.');
        setRemoveTarget(null);
        await loadRequests();
        return;
      }
      setRemoveTarget(null);
      await loadRequests();
    } catch {
      setError('Network error while removing request.');
    } finally {
      setRemoving(false);
    }
  }

  async function handleConfirmCompletion(reqId: string) {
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
      await loadRequests();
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
      await loadRequests();
    } finally {
      setActionLoadingId(null);
    }
  }

  const counts = {
    all: requests.length,
    Pending: requests.filter((r) => r.status === 'Pending').length,
    Scheduled: requests.filter((r) => r.status === 'Scheduled').length,
    'Pending Task': requests.filter(
      (r) => r.status === 'Pending Task' || r.status === 'In Progress'
    ).length,
    'Awaiting Confirmation': requests.filter((r) => r.status === 'Awaiting Confirmation').length,
    Completed: requests.filter((r) => r.status === 'Completed').length,
    Rejected: requests.filter((r) => r.status === 'Rejected').length,
  };

  const filtered =
    statusFilter === 'all'
      ? requests
      : requests.filter((r) => getFacultyDisplayStatus(r.status) === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track the live status of every service request you submitted.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="all">All Statuses ({counts.all})</option>
          <option value="Pending">Pending ({counts.Pending})</option>
          <option value="Scheduled">Scheduled ({counts.Scheduled})</option>
          <option value="Pending Task">Pending Task ({counts['Pending Task']})</option>
          <option value="Awaiting Confirmation">
            Awaiting Confirmation ({counts['Awaiting Confirmation']})
          </option>
          <option value="Completed">Completed ({counts.Completed})</option>
          <option value="Rejected">Rejected ({counts.Rejected})</option>
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading requests...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No requests found.
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((req) => (
            <div
              key={req.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{req.title}</h2>
                  <p className="text-xs text-slate-500">
                    {req.service_type} • Squaddie:{' '}
                    <span className="font-medium text-slate-700">
                      {req.squaddie?.username ?? '—'}
                    </span>{' '}
                    ({req.squaddie?.department ?? '—'})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={getFacultyDisplayStatus(req.status)} />
                  {req.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(req)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm text-slate-700">
                {req.description?.trim() || 'No description provided'}
              </p>

              <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                <span>Date: {formatISTDateDisplay(req.request_date)}</span>
                <span>Time: {formatTimeRange(req.start_time, req.end_time)}</span>
              </div>

              {req.status === 'Awaiting Confirmation' && (
                <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={actionLoadingId === req.id}
                    onClick={() => void handleConfirmCompletion(req.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#007FFF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#005BB5] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Confirm</span>
                  </button>
                  <button
                    type="button"
                    disabled={actionLoadingId === req.id}
                    onClick={() => {
                      setDeclineTarget(req);
                      setDeclineReason('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F28500] px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-[#d97706] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Not Completed</span>
                  </button>
                </div>
              )}

              {req.status === 'Rejected' && req.rejection_reason && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
                  <span className="font-semibold">Rejection Reason:</span>{' '}
                  {req.rejection_reason}
                </div>
              )}

              {req.decline_reason && req.status === 'In Progress' && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
                  <span className="font-semibold">Returned to Pending Task:</span>{' '}
                  {req.decline_reason}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Pending Request"
        description={`Are you sure you want to remove "${removeTarget?.title}"? The request will be cancelled and the Squaddie's time slot will be released immediately.`}
        confirmLabel="Remove Request"
        loading={removing}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={handleConfirmRemove}
      />

      {declineTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Return Task to Pending Task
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
                placeholder="Reason for returning..."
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
