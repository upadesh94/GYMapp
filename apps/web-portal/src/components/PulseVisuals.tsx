'use client';

import { useState } from 'react';

export function PulseLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={compact ? 22 : 26}
        height={compact ? 22 : 26}
        viewBox="0 0 28 24"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pulseWaveGrad" x1="0" y1="12" x2="28" y2="12" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF3D68" />
            <stop offset="100%" stopColor="#FF8C42" />
          </linearGradient>
        </defs>
        <path
          d="M2 13H6.5L9.5 5L14 19.5L18 8.5L20.5 13H26"
          stroke="url(#pulseWaveGrad)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-bold tracking-[0.22em] text-white ${
          compact ? 'text-base' : 'text-lg'
        }`}
      >
        PULSE
      </span>
    </div>
  );
}

export function AiCoachBadge({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-2.5 text-left shadow-lg shadow-[#FF416C]/20 transition hover:scale-[1.01] active:scale-[0.99]"
      style={{
        background: 'linear-gradient(135deg, #FF3D68 0%, #FF6B52 55%, #FF8C42 100%)',
      }}
    >
      <div>
        <p className="text-sm font-semibold leading-tight text-white">AI Coach</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-white/90">
          <svg width="13" height="11" viewBox="0 0 14 12" fill="none" aria-hidden="true">
            <path
              d="M1 6.5H3.5L5 2.5L7.5 10L9.5 4.5L11 6.5H13"
              stroke="white"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Active
        </p>
      </div>
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/95 shadow-inner">
        <svg width="28" height="24" viewBox="0 0 28 24" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="20" height="15" rx="6" fill="#171720" />
          <circle cx="2" cy="11.5" r="2" fill="#FF6B52" />
          <circle cx="26" cy="11.5" r="2" fill="#FF6B52" />
          <circle cx="10.5" cy="11" r="2" fill="#FF5872" />
          <path
            d="M15.5 11.5C15.5 10 18.5 10 18.5 11.5"
            stroke="#FF9650"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect x="11.5" y="1" width="5" height="2" rx="1" fill="#FF6B52" />
        </svg>
      </div>
    </button>
  );
}

export function ActivityRingsCard({
  score,
  maxScore = 1000,
  rating = 'Excellent ⚡',
  period,
  onPeriodChange,
}: {
  score: number;
  maxScore?: number;
  rating?: string;
  period: 'today' | 'week';
  onPeriodChange: (next: 'today' | 'week') => void;
}) {
  const outerPct = Math.min(1, Math.max(0.05, score / maxScore));
  const innerPct = period === 'today' ? 0.74 : 0.86;
  const outerR = 78;
  const innerR = 59;
  const outerCirc = 2 * Math.PI * outerR;
  const innerCirc = 2 * Math.PI * innerR;

  return (
    <div className="pulse-card flex flex-col justify-between rounded-3xl p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-white">Daily Activity</h3>
        <button
          type="button"
          onClick={() => onPeriodChange(period === 'today' ? 'week' : 'today')}
          className="rounded-full border border-white/10 bg-[#23242E] px-3.5 py-1 text-xs font-medium text-slate-300 transition hover:border-[#FF5E62]/50 hover:text-white"
        >
          {period === 'today' ? 'Today ▾' : 'This Week ▾'}
        </button>
      </div>

      <div className="relative mx-auto my-5 flex h-52 w-52 items-center justify-center">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 200 200">
          <defs>
            <linearGradient id="ringOuterGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF3D68" />
              <stop offset="55%" stopColor="#FF6B52" />
              <stop offset="100%" stopColor="#FF9642" />
            </linearGradient>
            <linearGradient id="ringInnerGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF8C42" />
              <stop offset="100%" stopColor="#FF416C" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r={outerR} fill="none" stroke="#252631" strokeWidth="14" />
          <circle
            cx="100"
            cy="100"
            r={outerR}
            fill="none"
            stroke="url(#ringOuterGrad)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={outerCirc}
            strokeDashoffset={outerCirc * (1 - outerPct)}
            className="transition-all duration-700"
          />
          <circle cx="100" cy="100" r={innerR} fill="none" stroke="#252631" strokeWidth="12" />
          <circle
            cx="100"
            cy="100"
            r={innerR}
            fill="none"
            stroke="url(#ringInnerGrad)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={innerCirc}
            strokeDashoffset={innerCirc * (1 - innerPct)}
            className="transition-all duration-700"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-slate-400">Total Score</span>
          <span className="mt-0.5 text-4xl font-bold tracking-tight text-white tabular-nums">
            {score}
          </span>
          <span className="text-[11px] text-slate-400">of {maxScore.toLocaleString()}</span>
          <span className="mt-2 rounded-full border border-[#FF5E62]/30 bg-[#FF416C]/15 px-3 py-0.5 text-[11px] font-semibold text-[#FF7D6B]">
            {rating}
          </span>
        </div>
      </div>
    </div>
  );
}

const HEART_RATE_POINTS = [
  { time: '00:00', bpm: 78, x: 10 },
  { time: '04:00', bpm: 72, x: 70 },
  { time: '08:00', bpm: 94, x: 135 },
  { time: '12:00', bpm: 88, x: 200 },
  { time: '15:00', bpm: 122, x: 265 },
  { time: '18:00', bpm: 112, x: 325 },
  { time: '20:00', bpm: 128, x: 390 },
  { time: '22:00', bpm: 104, x: 455 },
  { time: '24:00', bpm: 118, x: 510 },
];

export function HeartRateCard() {
  const [selectedIdx, setSelectedIdx] = useState(6);
  const current = HEART_RATE_POINTS[selectedIdx];

  const toY = (bpm: number) => 122 - ((bpm - 50) / 140) * 105;
  const coords = HEART_RATE_POINTS.map((p) => ({ ...p, y: toY(p.bpm) }));

  const pathD = coords.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  const areaD = `${pathD} L ${coords[coords.length - 1].x} 130 L ${coords[0].x} 130 Z`;

  return (
    <div className="pulse-card rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF416C]/15 text-[#FF4B6E]">
            ♥
          </span>
          <h3 className="text-base font-semibold text-white">Heart Rate</h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF416C]/30 bg-[#FF416C]/15 px-3 py-1 text-xs font-medium text-[#FF6B85]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF416C]" />
          Live
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold tracking-tight text-white tabular-nums">
              {current.bpm}
            </span>
            <span className="text-sm font-semibold text-[#FF5E62]">BPM</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {current.bpm >= 120 ? 'Zone 3 · Cardio' : 'Zone 2 · Fat Burn'} · {current.time}
          </p>
        </div>

        <div className="lg:col-span-8">
          <div className="relative">
            <svg viewBox="0 0 540 148" className="h-36 w-full overflow-visible">
              <defs>
                <linearGradient id="hrLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#FF3D68" />
                  <stop offset="100%" stopColor="#FF7B54" />
                </linearGradient>
                <linearGradient id="hrAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF416C" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#FF416C" stopOpacity="0" />
                </linearGradient>
              </defs>

              {[180, 120, 60].map((val) => {
                const y = toY(val);
                return (
                  <g key={val}>
                    <line
                      x1="10"
                      y1={y}
                      x2="510"
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="3 4"
                    />
                    <text x="520" y={y + 4} fill="#6E7285" fontSize="10">
                      {val}
                    </text>
                  </g>
                );
              })}

              <path d={areaD} fill="url(#hrAreaGrad)" />
              <path d={pathD} fill="none" stroke="url(#hrLineGrad)" strokeWidth="2.8" strokeLinecap="round" />

              {coords.map((pt, idx) => (
                <g
                  key={pt.time}
                  className="cursor-pointer"
                  onClick={() => setSelectedIdx(idx)}
                  onMouseEnter={() => setSelectedIdx(idx)}
                >
                  <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                  {idx === selectedIdx && (
                    <>
                      <circle cx={pt.x} cy={pt.y} r="8" fill="#FF416C" fillOpacity="0.25" />
                      <circle cx={pt.x} cy={pt.y} r="4.5" fill="#16171E" stroke="#FF416C" strokeWidth="2.5" />
                      <g transform={`translate(${pt.x - 19}, ${Math.max(0, pt.y - 34)})`}>
                        <rect width="38" height="22" rx="6" fill="#FF416C" />
                        <text
                          x="19"
                          y="14.5"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="11"
                          fontWeight="700"
                        >
                          {pt.bpm}
                        </text>
                      </g>
                    </>
                  )}
                </g>
              ))}

              {['00:00', '06:00', '12:00', '18:00', '24:00'].map((lbl, i) => (
                <text
                  key={lbl}
                  x={10 + i * 125}
                  y="144"
                  textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}
                  fill="#6E7285"
                  fontSize="10"
                >
                  {lbl}
                </text>
              ))}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
