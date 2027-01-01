'use client';

import { useState } from 'react';
import { CheckCircle2, IndianRupee, Save } from 'lucide-react';
import { ProfileForm } from '@/components/ProfileForm';
import { Profile } from '@/types/database';

export function CoordinatorSettingsClient({
  initialProfile,
  initialHourlyRate,
}: {
  initialProfile: Profile;
  initialHourlyRate: number;
}) {
  const [hourlyRate, setHourlyRate] = useState(String(initialHourlyRate));
  const [savingRate, setSavingRate] = useState(false);
  const [rateError, setRateError] = useState<string | null>(null);
  const [rateSuccess, setRateSuccess] = useState<string | null>(null);

  async function handleSaveRate(e: React.FormEvent) {
    e.preventDefault();
    setRateError(null);
    setRateSuccess(null);

    const parsed = Number(hourlyRate);
    if (!Number.isInteger(parsed) || parsed < 5 || parsed % 5 !== 0) {
      setRateError('Hourly salary must be a whole number of at least ₹5 in steps of 5 (e.g. 50, 55, 60).');
      return;
    }

    setSavingRate(true);
    try {
      const res = await fetch('/api/settings/hourly-rate', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hourlyRate: parsed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRateError(data.error || 'Failed to update hourly salary.');
        return;
      }
      setHourlyRate(String(data.hourlyRate));
      setRateSuccess(`Saved: For 1 Hour Work: ₹${data.hourlyRate}`);
    } catch {
      setRateError('Network error while saving hourly salary.');
    } finally {
      setSavingRate(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Part 1: Profile */}
      <ProfileForm initialProfile={initialProfile} />

      {/* Part 2: Work Hour Salary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <IndianRupee className="h-5 w-5 text-[#F28500]" />
            <span>Work Hour Salary</span>
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            For 1 Hour Work: <span className="font-semibold text-slate-900">₹{hourlyRate || '50'}</span>.
            This rate applies to every Payroll salary calculation made after saving.
          </p>
        </div>

        {rateError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {rateError}
          </div>
        )}
        {rateSuccess && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{rateSuccess}</span>
          </div>
        )}

        <form onSubmit={handleSaveRate} className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="sm:w-64">
            <label
              htmlFor="hourlyRate"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              For 1 Hour Work (₹)
            </label>
            <input
              id="hourlyRate"
              type="number"
              step="5"
              min="5"
              required
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
            />
          </div>

          <button
            type="submit"
            disabled={savingRate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F28500] px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-[#d97706] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{savingRate ? 'Saving...' : 'Save Hourly Salary'}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
