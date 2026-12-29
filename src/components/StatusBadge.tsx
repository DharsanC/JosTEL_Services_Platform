import { AttendanceStatus, RequestStatus } from '@/types/database';

type BadgeVariant = RequestStatus | AttendanceStatus | 'Active' | 'Inactive' | 'Submitted' | 'Acknowledged' | 'Not Checked In';

const BADGE_STYLES: Record<string, string> = {
  Pending: 'bg-amber-50 text-amber-900 border-amber-200',
  Rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  Scheduled: 'bg-sky-50 text-[#004799] border-sky-200',
  'Pending Task': 'bg-orange-50 text-orange-900 border-orange-200',
  'In Progress': 'bg-blue-50 text-[#004799] border-blue-200',
  'Awaiting Confirmation': 'bg-purple-50 text-purple-900 border-purple-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Present: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Late: 'bg-amber-50 text-amber-900 border-amber-200',
  Absent: 'bg-rose-50 text-rose-800 border-rose-200',
  'Not Checked In': 'bg-slate-100 text-slate-700 border-slate-200',
  Active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  Submitted: 'bg-amber-50 text-amber-900 border-amber-200',
  Acknowledged: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export function StatusBadge({ status }: { status: BadgeVariant | string }) {
  const style = BADGE_STYLES[status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${style}`}
    >
      {status}
    </span>
  );
}
