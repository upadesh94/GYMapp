'use client';

import { useEffect, useState } from 'react';
import type { LocationDto, VerifyAccessResponseDto } from '@gymapp/contracts';
import { type CheckInLogDto, gymApi } from '@/lib/api';

export function PosCheckInTab({ token }: { token: string }) {
  const [locations, setLocations] = useState<LocationDto[]>([]);
  const [selectedLoc, setSelectedLoc] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [verifyResult, setVerifyResult] =
    useState<VerifyAccessResponseDto | null>(null);
  const [manualUserId, setManualUserId] = useState('');
  const [manualReason, setManualReason] = useState('Front-desk manual check-in');
  const [logs, setLogs] = useState<CheckInLogDto[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const refreshLogs = async () => {
    const [locs, recent] = await Promise.all([
      gymApi.getLocations(token),
      gymApi.getRecentCheckIns(token),
    ]);
    setLocations(locs);
    if (!selectedLoc && locs[0]) setSelectedLoc(locs[0].id);
    setLogs(recent);
  };

  useEffect(() => {
    refreshLogs().catch((err: Error) => setMessage(err.message));
  }, [token]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await gymApi.verifyPass({
        token: qrInput.trim(),
        locationId: selectedLoc,
        method: 'qr',
      });
      setVerifyResult(res);
      await refreshLogs();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const handleManualOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await gymApi.manualCheckIn(token, {
        locationId: selectedLoc,
        memberUserId: manualUserId.trim(),
        reason: manualReason,
      });
      setManualUserId('');
      setMessage('Manual override recorded and audited.');
      await refreshLogs();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Turnstile / Desk Branch
        </label>
        <select
          value={selectedLoc}
          onChange={(e) => setSelectedLoc(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#171820] px-3.5 py-2 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
        >
          {locations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="pulse-card rounded-3xl p-6">
          <h2 className="text-base font-semibold text-white">
            Turnstile QR / NFC Kiosk Verifier
          </h2>
          <form onSubmit={handleVerify} className="mt-4 space-y-3">
            <textarea
              rows={3}
              required
              placeholder="Paste 30s HMAC QR token or 12h offline token..."
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-[#111218] p-3.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#FF5E62] focus:outline-none"
            />
            <button
              type="submit"
              className="pulse-gradient-bg rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#FF416C]/20"
            >
              Verify &amp; Unlock Turnstile
            </button>
          </form>
          {verifyResult && (
            <div
              className={`mt-4 rounded-2xl border p-3.5 text-sm ${
                verifyResult.status === 'granted'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              Status: <strong>{verifyResult.status.toUpperCase()}</strong>
              {verifyResult.denialReason &&
                ` · Reason: ${verifyResult.denialReason}`}
            </div>
          )}
        </section>

        <section className="pulse-card rounded-3xl p-6">
          <h2 className="text-base font-semibold text-white">
            Manual Front-Desk Override
          </h2>
          <form onSubmit={handleManualOverride} className="mt-4 space-y-3">
            <input
              type="text"
              required
              placeholder="Member UUID (e.g. cccccccc-cccc-4ccc-8ccc-ccccccccccc4)"
              value={manualUserId}
              onChange={(e) => setManualUserId(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#111218] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#FF5E62] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Audit Reason"
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#111218] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5E62] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl border border-[#FF8C42]/40 bg-[#FF8C42]/15 px-5 py-2.5 text-sm font-semibold text-[#FFA36C] hover:bg-[#FF8C42]/25"
            >
              Grant Manual Entry
            </button>
          </form>
          {message && <p className="mt-3 text-xs text-[#FF8C42]">{message}</p>}
        </section>
      </div>

      <section className="pulse-card rounded-3xl p-6">
        <h2 className="text-base font-semibold text-white">Recent Check-In Log</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2.5">Member</th>
                <th className="py-2.5">Branch</th>
                <th className="py-2.5">Method</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {logs.map((row) => (
                <tr key={row.id}>
                  <td className="py-3 text-white">{row.user_email}</td>
                  <td className="py-3 text-slate-400">{row.location_name}</td>
                  <td className="py-3 uppercase text-slate-400">{row.method}</td>
                  <td className="py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        row.status === 'granted'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="py-3 text-xs text-slate-500">
                    {new Date(row.checked_in_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
