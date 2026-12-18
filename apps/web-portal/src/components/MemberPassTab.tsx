'use client';

import { useEffect, useState } from 'react';
import type {
  AccessPassDto,
  MembershipPlanDto,
  SubscriptionDto,
} from '@gymapp/contracts';
import { gymApi } from '@/lib/api';

export function MemberPassTab({ token }: { token: string }) {
  const [pass, setPass] = useState<AccessPassDto | null>(null);
  const [plans, setPlans] = useState<MembershipPlanDto[]>([]);
  const [subs, setSubs] = useState<SubscriptionDto[]>([]);
  const [exportedJson, setExportedJson] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const [p, pl, s] = await Promise.all([
      gymApi.getAccessPass(token),
      gymApi.getPlans(token),
      gymApi.getMySubscriptions(token),
    ]);
    setPass(p);
    setPlans(pl);
    setSubs(s);
  };

  useEffect(() => {
    load().catch((err: Error) => setMsg(err.message));
  }, [token]);

  const handleSubscribe = async (planId: string) => {
    setMsg(null);
    try {
      await gymApi.createSubscription(
        token,
        planId,
        'tok_web_portal_demo',
        `web-${crypto.randomUUID()}`,
      );
      setMsg('Subscription activated!');
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const handleFreeze = async (subId: string) => {
    const start = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
    await gymApi.freezeSubscription(token, subId, start, end);
    setMsg('Subscription frozen for 14 days.');
    await load();
  };

  const handleExport = async () => {
    const data = await gymApi.exportPrivacyData(token);
    setExportedJson(JSON.stringify(data, null, 2));
  };

  return (
    <div className="space-y-6">
      {msg && (
        <p className="rounded-2xl border border-[#FF5E62]/30 bg-[#FF416C]/10 px-4 py-2.5 text-sm text-[#FF9282]">
          {msg}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="pulse-card rounded-3xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Contactless QR / NFC Access Pass
              </h2>
              <p className="text-xs text-slate-400">30s HMAC Online + 12h Offline Fallback</p>
            </div>
            <button
              onClick={load}
              className="pulse-gradient-bg rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-[#FF416C]/20"
            >
              Rotate Token
            </button>
          </div>
          {pass && (
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <p className="text-slate-400">
                  Online QR/NFC Token ({pass.expiresInSeconds}s TTL):
                </p>
                <p className="mt-1 break-all rounded-2xl border border-white/5 bg-[#111218] p-3 font-mono text-[#FF7D6B]">
                  {pass.qrToken}
                </p>
              </div>
              <div>
                <p className="text-slate-400">
                  Cached Offline Token ({pass.offlineExpiresInSeconds / 3600}h TTL):
                </p>
                <p className="mt-1 break-all rounded-2xl border border-white/5 bg-[#111218] p-3 font-mono text-[#FF9E64]">
                  {pass.offlineToken}
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="pulse-card rounded-3xl p-6">
          <h2 className="text-base font-semibold text-white">
            Subscriptions &amp; Tokenized Checkout
          </h2>
          <div className="mt-4 space-y-2.5">
            {subs.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-2xl border border-white/5 bg-[#1B1C24] px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-semibold capitalize text-white">
                    {s.status}
                  </span>
                  <p className="text-xs text-slate-400">
                    Credits: {s.remaining_credits ?? 'Unlimited'}
                  </p>
                </div>
                {s.status === 'active' && (
                  <button
                    onClick={() => handleFreeze(s.id)}
                    className="rounded-xl border border-[#FF8C42]/40 bg-[#FF8C42]/10 px-3 py-1.5 text-xs font-semibold text-[#FFA36C] hover:bg-[#FF8C42]/20"
                  >
                    Freeze 14d
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="mt-5 space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Subscribe to a Plan
            </p>
            <div className="flex flex-wrap gap-2">
              {plans.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleSubscribe(p.id)}
                  className="pulse-gradient-bg rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-md shadow-[#FF416C]/20"
                >
                  {p.name} (${(p.price_cents / 100).toFixed(0)})
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="pulse-card rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              GDPR / CCPA Data Privacy
            </h2>
            <p className="text-xs text-slate-400">
              Self-service encrypted profile, booking &amp; check-in export
            </p>
          </div>
          <button
            onClick={handleExport}
            className="rounded-xl border border-white/10 bg-[#23242E] px-4 py-2 text-xs font-semibold text-white hover:border-[#FF5E62]/50"
          >
            Export My Data (JSON)
          </button>
        </div>
        {exportedJson && (
          <pre className="mt-4 max-h-64 overflow-auto rounded-2xl border border-white/5 bg-[#111218] p-4 text-xs text-slate-300">
            {exportedJson}
          </pre>
        )}
      </section>
    </div>
  );
}
