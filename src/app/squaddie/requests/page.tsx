'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Eye, Lock, Search, X, XCircle } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import {
  formatISTDateDisplay,
  formatISTTimeFromTimestamp,
  formatTimeRange,
} from '@/lib/time';
import { ServiceRequest } from '@/types/database';

type ReqTab = 'All' | 'Pending' | 'Accepted' | 'Rejected';

const ACCEPTED_STATUSES = ['Scheduled', 'Pending Task', 'In Progress', 'Awaiting Confirmation', 'Completed'];

export default function SquaddieRequestsPage() {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [isCheckedIn, setIsCheckedIn] = useState<boolean | null>(null);
  const [tab, setTab] = useState<ReqTab>('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<ServiceRequest | null>(null);

  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    try {
      const [attRes, reqRes] = await Promise.all([
        fetch('/api/attendance'),
        fetch('/api/requests'),
      ]);
      if (attRes.ok) {
        const att = await attRes.json();
        setIsCheckedIn(Boolean(att.todayLog?.check_in_at && !att.todayLog?.check_out_at));
      }
      if (reqRes.ok) {
        const data = await reqRes.json();
        setRequests(data.requests ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
    const supabase = createClient();
    const channel = supabase
      .channel('squaddie-requests-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadRequests();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadRequests]);

  async function handleAccept(id: string) {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/requests/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'accept' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to accept request.');
        return;
      }
      setSelected(null);
      await loadRequests();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/requests/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reject', reason: rejectReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to reject request.');
        return;
      }
      setRejectMode(false);
      setRejectReason('');
      setSelected(null);
      await loadRequests();
    } finally {
      setSubmitting(false);
    }
  }

  if (!loading && isCheckedIn === false) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <Lock className="mx-auto h-8 w-8 text-slate-400" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">Check In Required</h1>
        <p className="mt-1 text-sm text-slate-600">
          Faculty Requests is locked until you check in on your Dashboard.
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

  const counts = {
    All: requests.length,
    Pending: requests.filter((r) => r.status === 'Pending').length,
    Accepted: requests.filter((r) => ACCEPTED_STATUSES.includes(r.status)).length,
    Rejected: requests.filter((r) => r.status === 'Rejected').length,
  };

  const filtered = requests.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      r.title.toLowerCase().includes(q) ||
      (r.faculty?.username ?? '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (tab === 'Pending') return r.status === 'Pending';
    if (tab === 'Accepted') return ACCEPTED_STATUSES.includes(r.status);
    if (tab === 'Rejected') return r.status === 'Rejected';
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Faculty Requests</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review incoming Faculty bookings and accept or respectfully decline with a reason.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(['All', 'Pending', 'Accepted', 'Rejected'] as ReqTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                tab === t
                  ? 'bg-[#007FFF] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{t}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs ${
                  tab === t ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {counts[t]}
              </span>
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search requests..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-[#007FFF] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading requests...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No requests found.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((req) => (
            <div
              key={req.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">{req.title}</h2>
                  <StatusBadge status={req.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {req.faculty?.full_name || req.faculty?.username || '—'} •{' '}
                  {req.faculty?.department || '—'}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Received: {formatISTTimeFromTimestamp(req.created_at)}
                </p>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setRejectMode(false);
                    setRejectReason('');
                    setSelected(req);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#007FFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#005BB5]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>View Request</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Request Details Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{selected.title}</h2>
                <div className="mt-1">
                  <StatusBadge status={selected.status} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {error}
              </div>
            )}

            <div className="mt-4 space-y-2.5 text-sm text-slate-700">
              <div>
                <span className="font-semibold text-slate-900">Requested By:</span>{' '}
                {selected.faculty?.full_name || selected.faculty?.username || '—'}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Department:</span>{' '}
                {selected.faculty?.department || '—'}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Date &amp; Slot:</span>{' '}
                {formatISTDateDisplay(selected.request_date)} •{' '}
                {formatTimeRange(selected.start_time, selected.end_time)}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Time Received:</span>{' '}
                {formatISTTimeFromTimestamp(selected.created_at)}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Required Skill:</span>{' '}
                {selected.required_skill || selected.service_type}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Description:</span>
                <p className="mt-1 rounded-lg bg-slate-50 p-3 text-slate-700">
                  {selected.description}
                </p>
              </div>
            </div>

            {rejectMode ? (
              <form onSubmit={handleRejectSubmit} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <label className="block text-sm font-medium text-slate-700">
                  Rejection Reason (mandatory)
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Provide a respectful reason for the Faculty..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectMode(false)}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {submitting ? 'Submitting...' : 'Confirm Rejection'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                {selected.status === 'Pending' && (
                  <>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setRejectMode(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>Reject Request</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleAccept(selected.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#007FFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005BB5] disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      <span>{submitting ? 'Accepting...' : 'Accept Request'}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
