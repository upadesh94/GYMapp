'use client';

import { useEffect, useState } from 'react';
import type {
  ClassScheduleDto,
  MembershipPlanDto,
  OperationalOverviewDto,
  UserRole,
} from '@gymapp/contracts';
import { gymApi } from '@/lib/api';
import {
  ActivityRingsCard,
  AiCoachBadge,
  HeartRateCard,
} from '@/components/PulseVisuals';

interface OverviewTabProps {
  token: string;
  role: UserRole;
  email: string;
  onNavigateTab: (tab: 'overview' | 'pos' | 'schedule' | 'member') => void;
  onOpenCoach: () => void;
}

const WORKOUT_MEDIA = [
  {
    img: '/images/workout-strength.jpg',
    fallbackTitle: 'Upper Body Strength',
    meta: '45 min · Intermediate',
    time: '9:00 AM',
    color: 'text-[#FF5872]',
    badgeBg: 'bg-[#FF416C]/15 text-[#FF5872]',
    icon: '🏋️',
  },
  {
    img: '/images/workout-hiit.jpg',
    fallbackTitle: 'HIIT Cardio Blast',
    meta: '30 min · High Intensity',
    time: '12:30 PM',
    color: 'text-[#FF8C42]',
    badgeBg: 'bg-[#FF8C42]/15 text-[#FF8C42]',
    icon: '⏱',
  },
  {
    img: '/images/workout-yoga.jpg',
    fallbackTitle: 'Yoga Flow',
    meta: '20 min · Flexibility',
    time: '6:00 PM',
    color: 'text-[#F46B9C]',
    badgeBg: 'bg-[#F46B9C]/15 text-[#F46B9C]',
    icon: '🪷',
  },
];

function displayNameFromEmail(email: string): string {
  const handle = email.split('@')[0] || 'Alex';
  const clean = handle.replace(/[._-]+/g, ' ').trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function OverviewTab({
  token,
  role,
  email,
  onNavigateTab,
  onOpenCoach,
}: OverviewTabProps) {
  const [overview, setOverview] = useState<OperationalOverviewDto | null>(null);
  const [plans, setPlans] = useState<MembershipPlanDto[]>([]);
  const [classes, setClasses] = useState<ClassScheduleDto[]>([]);
  const [period, setPeriod] = useState<'today' | 'week'>('today');
  const [planName, setPlanName] = useState('');
  const [priceDollars, setPriceDollars] = useState('89');
  const [cycle, setCycle] = useState<'monthly' | 'annual' | 'drop_in'>('monthly');
  const [credits, setCredits] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    const [plansRes, overviewRes, locsRes] = await Promise.all([
      gymApi.getPlans(token),
      role === 'admin' || role === 'staff'
        ? gymApi.getOverview(token)
        : Promise.resolve(null),
      gymApi.getLocations(token),
    ]);
    setPlans(plansRes);
    setOverview(overviewRes);
    if (locsRes[0]) {
      const clsRes = await gymApi.getLocationClasses(token, locsRes[0].id);
      setClasses(clsRes);
    }
  };

  useEffect(() => {
    load().catch((err: Error) => setStatusMsg(err.message));
  }, [token, role]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await gymApi.createPlan(token, {
        name: planName,
        billingCycle: cycle,
        priceCents: Math.round(Number(priceDollars) * 100),
        classCredits: credits ? Number(credits) : null,
      });
      setPlanName('');
      setCredits('');
      setStatusMsg('Membership plan created.');
      await load();
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  };

  const quickBook = async (scheduleId: string, title: string) => {
    setStatusMsg(null);
    try {
      const res = await gymApi.bookClass(token, scheduleId);
      setStatusMsg(`Booked "${title}" (${res.status})!`);
      await load();
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  };

  const greetingName = displayNameFromEmail(email);
  const score = period === 'today' ? 845 : 918;
  const calories = period === 'today' ? '632' : '4,890';
  const caloriesGoal = period === 'today' ? '/ 800 kcal' : '/ 5,600 kcal';
  const steps = period === 'today' ? '12,456' : '74,310';
  const stepsGoal = period === 'today' ? '/ 10,000' : '/ 70,000';
  const activeMin = period === 'today' ? '78' : '415';
  const activeGoal = period === 'today' ? '/ 60 min' : '/ 360 min';

  return (
    <div className="space-y-6">
      {/* Greeting + AI Coach Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">Good morning,</p>
          <h1 className="mt-0.5 text-3xl font-bold tracking-tight text-white">
            {greetingName} <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Ready to crush your goals today?
          </p>
        </div>

        <AiCoachBadge onClick={onOpenCoach} />
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-[#FF5E62]/30 bg-[#FF416C]/10 px-4 py-2.5 text-sm text-[#FF9282]">
          {statusMsg}
        </div>
      )}

      {/* PULSE Activity Rings + Stacked Metrics */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <ActivityRingsCard
            score={score}
            rating={period === 'today' ? 'Excellent ⚡' : 'Peak Week ⚡'}
            period={period}
            onPeriodChange={setPeriod}
          />
        </div>

        <div className="flex flex-col justify-between gap-4 lg:col-span-7">
          {[
            {
              title: 'Calories',
              value: calories,
              goal: caloriesGoal,
              accent: 'text-[#FF4F6D]',
              iconBg: 'bg-[#FF416C]/15 text-[#FF5872]',
              icon: '🔥',
            },
            {
              title: 'Steps',
              value: steps,
              goal: stepsGoal,
              accent: 'text-[#FF8C42]',
              iconBg: 'bg-[#FF8C42]/15 text-[#FF8C42]',
              icon: '👣',
            },
            {
              title: 'Active Min',
              value: activeMin,
              goal: activeGoal,
              accent: 'text-[#FFA36C]',
              iconBg: 'bg-[#FFA36C]/15 text-[#FFA36C]',
              icon: '⏱',
            },
          ].map((stat) => (
            <button
              key={stat.title}
              type="button"
              onClick={() => onNavigateTab('member')}
              className="pulse-card group flex items-center justify-between rounded-3xl px-5 py-4 text-left transition hover:border-[#FF5E62]/40"
            >
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-full text-xl ${stat.iconBg}`}
                >
                  {stat.icon}
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400">{stat.title}</p>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className={`text-2xl font-bold tabular-nums ${stat.accent}`}>
                      {stat.value}
                    </span>
                    <span className="text-xs text-slate-500">{stat.goal}</span>
                  </div>
                </div>
              </div>
              <span className="text-lg text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white">
                ›
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Heart Rate Waveform Card */}
      <HeartRateCard />

      {/* Today's Workouts / Branch Classes */}
      <section className="pulse-card rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Today&apos;s Workouts</h2>
            <p className="text-xs text-slate-400">
              Live scheduled sessions &amp; curated training blocks
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('schedule')}
            className="text-sm font-semibold text-[#FF5872] transition hover:text-[#FF8C42]"
          >
            See All →
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {WORKOUT_MEDIA.map((item, idx) => {
            const liveClass = classes[idx];
            const title = liveClass ? liveClass.title : item.fallbackTitle;
            const subtitle = liveClass
              ? `${liveClass.available_spots}/${liveClass.max_capacity} spots · ${liveClass.session_type.replace('_', ' ')}`
              : item.meta;
            const timeLabel = liveClass
              ? new Date(liveClass.start_time).toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit',
                })
              : item.time;

            return (
              <div
                key={title + idx}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/5 bg-[#1B1C24] p-3 transition hover:border-[#FF5E62]/30"
              >
                <div className="flex items-center gap-4">
                  <img
                    src={item.img}
                    alt={title}
                    className="h-14 w-24 rounded-xl object-cover bg-[#101116]"
                  />
                  <div
                    className={`hidden h-10 w-10 items-center justify-center rounded-full sm:flex ${item.badgeBg}`}
                  >
                    <span>{item.icon}</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{title}</h3>
                    <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className={`text-sm font-semibold ${item.color}`}>
                    {timeLabel}
                  </span>
                  {liveClass ? (
                    <button
                      type="button"
                      onClick={() => quickBook(liveClass.id, liveClass.title)}
                      className="rounded-xl bg-[#272834] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#FF416C]"
                    >
                      Book ›
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('schedule')}
                      className="rounded-xl bg-[#272834] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-[#FF416C] hover:text-white"
                    >
                      Explore ›
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Admin/Staff Operational KPIs */}
      {overview && (
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: 'Active Members', value: String(overview.activeSubscriptions), tone: 'text-[#FF5872]' },
            {
              label: 'Revenue',
              value: `$${(overview.totalRevenueCents / 100).toFixed(0)}`,
              tone: 'text-[#FF8C42]',
            },
            { label: 'Granted Entry', value: String(overview.grantedCheckIns), tone: 'text-emerald-400' },
            { label: 'Denied Entry', value: String(overview.deniedCheckIns), tone: 'text-rose-400' },
            { label: 'Booked Spots', value: String(overview.confirmedBookings), tone: 'text-indigo-300' },
          ].map((kpi) => (
            <div key={kpi.label} className="pulse-card rounded-2xl p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {kpi.label}
              </p>
              <p className={`mt-2 text-2xl font-bold tabular-nums ${kpi.tone}`}>
                {kpi.value}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Membership Plans & Admin Plan Builder */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="pulse-card rounded-3xl p-6">
          <h2 className="text-base font-semibold text-white">Membership Tiers</h2>
          <div className="mt-4 space-y-3">
            {plans.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-2xl border border-white/5 bg-[#1B1C24] px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-white">{p.name}</p>
                  <p className="text-xs text-slate-400">
                    {p.billing_cycle} · {p.class_credits ?? 'Unlimited'} credits
                  </p>
                </div>
                <span className="pulse-gradient-text text-base font-bold tabular-nums">
                  ${(p.price_cents / 100).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {role === 'admin' && (
          <section className="pulse-card rounded-3xl p-6">
            <h2 className="text-base font-semibold text-white">
              Create Membership Tier
            </h2>
            <form onSubmit={handleCreatePlan} className="mt-4 space-y-3">
              <input
                type="text"
                required
                placeholder="Plan Name (e.g. Pulse Black Unlimited)"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#111218] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#FF5E62] focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={cycle}
                  onChange={(e) =>
                    setCycle(e.target.value as 'monthly' | 'annual' | 'drop_in')
                  }
                  className="rounded-xl border border-white/10 bg-[#111218] px-3 py-2.5 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                  <option value="drop_in">Drop-In</option>
                </select>
                <input
                  type="number"
                  required
                  min="0"
                  placeholder="Price ($)"
                  value={priceDollars}
                  onChange={(e) => setPriceDollars(e.target.value)}
                  className="rounded-xl border border-white/10 bg-[#111218] px-3 py-2.5 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
                />
                <input
                  type="number"
                  min="1"
                  placeholder="Credits (∞)"
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                  className="rounded-xl border border-white/10 bg-[#111218] px-3 py-2.5 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="pulse-gradient-bg rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#FF416C]/20 transition hover:opacity-95"
              >
                Create Plan
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
