'use client';

import { useState } from 'react';
import { type AuthSession, gymApi } from '@/lib/api';
import { MemberPassTab } from '@/components/MemberPassTab';
import { OverviewTab } from '@/components/OverviewTab';
import { PosCheckInTab } from '@/components/PosCheckInTab';
import { PulseLogo } from '@/components/PulseVisuals';
import { ScheduleTab } from '@/components/ScheduleTab';

type TabKey = 'overview' | 'pos' | 'schedule' | 'member';

export default function HomePage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [tenantSlug, setTenantSlug] = useState('iron-peak');
  const [email, setEmail] = useState('admin@ironpeak.fit');
  const [password, setPassword] = useState('DemoPass123!');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [showCoachModal, setShowCoachModal] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (isRegisterMode) {
        const res = await gymApi.register({ tenantSlug, email, password });
        setSession(res);
        setActiveTab('overview');
        return;
      }

      const res = await gymApi.login({
        tenantSlug,
        email,
        password,
        mfaCode: mfaCode || undefined,
      });

      if (res.mfaRequired) {
        setMfaRequired(true);
        return;
      }

      setSession(res);
      setActiveTab('overview');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!session) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
        <div className="pulse-card rounded-3xl p-8">
          <div className="flex items-center justify-between">
            <PulseLogo />
            <span className="rounded-full border border-[#FF416C]/30 bg-[#FF416C]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#FF6B85]">
              GymApp
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-400">
            Smart Fitness Coaching, Scheduling &amp; Multi-Tenant POS Portal
          </p>

          <form onSubmit={handleAuth} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-400">
                Gym Tenant Slug
              </label>
              <input
                type="text"
                required
                value={tenantSlug}
                onChange={(e) => setTenantSlug(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#101117] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#101117] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#101117] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
              />
            </div>
            {mfaRequired && (
              <div>
                <label className="block text-xs font-medium text-[#FF8C42]">
                  TOTP MFA Code
                </label>
                <input
                  type="text"
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#FF8C42]/50 bg-[#101117] px-3.5 py-2.5 text-sm text-white focus:outline-none"
                />
              </div>
            )}

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              className="pulse-gradient-bg w-full rounded-xl py-3 text-sm font-semibold text-white shadow-lg shadow-[#FF416C]/25 transition hover:opacity-95"
            >
              {isRegisterMode ? 'Register Member' : 'Sign In'}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
            <button
              type="button"
              onClick={() => setIsRegisterMode(!isRegisterMode)}
              className="text-[#FF6B85] hover:underline"
            >
              {isRegisterMode
                ? 'Already have an account? Sign in'
                : 'New member? Register'}
            </button>
          </div>

          <div className="mt-6 border-t border-white/10 pt-4">
            <p className="text-xs text-slate-500">Demo Accounts (iron-peak):</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {[
                ['Admin', 'admin@ironpeak.fit'],
                ['Staff', 'staff@ironpeak.fit'],
                ['Trainer', 'trainer@ironpeak.fit'],
                ['Member', 'member@ironpeak.fit'],
              ].map(([label, demoEmail]) => (
                <button
                  key={demoEmail}
                  type="button"
                  onClick={() => {
                    setTenantSlug('iron-peak');
                    setEmail(demoEmail);
                    setPassword('DemoPass123!');
                  }}
                  className="rounded-xl border border-white/10 bg-[#1C1D25] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-[#FF5E62]/50 hover:text-white"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  const isStaffOrAdmin =
    session.user.role === 'admin' || session.user.role === 'staff';

  return (
    <div className="min-h-screen pb-14">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-[#0B0B0F]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-4">
            <PulseLogo />
            <span className="hidden rounded-full border border-white/10 bg-[#171820] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#FF8C42] sm:inline-block">
              {session.user.role}
            </span>
          </div>

          <nav className="hidden items-center gap-1 rounded-full border border-white/10 bg-[#15161D] p-1 md:flex">
            {(
              [
                ['overview', 'Home'],
                ['schedule', 'Workouts'],
                ...(isStaffOrAdmin ? ([['pos', 'POS & Gate']] as const) : []),
                ['member', 'Profile & Pass'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  activeTab === key
                    ? 'pulse-gradient-bg text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('member')}
              title="Open Quick QR Access Pass"
              className="pulse-gradient-bg flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold text-white shadow-lg shadow-[#FF416C]/30 transition hover:scale-105"
            >
              +
            </button>

            <div className="relative">
              <img
                src="/images/athlete-avatar.jpg"
                alt={session.user.email}
                className="h-9 w-9 rounded-full border border-white/15 object-cover bg-[#1C1D25]"
              />
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0B0B0F] bg-[#FF416C]" />
            </div>

            <button
              onClick={() => setSession(null)}
              className="rounded-full border border-white/10 bg-[#171820] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#FF416C]/40 hover:text-white"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Mobile/tablet secondary nav */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-white/5 px-6 py-2 md:hidden">
          {(
            [
              ['overview', 'Home'],
              ['schedule', 'Workouts'],
              ...(isStaffOrAdmin ? ([['pos', 'POS & Gate']] as const) : []),
              ['member', 'Profile & Pass'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                activeTab === key
                  ? 'pulse-gradient-bg text-white'
                  : 'bg-[#15161D] text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {showCoachModal && (
        <div className="mx-auto mt-6 max-w-6xl px-6">
          <div className="pulse-card flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#FF416C]/30 p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FF8C42]">
                PULSE AI Coach · Active
              </p>
              <p className="mt-1 text-sm text-white">
                You are at <strong>845/1,000</strong> daily readiness (Zone 3 · 128 BPM). Recommended next session: <strong>Mobility &amp; Recovery Flow</strong> or <strong>HIIT Cardio Blast</strong>.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowCoachModal(false);
                  setActiveTab('schedule');
                }}
                className="pulse-gradient-bg rounded-xl px-4 py-2 text-xs font-semibold text-white"
              >
                Book Recommended
              </button>
              <button
                type="button"
                onClick={() => setShowCoachModal(false)}
                className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-6 py-7">
        {activeTab === 'overview' && (
          <OverviewTab
            token={session.accessToken}
            role={session.user.role}
            email={session.user.email}
            onNavigateTab={setActiveTab}
            onOpenCoach={() => setShowCoachModal((v) => !v)}
          />
        )}
        {activeTab === 'pos' && <PosCheckInTab token={session.accessToken} />}
        {activeTab === 'schedule' && (
          <ScheduleTab token={session.accessToken} role={session.user.role} />
        )}
        {activeTab === 'member' && (
          <MemberPassTab token={session.accessToken} />
        )}
      </main>
    </div>
  );
}
