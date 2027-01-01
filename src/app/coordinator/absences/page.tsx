'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatISTTimeFromTimestamp, getMsUntilNextISTMidnight } from '@/lib/time';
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

    let midnightTimer: ReturnType<typeof setTimeout>;
    const scheduleMidnightRefresh = () => {
      midnightTimer = setTimeout(() => {
        void loadAbsences();
        scheduleMidnightRefresh();
      }, getMsUntilNextISTMidnight());
    };
    scheduleMidnightRefresh();

    const supabase = createClient();
    const channel = supabase
      .channel('coordinator-absences-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'absence_requests' }, () => {
        void loadAbsences();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      clearTimeout(midnightTimer);
      supabase.removeChannel(channel);
    };
  }, [loadAbsences]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Absence Requests</h1>
        <p className="mt-1 text-sm text-slate-600">
          Today&apos;s absence reasons submitted by Squaddies.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading absence requests...
        </div>
      ) : absences.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No absence requests have been submitted today.
        </div>
      ) : (
        <div className="grid gap-4">
          {absences.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-1.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-base font-semibold text-slate-900">
                    {item.squaddie?.full_name || item.squaddie?.username || 'Squaddie'}
                  </span>
                  {item.squaddie?.dno && (
                    <span className="text-xs font-mono text-slate-500">
                      {item.squaddie.dno}
                    </span>
                  )}
                  {item.squaddie?.department && (
                    <span className="text-xs text-slate-500">
                      {item.squaddie.department}
                    </span>
                  )}
                </div>
                <span className="shrink-0 text-xs text-slate-400">
                  {formatISTTimeFromTimestamp(item.created_at)}
                </span>
              </div>
              <p className="text-sm text-slate-700">{item.reason}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
