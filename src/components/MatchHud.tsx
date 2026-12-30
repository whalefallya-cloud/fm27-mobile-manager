import React, { useEffect, useState } from 'react';
import type { Club, LiveMatchState, ShotLogEntry } from '../types/game';
import { displayClubName, displayText, tL, useLang } from '../i18n';
import { ensureContrastOnBackground, relativeLuminance } from '../engine/utils';

/** True when the app theme (html[data-theme]) is the light theme. */
export function useIsLightTheme(): boolean {
  const [light, setLight] = useState(
    () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light'
  );
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setLight(root.dataset.theme === 'light');
    update();
    const obs = new MutationObserver(update);
    obs.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return light;
}

/**
 * Chart axis length in minutes: a regulation match is always 90' (0/45/90),
 * even in 90+ stoppage time; only extra time extends the axis to 120'.
 * Minute > 105 cannot be regulation stoppage, so it also implies ET
 * (e.g. full-time after ET, when phase has moved on).
 */
export function chartMaxMinute(match: Pick<LiveMatchState, 'minute' | 'phase'>): 90 | 120 {
  return match.phase === 'extra_time' || match.phase === 'penalties' || match.minute > 105
    ? 120
    : 90;
}

/**
 * Broadcast-style match information layer shared by 3D and 2D views:
 * 5-minute momentum bars, cumulative xG step chart, key-stat comparison
 * bars, event timeline icons. Collapsible to respect phone screen space.
 *
 * Data source: the engine exposes no per-window history, so the HUD layer
 * samples the live match state once per minute (plus on xG/shot/score
 * changes within a minute) and derives both charts from those cumulative
 * samples. Goal markers come from match.events, so they stay correct even
 * after a skip; xG/shot deltas across a skipped span land in the window
 * where play resumes, since their true timing is unknown.
 */

export interface MatchChartSample {
  minute: number;
  momentum: number;
  homeXG: number;
  awayXG: number;
  homeShots: number;
  awayShots: number;
  homeScore: number;
  awayScore: number;
}

export function useMatchChartHistory(match: LiveMatchState): MatchChartSample[] {
  const [samples, setSamples] = useState<MatchChartSample[]>([]);
  const { minute, homeXG, awayXG, homeShots, awayShots, homeScore, awayScore } = match;
  const momentum = match.momentum ?? 0;
  useEffect(() => {
    const sample: MatchChartSample = {
      minute, momentum, homeXG, awayXG, homeShots, awayShots, homeScore, awayScore
    };
    setSamples((prev) => {
      const last = prev[prev.length - 1];
      if (last && minute < last.minute) return [sample]; // new match / reset
      if (last && last.minute === minute) {
        const unchanged =
          last.homeXG === homeXG && last.awayXG === awayXG &&
          last.homeShots === homeShots && last.awayShots === awayShots &&
          last.homeScore === homeScore && last.awayScore === awayScore;
        // Same minute: keep the latest cumulative totals for sharper xG steps.
        return unchanged ? prev : [...prev.slice(0, -1), sample];
      }
      return [...prev.slice(-160), sample];
    });
    // momentum is captured at sample points only: it changes every tick and
    // must not trigger sampling by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minute, homeXG, awayXG, homeShots, awayShots, homeScore, awayScore]);
  return samples;
}

export interface MomentumWindow {
  start: number;
  /** Signed threat balance: >0 home on top, <0 away on top. */
  value: number;
}

/** Cumulative totals at a minute boundary (first sample = baseline). */
function cumulativeAt(samples: MatchChartSample[], minute: number): MatchChartSample | null {
  if (samples.length === 0) return null;
  let found = samples[0];
  for (const s of samples) {
    if (s.minute <= minute) found = s;
    else break;
  }
  return found;
}

/**
 * 5-minute momentum windows (FM-style bars). Each window's value is the
 * threat balance from xG/shot deltas in that window, nudged by the mean
 * sampled engine momentum (which alone is tiny: +18 per goal, decaying).
 */
export function momentumWindows(samples: MatchChartSample[], maxMinute: number): MomentumWindow[] {
  const windows: MomentumWindow[] = [];
  for (let start = 0; start < maxMinute; start += 5) {
    const from = cumulativeAt(samples, start);
    const to = cumulativeAt(samples, start + 5);
    if (!from || !to) {
      windows.push({ start, value: 0 });
      continue;
    }
    const homeThreat = Math.max(0, to.homeXG - from.homeXG) * 2.2 + Math.max(0, to.homeShots - from.homeShots) * 0.3;
    const awayThreat = Math.max(0, to.awayXG - from.awayXG) * 2.2 + Math.max(0, to.awayShots - from.awayShots) * 0.3;
    const inWindow = samples.filter((s) => s.minute >= start && s.minute < start + 5);
    const meanMomentum = inWindow.length
      ? inWindow.reduce((sum, s) => sum + s.momentum, 0) / inWindow.length
      : 0;
    windows.push({ start, value: homeThreat - awayThreat + meanMomentum / 40 });
  }
  return windows;
}

/** Step-chart points for one side's cumulative xG. */
export function xgStepPoints(
  samples: MatchChartSample[],
  side: 'home' | 'away',
  uptoMinute: number
): { minute: number; value: number }[] {
  if (samples.length === 0) return [{ minute: 0, value: 0 }, { minute: uptoMinute, value: 0 }];
  const key = side === 'home' ? 'homeXG' : 'awayXG';
  const pts: { minute: number; value: number }[] = [{ minute: samples[0].minute, value: samples[0][key] }];
  for (const s of samples.slice(1)) {
    const prev = pts[pts.length - 1].value;
    if (s[key] !== prev) {
      pts.push({ minute: s.minute, value: prev });
      pts.push({ minute: s.minute, value: s[key] });
    }
  }
  pts.push({ minute: Math.max(uptoMinute, pts[pts.length - 1].minute), value: pts[pts.length - 1].value });
  return pts;
}

/**
 * Real xG race-chart points from the per-shot log: flat between shots,
 * vertical jump of exactly the shot's xG at the shot minute.
 */
export function xgRacePoints(
  shots: ShotLogEntry[],
  side: 'home' | 'away',
  uptoMinute: number
): { minute: number; value: number }[] {
  const pts = [{ minute: 0, value: 0 }];
  let cum = 0;
  for (const shot of shots.filter((sh) => sh.side === side).sort((a, b) => a.minute - b.minute)) {
    pts.push({ minute: shot.minute, value: cum });
    cum += shot.xg;
    pts.push({ minute: shot.minute, value: cum });
  }
  pts.push({ minute: Math.max(uptoMinute, pts[pts.length - 1].minute), value: cum });
  return pts;
}

function hexRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Two strictly distinguishable team colours; away falls back to its
 *  secondary colour when primaries clash (e.g. both red / fictional mode). */
export function resolveChartColors(
  home: Club,
  away: Club,
  background?: string
): { homeColor: string; awayColor: string } {
  const homeColor = home.primaryColor || '#10b981';
  let awayColor = away.primaryColor || '#0ea5e9';
  const a = hexRgb(homeColor);
  const b = hexRgb(awayColor);
  if (a && b) {
    const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (dist < 90) {
      const sec = away.secondaryColor;
      const c = sec ? hexRgb(sec) : null;
      const secDist = c ? Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) : 0;
      const luminance = c ? 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] : 0;
      // Clash fallback must contrast with the panel it is drawn on:
      // near-white on dark panels, dark slate on light ones.
      const fallback =
        background && (relativeLuminance(background) ?? 0) > 0.35 ? '#334155' : '#f8fafc';
      awayColor = c && secDist >= 90 && luminance < 225 ? sec : fallback;
      if (awayColor === '#f8fafc' && a[0] > 200 && a[1] > 200 && a[2] > 200) awayColor = '#0f172a';
    }
  }
  return { homeColor, awayColor };
}

/**
 * Momentum bars + xG step chart in one collapsible, tabbed panel.
 * Rendered above the 2D/3D view switch content, so both views share it.
 */
export const MatchCharts: React.FC<{
  match: LiveMatchState;
  samples: MatchChartSample[];
  homeClub: Club;
  awayClub: Club;
  /** Pre-computed momentum windows; when supplied, every window in the
   *  array is rendered at its own minute slot. Derived from samples
   *  when omitted. */
  windows?: MomentumWindow[];
}> = ({ match, samples, homeClub, awayClub, windows: windowsProp }) => {
  const lang = useLang();
  const light = useIsLightTheme();
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<'momentum' | 'xg'>('momentum');
  const w = 320;
  const h = 64;
  // Regulation: 90' axis (stoppage time pins the now-line to the edge).
  // Extra time only: axis extends to 120'.
  const maxMin =
    chartMaxMinute(match) === 120 || (windowsProp ?? []).some((win) => win.start >= 105)
      ? 120
      : 90;
  const x = (minute: number) => (Math.min(Math.max(minute, 0), maxMin) / maxMin) * w;
  // Panel is bg-slate-900/80: near-black in dark themes, white in light
  // (index.css remaps it). Team colours are adjusted against that panel:
  // >=3:1 for bars/lines (WCAG non-text), >=4.5:1 for name/value text,
  // hue preserved — a pale sky-blue away side stays blue, just readable.
  const panelBg = light ? '#ffffff' : '#0f172a';
  const raw = resolveChartColors(homeClub, awayClub, panelBg);
  const homeColor = ensureContrastOnBackground(raw.homeColor, panelBg, 3);
  const awayColor = ensureContrastOnBackground(raw.awayColor, panelBg, 3);
  const homeTextColor = ensureContrastOnBackground(raw.homeColor, panelBg, 4.5);
  const awayTextColor = ensureContrastOnBackground(raw.awayColor, panelBg, 4.5);
  const gridStroke = light ? '#e2e8f0' : '#1e293b';
  const midStroke = light ? '#cbd5e1' : '#334155';
  const axisText = light ? '#52657d' : '#94a3b8';
  const nowStroke = light ? '#64748b' : '#94a3b8';

  // Render ALL windows, each positioned by its start minute (slot width
  // is fixed at 5 minutes of axis), so a sparse/elapsed-only array still
  // lands every bar in the right place instead of stretching the last one.
  const windows = (windowsProp ?? momentumWindows(samples, maxMin))
    .filter((win) => win.start < maxMin)
    .slice()
    .sort((a, b) => a.start - b.start);
  const barW = x(5) - x(0);
  const mid = h / 2;

  const shots = match.shotLog ?? [];
  const maxXG = Math.max(1, match.homeXG, match.awayXG);
  const yMax = Math.max(1, Math.ceil(maxXG));
  const y = (v: number) => h - 6 - (v / yMax) * (h - 16);
  const stepLine = (side: 'home' | 'away') =>
    xgRacePoints(shots, side, match.minute)
      .map((p) => `${x(p.minute).toFixed(1)},${y(p.value).toFixed(1)}`)
      .join(' ');
  const cumAtGoal = (shot: ShotLogEntry) =>
    shots.filter((sh) => sh.side === shot.side && sh.minute <= shot.minute)
      .reduce((sum, sh) => sum + sh.xg, 0);
  const goalShots = shots.filter((sh) => sh.goal);

  const tabBtn = (key: 'momentum' | 'xg', label: string) => (
    <button
      onClick={() => { setTab(key); setOpen(true); }}
      aria-pressed={tab === key && open}
      className={`fm-hud-chart-tab px-2 py-0.5 rounded text-[9.5px] font-bold ${
        tab === key && open ? 'bg-slate-700 text-white' : 'text-slate-400'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="fm-hud-charts bg-slate-900/80 border border-slate-800 rounded-xl px-2.5 py-1.5">
      <div className="flex items-center justify-between gap-2 text-[9.5px] text-slate-400">
        <span className="font-bold truncate" style={{ color: homeTextColor }}>
          {displayClubName(homeClub, true, lang)}
          {tab === 'xg' && <span className="text-slate-300"> {match.homeXG.toFixed(2)}</span>}
        </span>
        <span className="flex items-center gap-0.5 shrink-0">
          {tabBtn('momentum', tL(lang, '势头', 'Momentum'))}
          {tabBtn('xg', tL(lang, '预期进球', 'xG'))}
          <button
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={tL(lang, '折叠/展开图表', 'Collapse/expand chart')}
            className="fm-hud-chart-collapse px-1.5 py-0.5 rounded text-slate-400 font-bold"
          >
            {open ? '▾' : '▸'}
          </button>
        </span>
        <span className="font-bold truncate text-right" style={{ color: awayTextColor }}>
          {tab === 'xg' && <span className="text-slate-300">{match.awayXG.toFixed(2)} </span>}
          {displayClubName(awayClub, true, lang)}
        </span>
      </div>
      {open && tab === 'momentum' && (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-16"
          preserveAspectRatio="none"
          role="img"
          aria-label={tL(lang, '每5分钟势头柱状图', 'Momentum by 5-minute window')}
        >
          <title>{tL(lang, '柱高 = 该5分钟 xG/射门威胁差（+势头采样）', 'Bar = xG/shot threat balance per 5 minutes (+ sampled momentum)')}</title>
          <line x1="0" y1={mid} x2={w} y2={mid} stroke={midStroke} strokeWidth="1" />
          <line x1={x(45)} y1="0" x2={x(45)} y2={h} stroke={gridStroke} strokeWidth="1" />
          {windows.map((win) => {
            // Soft (tanh) normalization: a one-shot window is clearly visible,
            // a dominant window approaches but never clips at full height.
            const frac = Math.tanh(Math.abs(win.value) / 1.1);
            const barH = Math.abs(win.value) < 0.04 ? 0 : Math.max(2.5, frac * (mid - 3));
            const isHome = win.value >= 0;
            return (
              <rect
                key={win.start}
                x={x(win.start) + 1}
                y={isHome ? mid - barH : mid}
                width={Math.max(1, barW - 2)}
                height={barH}
                rx="1"
                fill={isHome ? homeColor : awayColor}
                opacity={windowsProp || win.start <= match.minute ? 1 : 0}
              >
                <title>{`${win.start}-${win.start + 5}'`}</title>
              </rect>
            );
          })}
          <line x1={x(match.minute)} y1="0" x2={x(match.minute)} y2={h} stroke={nowStroke} strokeWidth="1" strokeDasharray="2 2" />
        </svg>
      )}
      {open && tab === 'xg' && (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-16"
          preserveAspectRatio="none"
          role="img"
          aria-label={tL(lang, '累计预期进球阶梯图', 'Cumulative expected goals (xG)')}
        >
          <title>{tL(lang, '累计 xG（每脚射门阶梯跳升），圆点为进球', 'Cumulative xG race chart; each shot steps up by its xG, dots mark goals')}</title>
          {Array.from({ length: yMax + 1 }, (_, v) => v).map((v) => (
            <g key={v}>
              <line x1="14" y1={y(v)} x2={w - 26} y2={y(v)} stroke={gridStroke} strokeWidth="1" strokeDasharray={v === 0 ? undefined : '3 3'} />
              <text x="11" y={y(v) + 2.5} textAnchor="end" fontSize="7.5" fill={axisText}>{v}</text>
            </g>
          ))}
          <line x1={14 + (x(45) / w) * (w - 40)} y1="0" x2={14 + (x(45) / w) * (w - 40)} y2={h} stroke={gridStroke} strokeWidth="1" />
          <g transform={`translate(14,0) scale(${(w - 40) / w},1)`}>
            <polyline points={stepLine('home')} fill="none" stroke={homeColor} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <polyline points={stepLine('away')} fill="none" stroke={awayColor} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {goalShots.map((g, i) => (
              <circle
                key={`${g.minute}-${g.playerId}-${i}`}
                cx={x(g.minute)}
                cy={y(cumAtGoal(g))}
                r="3.4"
                fill={g.side === 'home' ? homeColor : awayColor}
                stroke={panelBg}
                strokeWidth="1.2"
              >
                <title>{`${Math.floor(g.minute)}' ⚽ xG ${g.xg.toFixed(2)}`}</title>
              </circle>
            ))}
            <line x1={x(match.minute)} y1="0" x2={x(match.minute)} y2={h} stroke={nowStroke} strokeWidth="1" strokeDasharray="2 2" />
          </g>
          {(() => {
            const hy = y(match.homeXG) + 2.5;
            let ay = y(match.awayXG) + 2.5;
            if (Math.abs(hy - ay) < 9) ay = hy + (match.awayXG >= match.homeXG ? -9 : 9);
            return (
              <>
                <text x={w - 23} y={hy} fontSize="8" fontWeight="700" fill={homeTextColor}>{match.homeXG.toFixed(2)}</text>
                <text x={w - 23} y={ay} fontSize="8" fontWeight="700" fill={awayTextColor}>{match.awayXG.toFixed(2)}</text>
              </>
            );
          })()}
        </svg>
      )}
      {open && (
        <div className="relative h-3 text-[8.5px] text-slate-400" aria-hidden="true">
          {(maxMin > 90 ? [0, 45, 90, 120] : [0, 45, 90]).map((tick) => (
            <span
              key={tick}
              className="absolute top-0"
              style={{
                left: `${(tick / maxMin) * 100}%`,
                transform:
                  tick === 0 ? 'none' : tick === maxMin ? 'translateX(-100%)' : 'translateX(-50%)'
              }}
            >
              {tick}&apos;
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

interface StatRow {
  label: string;
  home: number;
  away: number;
  format?: (v: number) => string;
}

export const MatchStatBars: React.FC<{
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
}> = ({ match, homeClub, awayClub }) => {
  const lang = useLang();
  const light = useIsLightTheme();
  // Track is bg-slate-800 (remapped to #f1f5f9 in light mode): pale team
  // colours would vanish on it, so deepen/lighten to >=3:1, hue kept.
  const trackBg = light ? '#f1f5f9' : '#1e293b';
  const homeBar = ensureContrastOnBackground(homeClub.primaryColor || '#10b981', trackBg, 3);
  const awayBar = ensureContrastOnBackground(awayClub.primaryColor || '#0ea5e9', trackBg, 3);
  const possTotal = Math.max(1, match.homePossessionTicks + match.awayPossessionTicks);
  const rows: StatRow[] = [
    {
      label: tL(lang, '控球率', 'Possession'),
      home: Math.round((match.homePossessionTicks / possTotal) * 100),
      away: Math.round((match.awayPossessionTicks / possTotal) * 100),
      format: (v) => `${v}%`
    },
    { label: tL(lang, '射门', 'Shots'), home: match.homeShots, away: match.awayShots },
    { label: tL(lang, '射正', 'On Target'), home: match.homeShotsOnTarget, away: match.awayShotsOnTarget },
    {
      label: 'xG',
      home: Math.round(match.homeXG * 100),
      away: Math.round(match.awayXG * 100),
      format: (v) => (v / 100).toFixed(2)
    },
    { label: tL(lang, '角球', 'Corners'), home: match.homeCorners, away: match.awayCorners },
    { label: tL(lang, '犯规', 'Fouls'), home: match.homeFouls, away: match.awayFouls }
  ];
  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-3 py-2 space-y-1.5">
      {rows.map((row) => {
        const total = Math.max(1, row.home + row.away);
        const homePct = (row.home / total) * 100;
        const fmt = row.format ?? ((v: number) => String(v));
        return (
          <div key={row.label} className="flex items-center gap-2 text-[11px]">
            <span className="w-9 text-right font-black text-white">{fmt(row.home)}</span>
            <div className="flex-1 flex items-center gap-1">
              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden flex justify-end">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${homePct}%`, backgroundColor: homeBar }}
                />
              </div>
              <span className="w-14 text-center text-slate-400 text-[10px] shrink-0">{row.label}</span>
              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${100 - homePct}%`, backgroundColor: awayBar }}
                />
              </div>
            </div>
            <span className="w-9 font-black text-white">{fmt(row.away)}</span>
          </div>
        );
      })}
    </div>
  );
};

const EVENT_ICON: Record<string, { icon: string; cls: string }> = {
  goal: { icon: '⚽', cls: 'bg-emerald-500/25 border-emerald-400/60' },
  penalty_scored: { icon: '⚽', cls: 'bg-emerald-500/25 border-emerald-400/60' },
  penalty_missed: { icon: '✖', cls: 'bg-rose-500/20 border-rose-400/50' },
  yellow: { icon: '🟨', cls: 'bg-amber-500/20 border-amber-400/50' },
  red: { icon: '🟥', cls: 'bg-rose-500/25 border-rose-400/60' },
  sub: { icon: '⇄', cls: 'bg-sky-500/20 border-sky-400/50' },
  woodwork: { icon: '🥅', cls: 'bg-orange-500/20 border-orange-400/50' },
  shot_saved: { icon: '🧤', cls: 'bg-indigo-500/20 border-indigo-400/50' },
  offside: { icon: '🚩', cls: 'bg-slate-500/20 border-slate-400/50' },
  corner: { icon: '⛳', cls: 'bg-teal-500/15 border-teal-400/40' }
};

export const EventTimeline: React.FC<{ match: LiveMatchState }> = ({ match }) => {
  const lang = useLang();
  const events = match.events.filter((e) => EVENT_ICON[e.type]);
  if (events.length === 0) return null;
  const maxMin = chartMaxMinute(match);
  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-2.5 py-1.5">
      <div className="text-[9.5px] text-slate-400 mb-1">{tL(lang, '关键事件', 'Key Events')}</div>
      <div className="relative h-7 mx-1">
        <div className="absolute left-0 right-0 top-1/2 h-px bg-slate-500" />
        <div
          className="absolute top-0 bottom-0 w-px bg-slate-700"
          style={{ left: `${(45 / maxMin) * 100}%` }}
        />
        {events.map((evt) => {
          const meta = EVENT_ICON[evt.type];
          const left = Math.max(0, Math.min(100, (evt.minute / maxMin) * 100));
          const isHome = evt.clubId === match.homeClubId;
          return (
            <span
              key={evt.id}
              title={`${evt.minute}' ${displayText(evt.text)}`}
              className={`absolute -translate-x-1/2 w-6 h-6 rounded-full border flex items-center justify-center text-[11px] ${meta.cls}`}
              style={{ left: `${left}%`, top: isHome ? 0 : undefined, bottom: isHome ? undefined : 0 }}
            >
              {meta.icon}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/** Rating colour scale for live player ratings. */
export function ratingColorClass(rating: number): string {
  // Solid fills with AA-checked ink (white on translucent emerald/lime
  // was ~2.5:1): bright fills take near-black text, rose takes white.
  if (rating >= 8) return 'bg-emerald-400 text-slate-950';
  if (rating >= 7) return 'bg-emerald-500 text-slate-950';
  if (rating >= 6.5) return 'bg-lime-500 text-slate-950';
  if (rating >= 6) return 'bg-amber-400 text-slate-950';
  return 'bg-rose-600 text-white';
}

/** Card counts for the scoreboard. */
export function cardCounts(match: LiveMatchState): {
  homeYellow: number;
  homeRed: number;
  awayYellow: number;
  awayRed: number;
} {
  const count = (players: LiveMatchState['homePlayers']) => ({
    yellow: players.filter((p) => p.yellowCard).length,
    red: players.filter((p) => p.redCard).length
  });
  const h = count(match.homePlayers);
  const a = count(match.awayPlayers);
  return { homeYellow: h.yellow, homeRed: h.red, awayYellow: a.yellow, awayRed: a.red };
}

/**
 * Adaptive scoreboard name size: short names (考文垂, 曼联) stay at 14px,
 * longer ones step down instead of truncating with an ellipsis. Width is
 * estimated in CJK units (latin glyphs count ~0.55), so "考文垂" (3) and
 * "Coventry" (~4.4) land in neighbouring buckets.
 */
export function scoreboardNameClass(name: string): string {
  const units = [...name].reduce(
    (sum, ch) => sum + (/[\u1100-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.55),
    0
  );
  if (units <= 3.2) return 'text-sm';
  if (units <= 4.6) return 'text-[13px]';
  if (units <= 6.2) return 'text-xs';
  return 'text-[11px]';
}

const CardChips: React.FC<{ yellow: number; red: number; align: 'start' | 'end' }> = ({
  yellow,
  red,
  align
}) => {
  const lang = useLang();
  return (
    <div
      className={`flex h-[18px] items-center gap-1 ${align === 'end' ? 'justify-end' : 'justify-start'}`}
    >
      {yellow > 0 && (
        <span
          className="inline-flex items-center gap-0.5 rounded bg-amber-400 px-1 py-0.5 text-[10px] font-black leading-none text-slate-950"
          title={tL(lang, `黄牌 ${yellow}`, `Yellow cards: ${yellow}`)}
          aria-label={tL(lang, `黄牌 ${yellow}`, `Yellow cards: ${yellow}`)}
        >
          <span className="inline-block h-2.5 w-[7px] rounded-[1px] bg-amber-500 ring-1 ring-amber-700/60" aria-hidden="true" />
          {yellow}
        </span>
      )}
      {red > 0 && (
        <span
          className="inline-flex items-center gap-0.5 rounded bg-rose-600 px-1 py-0.5 text-[10px] font-black leading-none text-white"
          title={tL(lang, `红牌 ${red}`, `Red cards: ${red}`)}
          aria-label={tL(lang, `红牌 ${red}`, `Red cards: ${red}`)}
        >
          <span className="inline-block h-2.5 w-[7px] rounded-[1px] bg-rose-400 ring-1 ring-rose-200/70" aria-hidden="true" />
          {red}
        </span>
      )}
    </div>
  );
};

/**
 * Broadcast scoreboard: each side's cards sit directly under its own
 * club name (never between the score and the other club, where their
 * ownership was ambiguous), names use the short name with adaptive
 * font size and wrap rather than truncate, and the three-column grid
 * (1fr / auto / 1fr) cannot overflow a 390px phone. Badge rendering is
 * left to the caller via slots so this stays decoupled from ClubBadge.
 * Colours use the slate scale, which index.css remaps for light mode.
 */
export const MatchScoreboard: React.FC<{
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
  /** Clock/phase label under the score; defaults to `${minute}'`. */
  phaseText?: string;
  homeBadge?: React.ReactNode;
  awayBadge?: React.ReactNode;
}> = ({ match, homeClub, awayClub, phaseText, homeBadge, awayBadge }) => {
  const lang = useLang();
  const cards = cardCounts(match);
  const homeName = displayClubName(homeClub, true, lang);
  const awayName = displayClubName(awayClub, true, lang);
  const anyCards = cards.homeYellow + cards.homeRed + cards.awayYellow + cards.awayRed > 0;
  const pens = match.penaltiesResult
    ? tL(
        lang,
        ` (点球 ${match.penaltiesResult.home}-${match.penaltiesResult.away})`,
        ` (Pens ${match.penaltiesResult.home}-${match.penaltiesResult.away})`
      )
    : '';
  return (
    <div className="fm-hud-scoreboard grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          {homeBadge && <span className="shrink-0">{homeBadge}</span>}
          <span
            className={`min-w-0 break-words font-bold leading-tight text-white ${scoreboardNameClass(homeName)}`}
          >
            {homeName}
          </span>
        </div>
        {anyCards && <CardChips yellow={cards.homeYellow} red={cards.homeRed} align="start" />}
      </div>

      <div className="flex shrink-0 flex-col items-center px-1">
        <div className="rounded-xl border border-slate-700/80 bg-slate-900 px-3.5 py-0.5 text-2xl font-black tracking-wider text-white">
          {match.homeScore} <span className="text-slate-400">:</span> {match.awayScore}
        </div>
        <span className="mt-0.5 max-w-[140px] text-center text-[11px] font-bold leading-tight text-amber-400">
          {phaseText ?? `${match.minute}'`}
          {pens}
        </span>
      </div>

      <div className="min-w-0">
        <div className="flex min-w-0 items-center justify-end gap-1.5">
          <span
            className={`min-w-0 break-words text-right font-bold leading-tight text-white ${scoreboardNameClass(awayName)}`}
          >
            {awayName}
          </span>
          {awayBadge && <span className="shrink-0">{awayBadge}</span>}
        </div>
        {anyCards && <CardChips yellow={cards.awayYellow} red={cards.awayRed} align="end" />}
      </div>
    </div>
  );
};
