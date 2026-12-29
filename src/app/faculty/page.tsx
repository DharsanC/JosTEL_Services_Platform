'use client';

import { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Sparkles, UserCheck, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  formatISTDateDisplay,
  formatTimeRange,
  getTodayISTDateString,
} from '@/lib/time';
import { AssignedWorkSlot, Profile, SERVICE_TYPES, ServiceType } from '@/types/database';

type AvailableSquaddie = Pick<
  Profile,
  'id' | 'username' | 'full_name' | 'dno' | 'department' | 'skills' | 'preferred_tools'
> & { check_in_at: string | null };

interface MyActiveBooking {
  id: string;
  squaddie_id: string;
  service_type: string;
  request_date: string;
  start_time: string;
  end_time: string;
}

export default function FacultyBookingPage() {
  const [grouped, setGrouped] = useState<Record<string, AvailableSquaddie[]>>({});
  const [assignedWorks, setAssignedWorks] = useState<AssignedWorkSlot[]>([]);
  const [myActiveBookings, setMyActiveBookings] = useState<MyActiveBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Booking Modal State
  const [selectedSquaddie, setSelectedSquaddie] = useState<AvailableSquaddie | null>(null);
  const [selectedService, setSelectedService] = useState<ServiceType>('Video Editing');
  const [title, setTitle] = useState('');
  const [requiredSkill, setRequiredSkill] = useState('');
  const [requestDate, setRequestDate] = useState(() => getTodayISTDateString());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:00');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadAvailable = useCallback(async () => {
    try {
      const res = await fetch('/api/booking/available');
      if (res.ok) {
        const data = await res.json();
        setGrouped(data.grouped ?? {});
        setAssignedWorks(data.assignedWorks ?? []);
        setMyActiveBookings(data.myActiveBookings ?? []);
      } else {
        setError('Unable to load available Squaddies.');
      }
    } catch {
      setError('Network error while loading available Squaddies.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAvailable();
    }, 0);
    const supabase = createClient();
    const channel = supabase
      .channel('faculty-booking-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_logs' }, () => {
        void loadAvailable();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void loadAvailable();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => {
        void loadAvailable();
      })
      .subscribe();

    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [loadAvailable]);

  function openBookingModal(sq: AvailableSquaddie, service: ServiceType) {
    setSelectedSquaddie(sq);
    setSelectedService(service);
    setTitle(`${service} Request`);
    setRequiredSkill(sq.preferred_tools || service);
    setRequestDate(getTodayISTDateString());
    setStartTime('10:00');
    setEndTime('12:00');
    setDescription('');
    setFormError(null);
  }

  async function handleSubmitBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSquaddie) return;
    setFormError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          squaddie_id: selectedSquaddie.id,
          service_type: selectedService,
          title: title.trim() || selectedService,
          required_skill: requiredSkill.trim() || selectedService,
          request_date: requestDate,
          start_time: startTime,
          end_time: endTime,
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Failed to submit booking request.');
        return;
      }

      setSelectedSquaddie(null);
      setSuccess(`Booking request sent to ${selectedSquaddie.username}.`);
      await loadAvailable();
    } catch {
      setFormError('Network error while submitting booking.');
    } finally {
      setSubmitting(false);
    }
  }

  function hasMyBookingForService(service: ServiceType) {
    return myActiveBookings.some((b) => b.service_type === service);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Booking System</h1>
        <p className="mt-1 text-sm text-slate-600">
          Select a currently checked-in Squaddie grouped by service skill to submit a booking request.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {success && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {success}
          </span>
          <button
            type="button"
            onClick={() => setSuccess(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading checked-in Squaddies...
        </div>
      ) : (
        <>
          <div className="space-y-8">
            {SERVICE_TYPES.map((service) => {
              const list = grouped[service] ?? [];
              const activeForService = myActiveBookings.filter(
                (b) => b.service_type === service
              );

              return (
                <section key={service} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                      <Sparkles className="h-4 w-4 text-[#007FFF]" />
                      <span>{service}</span>
                    </h2>
                    <div className="flex items-center gap-2">
                      {hasMyBookingForService(service) && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 border border-amber-200">
                          {activeForService.length} active booking
                          {activeForService.length > 1 ? 's' : ''} (other time slots allowed)
                        </span>
                      )}
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {list.length} available
                      </span>
                    </div>
                  </div>

                  {list.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
                      No Squaddies with {service} are currently checked in.
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {list.map((sq) => {
                        const sqBookedSlots = assignedWorks
                          .filter((w) => w.squaddie_id === sq.id)
                          .concat(
                            myActiveBookings
                              .filter((b) => b.squaddie_id === sq.id)
                              .map((b) => ({
                                id: b.id,
                                squaddie_id: b.squaddie_id,
                                squaddie_name: sq.full_name || sq.username,
                                request_date: b.request_date,
                                start_time: b.start_time,
                                end_time: b.end_time,
                              }))
                          );

                        return (
                          <div
                            key={`${service}-${sq.id}`}
                            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h3 className="text-base font-semibold text-slate-900">
                                    {sq.full_name || sq.username}
                                  </h3>
                                  <p className="text-xs text-slate-500">
                                    {sq.dno || '—'} • {sq.department || 'General'}
                                  </p>
                                </div>
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                  <UserCheck className="h-3 w-3" />
                                  Checked In
                                </span>
                              </div>

                              {sq.preferred_tools && (
                                <p className="mt-3 text-xs text-slate-600">
                                  <span className="font-medium text-slate-800">Tools:</span>{' '}
                                  {sq.preferred_tools}
                                </p>
                              )}

                              {sqBookedSlots.length > 0 && (
                                <div className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                                  <div className="font-semibold text-slate-700">
                                    Booked Slots:
                                  </div>
                                  <ul className="mt-1 space-y-0.5">
                                    {sqBookedSlots.slice(0, 3).map((slot) => (
                                      <li key={slot.id}>
                                        {formatISTDateDisplay(slot.request_date)} •{' '}
                                        {formatTimeRange(slot.start_time, slot.end_time)}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => openBookingModal(sq, service)}
                              className="mt-4 w-full rounded-lg bg-[#007FFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005BB5]"
                            >
                              Book for {service}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Assigned Works View (Booked Squaddies to other Faculty — name, date, and time only) */}
          <section className="space-y-3 border-t border-slate-200 pt-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Assigned Works</h2>
              <p className="text-xs text-slate-500">
                Squaddies currently booked by other Faculty. Only Squaddie name, date, and time period are shown.
              </p>
            </div>

            {assignedWorks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
                No Squaddies are currently booked by other Faculty.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Squaddie</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Time Period</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {assignedWorks.map((slot) => (
                        <tr key={slot.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {slot.squaddie_name}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatISTDateDisplay(slot.request_date)}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {formatTimeRange(slot.start_time, slot.end_time)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {/* Booking Modal */}
      {selectedSquaddie && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Book {selectedSquaddie.username}
                </h2>
                <p className="text-xs font-medium text-[#005BB5]">{selectedService}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSquaddie(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitBooking} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Required Skill / Tool
                </label>
                <input
                  type="text"
                  value={requiredSkill}
                  onChange={(e) => setRequiredSkill(e.target.value)}
                  placeholder="e.g., Premiere Pro / DaVinci"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-sm font-medium text-slate-700">
                    <Calendar className="h-3.5 w-3.5 text-[#005BB5]" />
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    min={getTodayISTDateString()}
                    value={requestDate}
                    onChange={(e) => setRequestDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-sm font-medium text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-[#005BB5]" />
                    Start
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-sm font-medium text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-[#005BB5]" />
                    End
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the work requirements..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedSquaddie(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#007FFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005BB5] disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
