'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay, formatTimeRange } from '@/lib/time';
import { ServiceRequest } from '@/types/database';

export default function FacultyRequestsPage() {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<ServiceRequest | null>(null);
  const [removing, setRemoving] = useState(false);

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
    const supabase = createClient();
    const channel = supabase
      .channel('faculty-requests-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadRequests();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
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

  const filtered =
    statusFilter === 'all'
      ? requests
      : requests.filter((r) => r.status === statusFilter);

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
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Scheduled">Scheduled</option>
          <option value="Pending Task">Pending Task</option>
          <option value="In Progress">In Progress</option>
          <option value="Awaiting Confirmation">Awaiting Confirmation</option>
          <option value="Completed">Completed</option>
          <option value="Rejected">Rejected</option>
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
                  <StatusBadge status={req.status} />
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

              <p className="text-sm text-slate-700">{req.description}</p>

              <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                <span>Date: {formatISTDateDisplay(req.request_date)}</span>
                <span>Time: {formatTimeRange(req.start_time, req.end_time)}</span>
              </div>

              {req.status === 'Rejected' && req.rejection_reason && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
                  <span className="font-semibold">Rejection Reason:</span>{' '}
                  {req.rejection_reason}
                </div>
              )}

              {req.decline_reason && req.status === 'In Progress' && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
                  <span className="font-semibold">Returned to In Progress:</span>{' '}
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
    </div>
  );
}
