'use client';

import { useCallback, useEffect, useState } from 'react';
import { PaginationControls } from '@/components/PaginationControls';
import { StatusBadge } from '@/components/StatusBadge';
import { createClient } from '@/lib/supabase/client';
import { formatISTDateDisplay, formatTimeRange } from '@/lib/time';
import { ServiceRequest } from '@/types/database';

type ColumnKey = 'pending_requests' | 'pending_tasks' | 'scheduled_tasks';

interface ColumnState {
  items: ServiceRequest[];
  total: number;
  page: number;
}

const COLUMN_PAGE_SIZE = 5;

const COLUMN_DEFS: Array<{
  key: ColumnKey;
  title: string;
  accent: string;
}> = [
  { key: 'pending_requests', title: 'Pending Requests', accent: 'border-t-amber-500' },
  { key: 'pending_tasks', title: 'Pending Tasks', accent: 'border-t-[#007FFF]' },
  { key: 'scheduled_tasks', title: 'Scheduled Tasks', accent: 'border-t-[#F28500]' },
];

export default function AdminPendingActivitiesPage() {
  const [columns, setColumns] = useState<Record<ColumnKey, ColumnState>>({
    pending_requests: { items: [], total: 0, page: 1 },
    pending_tasks: { items: [], total: 0, page: 1 },
    scheduled_tasks: { items: [], total: 0, page: 1 },
  });
  const [loading, setLoading] = useState(true);

  const loadColumn = useCallback(async (colKey: ColumnKey, page: number) => {
    const res = await fetch(
      `/api/requests?column=${colKey}&page=${page}&pageSize=${COLUMN_PAGE_SIZE}`
    );
    if (!res.ok) return;
    const data = await res.json();
    const total = data.total ?? 0;
    const maxPage = Math.max(1, Math.ceil(total / COLUMN_PAGE_SIZE));

    if (page > maxPage) {
      setColumns((prev) => ({
        ...prev,
        [colKey]: { ...prev[colKey], page: maxPage },
      }));
      return;
    }

    setColumns((prev) => ({
      ...prev,
      [colKey]: {
        items: data.requests ?? [],
        total,
        page,
      },
    }));
  }, []);

  const loadAllColumns = useCallback(
    async (pages: Record<ColumnKey, number>) => {
      try {
        await Promise.all([
          loadColumn('pending_requests', pages.pending_requests),
          loadColumn('pending_tasks', pages.pending_tasks),
          loadColumn('scheduled_tasks', pages.scheduled_tasks),
        ]);
      } finally {
        setLoading(false);
      }
    },
    [loadColumn]
  );

  const pendingReqPage = columns.pending_requests.page;
  const pendingTaskPage = columns.pending_tasks.page;
  const scheduledTaskPage = columns.scheduled_tasks.page;

  useEffect(() => {
    const pages = {
      pending_requests: pendingReqPage,
      pending_tasks: pendingTaskPage,
      scheduled_tasks: scheduledTaskPage,
    };

    const t = setTimeout(() => {
      void loadAllColumns(pages);
    }, 0);

    const supabase = createClient();
    const channel = supabase
      .channel('admin-kanban-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadAllColumns(pages);
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [loadAllColumns, pendingReqPage, pendingTaskPage, scheduledTaskPage]);

  function handlePageChange(colKey: ColumnKey, nextPage: number) {
    setColumns((prev) => ({
      ...prev,
      [colKey]: { ...prev[colKey], page: nextPage },
    }));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pending Activities</h1>
        <p className="mt-1 text-sm text-slate-600">
          Live Kanban board of all active requests and scheduled tasks.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading Kanban board...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {COLUMN_DEFS.map((def) => {
            const col = columns[def.key];
            return (
              <div
                key={def.key}
                className={`flex flex-col justify-between rounded-xl border border-slate-200 border-t-4 ${def.accent} bg-slate-100/70 p-4`}
              >
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                      {def.title}
                    </h2>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-700 shadow-2xs">
                      {col.total}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {col.items.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-300 bg-white/70 p-5 text-center text-xs text-slate-500">
                        No items in this column.
                      </div>
                    ) : (
                      col.items.map((card) => (
                        <div
                          key={card.id}
                          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
                            <StatusBadge status={card.status} />
                          </div>
                          <div className="text-xs text-slate-600">
                            <span className="font-medium text-slate-800">Faculty:</span>{' '}
                            {card.faculty?.full_name || card.faculty?.username || '—'}
                          </div>
                          <div className="text-xs text-slate-600">
                            <span className="font-medium text-slate-800">Squaddie:</span>{' '}
                            {card.squaddie?.username || '—'}
                          </div>
                          <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-500">
                            <span>{formatTimeRange(card.start_time, card.end_time)}</span>
                            <span>{formatISTDateDisplay(card.request_date)}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <PaginationControls
                  compact
                  page={col.page}
                  pageSize={COLUMN_PAGE_SIZE}
                  total={col.total}
                  onPageChange={(nextPage) => handlePageChange(def.key, nextPage)}
                  itemLabel=""
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
