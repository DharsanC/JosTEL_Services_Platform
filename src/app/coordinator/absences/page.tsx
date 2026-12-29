'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay } from '@/lib/time';
import { AbsenceRequest } from '@/types/database';

export default function CoordinatorAbsencesPage() {
  const [absences, setAbsences] = useState<AbsenceRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAbsences = useCallback(async () => {
    try {
      const res = await fetch('/api/absences');
      if (res.ok) {
        const data = await res.json();
        setAbsences(data.absences ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAbsences();
    }, 0);
    const supabase = createClient();
    const channel = supabase
      .channel('coordinator-absences-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'absence_requests' }, () => {
        void loadAbsences();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [loadAbsences]);

  async function handleAcknowledge(id: string) {
    const res = await fetch('/api/absences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'Acknowledged' }),
    });
    if (res.ok) {
      await loadAbsences();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Absence Requests</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review absence reasons submitted by Squaddies.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading absence requests...
        </div>
      ) : absences.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No absence requests have been submitted yet.
        </div>
      ) : (
        <div className="grid gap-4">
          {absences.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-base font-semibold text-slate-900">
                    {item.squaddie?.username ?? 'Squaddie'}
                  </span>
                  <span className="text-xs font-mono text-slate-500">
                    {item.squaddie?.dno ?? ''}
                  </span>
                  <span className="text-xs text-slate-500">
                    {item.squaddie?.department ?? ''}
                  </span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="text-sm text-slate-700">{item.reason}</p>
                <div className="text-xs text-slate-500">
                  Date: {formatISTDateDisplay(item.absence_date)}
                </div>
              </div>

              {item.status === 'Submitted' && (
                <button
                  type="button"
                  onClick={() => handleAcknowledge(item.id)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#007FFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#005BB5]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Acknowledge</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
