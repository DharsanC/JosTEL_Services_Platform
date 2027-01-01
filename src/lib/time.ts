const IST_TIMEZONE = 'Asia/Kolkata';

export function getTodayISTDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

export function getTodayISTBoundsIso(now: Date = new Date()): {
  todayIST: string;
  startIso: string;
  endIso: string;
} {
  const todayIST = getTodayISTDateString(now);
  const startDate = new Date(`${todayIST}T00:00:00+05:30`);
  const endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000);
  return {
    todayIST,
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
  };
}

export function getMsUntilNextISTMidnight(now: Date = new Date()): number {
  const { endIso } = getTodayISTBoundsIso(now);
  return Math.max(1000, new Date(endIso).getTime() - now.getTime() + 250);
}

export function getISTTimeParts(now: Date = new Date()): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return { hour, minute };
}

export function formatISTDateDisplay(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatISTTimeFromTimestamp(ts: string | null | undefined): string {
  if (!ts) return '—';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatTime24To12(timeStr: string | null | undefined): string {
  if (!timeStr) return '—';
  const [hRaw, mRaw] = timeStr.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTimeRange(startTime: string, endTime: string): string {
  return `${formatTime24To12(startTime)} – ${formatTime24To12(endTime)}`;
}

export function computeHoursBetween(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  const diffHours = Math.max(0, (end - start) / (1000 * 60 * 60));
  return Math.round(diffHours * 100) / 100;
}

export function formatDurationFromStart(startIso: string, nowMs: number = Date.now()): string {
  const start = new Date(startIso).getTime();
  const diffSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}
