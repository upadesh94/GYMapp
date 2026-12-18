'use client';

import { useEffect, useState } from 'react';
import type {
  ClassScheduleDto,
  LocationDto,
  UserRole,
} from '@gymapp/contracts';
import { gymApi, type RosterEntryDto } from '@/lib/api';

const IMAGES = [
  '/images/workout-strength.jpg',
  '/images/workout-hiit.jpg',
  '/images/workout-yoga.jpg',
];

export function ScheduleTab({ token, role }: { token: string; role: UserRole }) {
  const [locations, setLocations] = useState<LocationDto[]>([]);
  const [selectedLoc, setSelectedLoc] = useState('');
  const [classes, setClasses] = useState<ClassScheduleDto[]>([]);
  const [myBookings, setMyBookings] = useState<
    Array<{ id: string; schedule_id: string; status: string; title: string }>
  >([]);
  const [roster, setRoster] = useState<RosterEntryDto[]>([]);
  const [activeRosterClass, setActiveRosterClass] = useState<string | null>(
    null,
  );
  const [title, setTitle] = useState('');
  const [capacity, setCapacity] = useState('15');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadClasses = async (locId: string) => {
    const [cls, mine] = await Promise.all([
      gymApi.getLocationClasses(token, locId),
      gymApi.getMyBookings(token),
    ]);
    setClasses(cls);
    setMyBookings(mine);
  };

  useEffect(() => {
    gymApi
      .getLocations(token)
      .then((locs) => {
        setLocations(locs);
        if (locs[0]) {
          setSelectedLoc(locs[0].id);
          return loadClasses(locs[0].id);
        }
      })
      .catch((err: Error) => setFeedback(err.message));
  }, [token]);

  const handleBook = async (scheduleId: string) => {
    setFeedback(null);
    try {
      const res = await gymApi.bookClass(token, scheduleId);
      setFeedback(`Booking ${res.status}!`);
      await loadClasses(selectedLoc);
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleCancel = async (bookingId: string) => {
    setFeedback(null);
    try {
      await gymApi.cancelBooking(token, bookingId);
      setFeedback('Booking canceled.');
      await loadClasses(selectedLoc);
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleViewRoster = async (scheduleId: string) => {
    const rows = await gymApi.getClassRoster(token, scheduleId);
    setActiveRosterClass(scheduleId);
    setRoster(rows);
  };

  const handleAttendance = async (
    bookingId: string,
    status: 'attended' | 'no_show',
  ) => {
    await gymApi.markAttendance(token, bookingId, status);
    if (activeRosterClass) {
      await handleViewRoster(activeRosterClass);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const start = new Date(Date.now() + 3 * 3600 * 1000);
    const end = new Date(start.getTime() + 3600 * 1000);
    await gymApi.createClass(token, {
      locationId: selectedLoc,
      title,
      sessionType: 'group_class',
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      maxCapacity: Number(capacity),
      waitlistCapacity: 4,
    });
    setTitle('');
    setFeedback('Class scheduled.');
    await loadClasses(selectedLoc);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Branch
          </span>
          <select
            value={selectedLoc}
            onChange={(e) => {
              setSelectedLoc(e.target.value);
              loadClasses(e.target.value);
            }}
            className="rounded-xl border border-white/10 bg-[#171820] px-3.5 py-2 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
          >
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
        </div>
        {feedback && (
          <p className="rounded-full bg-[#FF416C]/15 px-3.5 py-1 text-xs font-medium text-[#FF7D6B]">
            {feedback}
          </p>
        )}
      </div>

      {(role === 'admin' || role === 'staff') && selectedLoc && (
        <form
          onSubmit={handleCreateClass}
          className="pulse-card flex flex-wrap items-center gap-3 rounded-3xl p-4"
        >
          <input
            type="text"
            required
            placeholder="New Class Title (e.g. Kettlebell Conditioning)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-w-[260px] flex-1 rounded-xl border border-white/10 bg-[#111218] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#FF5E62] focus:outline-none"
          />
          <input
            type="number"
            min="1"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            className="w-24 rounded-xl border border-white/10 bg-[#111218] px-3 py-2.5 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
          />
          <button
            type="submit"
            className="pulse-gradient-bg rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#FF416C]/20"
          >
            Schedule Class
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {classes.map((cls, idx) => {
          const existing = myBookings.find(
            (b) =>
              b.schedule_id === cls.id &&
              (b.status === 'confirmed' || b.status === 'waitlisted'),
          );
          return (
            <div
              key={cls.id}
              className="pulse-card flex flex-col justify-between overflow-hidden rounded-3xl"
            >
              <div>
                <div className="relative h-32 w-full overflow-hidden bg-[#101117]">
                  <img
                    src={IMAGES[idx % IMAGES.length]}
                    alt={cls.title}
                    className="h-full w-full object-cover opacity-80"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#16171E] via-transparent to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-[#FF8C42] backdrop-blur">
                    {cls.session_type.replace('_', ' ')}
                  </span>
                  <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                    {cls.available_spots}/{cls.max_capacity} spots
                  </span>
                </div>
                <div className="p-5 pb-2">
                  <h3 className="text-base font-semibold text-white">
                    {cls.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(cls.start_time).toLocaleString()}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 p-5 pt-3">
                {existing ? (
                  <button
                    onClick={() => handleCancel(existing.id)}
                    className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                  >
                    Cancel ({existing.status})
                  </button>
                ) : (
                  <button
                    onClick={() => handleBook(cls.id)}
                    className="pulse-gradient-bg rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-md shadow-[#FF416C]/20"
                  >
                    Book Spot
                  </button>
                )}
                {(role === 'trainer' || role === 'staff' || role === 'admin') && (
                  <button
                    onClick={() => handleViewRoster(cls.id)}
                    className="rounded-xl border border-white/10 bg-[#23242E] px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white"
                  >
                    Roster
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {activeRosterClass && (
        <section className="pulse-card rounded-3xl p-6">
          <h3 className="text-base font-semibold text-white">Class Roster</h3>
          <div className="mt-4 space-y-2.5">
            {roster.length === 0 && (
              <p className="text-sm text-slate-400">No bookings yet.</p>
            )}
            {roster.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-[#1B1C24] px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-medium text-white">{entry.email}</span>
                  <span className="ml-3 rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-slate-300">
                    {entry.status}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAttendance(entry.id, 'attended')}
                    className="rounded-xl bg-emerald-600/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30"
                  >
                    Attended
                  </button>
                  <button
                    onClick={() => handleAttendance(entry.id, 'no_show')}
                    className="rounded-xl bg-rose-600/20 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-600/30"
                  >
                    No-Show
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
