import React, { useMemo } from 'react';
import { PieChart, TrendingUp } from 'lucide-react';
import type { Club } from '../../types/game';
import { computeWeeklyCommercialRevenue } from '../../engine/financeEngine';
import { formatMoney } from '../../engine/utils';
import { type LanguageCode, tL } from '../../i18n';

interface FinanceChartsProps {
  club: Club;
  lang: LanguageCode;
}

export const FinanceCharts: React.FC<FinanceChartsProps> = ({ club, lang }) => {
  // 1. Revenue composition (stacked bar) from ledger inflows, falling back to weekly projection
  const revenue = useMemo(() => {
    let tickets = 0;
    let broadcast = 0;
    let commercial = 0;
    let sales = 0;

    for (const entry of club.financeHistory) {
      if (entry.amount <= 0) continue;
      if (entry.breakdown && entry.breakdown.length > 0) {
        for (const line of entry.breakdown) {
          if (line.amount <= 0) continue;
          const lbl = line.label.toLowerCase();
          if (/门|票|ticket|matchday|gate|box|hospitality/.test(lbl)) tickets += line.amount;
          else if (/转播|奖金|prize|broadcast|tv|league|cup|uefa/.test(lbl)) broadcast += line.amount;
          else if (/转会|卖|sale|transfer|clause|sell-on/.test(lbl)) sales += line.amount;
          else commercial += line.amount;
        }
      } else {
        if (entry.category === 'matchday') tickets += entry.amount;
        else if (entry.category === 'prize') broadcast += entry.amount;
        else if (entry.category === 'transfer') sales += entry.amount;
        else commercial += entry.amount;
      }
    }

    const totalLedger = tickets + broadcast + commercial + sales;
    const isProjected = totalLedger <= 0;
    if (isProjected) {
      const comRev = computeWeeklyCommercialRevenue(club);
      const sponsorSum = (club.sponsorships ?? []).reduce((s, d) => s + d.weeklyIncome, 0);
      tickets = Math.max(0, Math.round(comRev.ticketIncome));
      commercial = Math.max(0, Math.round(comRev.merchIncome + sponsorSum));
      broadcast = Math.max(0, Math.round(club.reputation * 6_500));
      sales = 0;
    }

    const total = Math.max(1, tickets + broadcast + commercial + sales);
    return {
      isProjected,
      total: tickets + broadcast + commercial + sales,
      segments: [
        { key: 'tickets', label: tL(lang, '门票', 'Matchday'), amount: tickets, pct: (tickets / total) * 100, bar: 'bg-emerald-500', dot: 'bg-emerald-500', text: 'text-emerald-400' },
        { key: 'broadcast', label: tL(lang, '转播/奖金', 'Broadcast'), amount: broadcast, pct: (broadcast / total) * 100, bar: 'bg-sky-500', dot: 'bg-sky-500', text: 'text-sky-400' },
        { key: 'commercial', label: tL(lang, '商业赞助', 'Commercial'), amount: commercial, pct: (commercial / total) * 100, bar: 'bg-amber-400', dot: 'bg-amber-400', text: 'text-amber-300' },
        { key: 'sales', label: tL(lang, '卖人收入', 'Player Sales'), amount: sales, pct: (sales / total) * 100, bar: 'bg-purple-500', dot: 'bg-purple-500', text: 'text-purple-300' }
      ]
    };
  }, [club, lang]);

  // 2. Recent 8-point cash balance trend reconstructed from club.balance + financeHistory
  const trend = useMemo(() => {
    const entries = [...club.financeHistory].slice(0, 24);
    const points: { label: string; balance: number }[] = [];
    if (entries.length === 0) {
      return {
        points: [
          { label: tL(lang, '当前', 'Now'), balance: club.balance }
        ],
        min: club.balance,
        max: club.balance,
        delta: 0
      };
    }

    // Group by ISO week (or date) newest -> oldest
    const buckets: { label: string; net: number }[] = [];
    for (const e of entries) {
      const key = e.date.slice(5, 10);
      const last = buckets[buckets.length - 1];
      if (last && last.label === key) {
        last.net += e.amount;
      } else if (buckets.length < 8) {
        buckets.push({ label: key, net: e.amount });
      }
    }

    let running = club.balance;
    for (const b of buckets) {
      points.push({ label: b.label, balance: running });
      running -= b.net;
    }
    points.reverse();
    const vals = points.map((p) => p.balance);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const delta = points[points.length - 1].balance - points[0].balance;
    return { points, min, max, delta };
  }, [club.balance, club.financeHistory, lang]);

  const span = Math.max(1, trend.max - trend.min);
  const svgW = 320;
  const svgH = 92;
  const padX = 16;
  const padTop = 14;
  const padBot = 20;
  const usableH = svgH - padTop - padBot;

  const coords = trend.points.map((pt, idx) => {
    const x = trend.points.length <= 1 ? svgW / 2 : padX + (idx / (trend.points.length - 1)) * (svgW - padX * 2);
    const y = trend.max === trend.min ? padTop + usableH / 2 : padTop + (1 - (pt.balance - trend.min) / span) * usableH;
    return { x, y, ...pt };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(svgH - padBot).toFixed(1)} L${coords[0].x.toFixed(1)},${(svgH - padBot).toFixed(1)} Z`
      : '';
  const lineColor = trend.delta >= 0 ? '#10b981' : '#f43f5e';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {/* Stacked Revenue Composition Card */}
      <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-white flex items-center gap-1.5">
            <PieChart className="w-4 h-4 text-emerald-400" />
            {tL(lang, '收入构成占比', 'Revenue Breakdown')}
          </span>
          <span className="text-[10px] text-slate-400 tabular-nums">
            {revenue.isProjected
              ? tL(lang, `周均预估 ${formatMoney(revenue.total)}`, `Est. ${formatMoney(revenue.total)}/wk`)
              : tL(lang, `累计 ${formatMoney(revenue.total)}`, `Total ${formatMoney(revenue.total)}`)}
          </span>
        </div>

        <div className="h-3.5 rounded-full bg-slate-800 overflow-hidden flex">
          {revenue.segments.map((seg) =>
            seg.pct > 0 ? (
              <div
                key={seg.key}
                className={`h-full ${seg.bar} transition-all`}
                style={{ width: `${seg.pct}%` }}
                title={`${seg.label}: ${Math.round(seg.pct)}%`}
              />
            ) : null
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          {revenue.segments.map((seg) => (
            <div
              key={seg.key}
              className="flex items-center justify-between gap-1.5 bg-slate-950/60 border border-slate-800 rounded-lg px-2 py-1.5"
            >
              <span className="flex items-center gap-1.5 min-w-0 text-slate-300">
                <span className={`w-2 h-2 rounded-full shrink-0 ${seg.dot}`} />
                <span className="truncate">{seg.label}</span>
              </span>
              <span className="tabular-nums shrink-0 font-bold text-white">
                {Math.round(seg.pct)}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 8-Point Cash Balance Trend Chart */}
      <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-white flex items-center gap-1.5">
            <TrendingUp className={`w-4 h-4 ${trend.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} />
            {tL(lang, '近期现金余额走势', 'Recent Cash Balance Trend')}
          </span>
          <span className={`text-[11px] font-bold tabular-nums ${trend.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {trend.delta >= 0 ? '+' : ''}
            {formatMoney(trend.delta)}
          </span>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-1.5">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-24">
            <defs>
              <linearGradient id="fmCashGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={lineColor} stopOpacity="0.28" />
                <stop offset="100%" stopColor={lineColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((t) => {
              const gy = padTop + t * usableH;
              return (
                <line
                  key={t}
                  x1={padX}
                  y1={gy}
                  x2={svgW - padX}
                  y2={gy}
                  stroke="rgba(148,163,184,0.16)"
                  strokeWidth="0.7"
                />
              );
            })}
            {areaPath && <path d={areaPath} fill="url(#fmCashGrad)" />}
            {coords.length > 1 && (
              <path d={linePath} fill="none" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            )}
            {coords.map((pt, i) => (
              <g key={i}>
                <circle cx={pt.x} cy={pt.y} r="3" fill={lineColor} stroke="#fff" strokeWidth="0.8" />
                {(i === 0 || i === coords.length - 1 || coords.length <= 4) && (
                  <text
                    x={pt.x}
                    y={svgH - 6}
                    textAnchor={i === 0 && coords.length > 1 ? 'start' : i === coords.length - 1 && coords.length > 1 ? 'end' : 'middle'}
                    fontSize="7"
                    fill="currentColor"
                    className="text-slate-400"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
};
