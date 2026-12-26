import React from 'react';
import { Activity, Award, Clock, Flame, Shield, Sparkles } from 'lucide-react';
import type { Club, MatchReportData } from '../types/game';
import { displayClubName, displayPlayerName, tL, useLang } from '../i18n';
import { ClubBadge } from './ClubBadge';

interface MatchReportVisualProps {
  homeClub: Club;
  awayClub: Club;
  homeScore: number;
  awayScore: number;
  report: MatchReportData;
}

export const MatchReportVisual: React.FC<MatchReportVisualProps> = ({
  homeClub,
  awayClub,
  homeScore,
  awayScore,
  report
}) => {
  const lang = useLang();
  const awayPoss = 100 - report.homePoss;

  const statRows: {
    label: string;
    home: number | string;
    away: number | string;
    hPct: number;
  }[] = [
    {
      label: tL(lang, '控球率 (%)', 'Possession (%)'),
      home: `${report.homePoss}%`,
      away: `${awayPoss}%`,
      hPct: report.homePoss
    },
    {
      label: tL(lang, '预期进球 (xG)', 'Expected Goals (xG)'),
      home: report.homeXG.toFixed(2),
      away: report.awayXG.toFixed(2),
      hPct:
        report.homeXG + report.awayXG > 0
          ? (report.homeXG / (report.homeXG + report.awayXG)) * 100
          : 50
    },
    {
      label: tL(lang, '射门 / 射正', 'Shots (On Target)'),
      home: `${report.homeShots} (${report.homeShotsOnTarget})`,
      away: `${report.awayShots} (${report.awayShotsOnTarget})`,
      hPct:
        report.homeShots + report.awayShots > 0
          ? (report.homeShots / (report.homeShots + report.awayShots)) * 100
          : 50
    },
    {
      label: tL(lang, '绝佳得分机会', 'Big Chances'),
      home: report.homeBigChances,
      away: report.awayBigChances,
      hPct:
        report.homeBigChances + report.awayBigChances > 0
          ? (report.homeBigChances / (report.homeBigChances + report.awayBigChances)) * 100
          : 50
    },
    {
      label: tL(lang, '角球数', 'Corners'),
      home: report.homeCorners,
      away: report.awayCorners,
      hPct:
        report.homeCorners + report.awayCorners > 0
          ? (report.homeCorners / (report.homeCorners + report.awayCorners)) * 100
          : 50
    },
    {
      label: tL(lang, '犯规 / 黄红牌', 'Fouls (Cards)'),
      home: lang === 'en'
        ? `${report.homeFouls} (${report.homeYellows}Y${report.homeReds > 0 ? ` ${report.homeReds}R` : ''})`
        : `${report.homeFouls} (${report.homeYellows}黄${report.homeReds > 0 ? `${report.homeReds}红` : ''})`,
      away: lang === 'en'
        ? `${report.awayFouls} (${report.awayYellows}Y${report.awayReds > 0 ? ` ${report.awayReds}R` : ''})`
        : `${report.awayFouls} (${report.awayYellows}黄${report.awayReds > 0 ? `${report.awayReds}红` : ''})`,
      hPct:
        report.homeFouls + report.awayFouls > 0
          ? (report.homeFouls / (report.homeFouls + report.awayFouls)) * 100
          : 50
    }
  ];

  return (
    <div className="space-y-3 bg-slate-950/75 border border-slate-800 rounded-2xl p-3.5">
      {/* Header Scoreboard */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <ClubBadge club={homeClub} size="sm" />
          <span className="text-xs sm:text-sm font-black text-white truncate">
            {displayClubName(homeClub, false, lang)}
          </span>
        </div>
        <div className="px-3 py-1 rounded-xl bg-slate-900 border border-emerald-500/40 text-lg font-black text-white shrink-0">
          {homeScore} : {awayScore}
        </div>
        <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
          <span className="text-xs sm:text-sm font-black text-white truncate text-right">
            {displayClubName(awayClub, false, lang)}
          </span>
          <ClubBadge club={awayClub} size="sm" />
        </div>
      </div>

      {/* Match Tone & MVP Banner */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-[11px]">
        {report.matchToneLabel && (
          <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 font-semibold flex items-center gap-1">
            <Flame className="w-3 h-3" /> {tL(lang, '比赛基调：', 'Match Story: ')}{report.matchToneLabel}
          </span>
        )}
        {report.mvpName && (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold flex items-center gap-1">
            <Award className="w-3 h-3" /> {tL(lang, '全场MVP：', 'POTM: ')}
            {displayPlayerName({ name: report.mvpName }, lang)} ({report.mvpRating?.toFixed(1)}{tL(lang, '分', '')})
          </span>
        )}
      </div>

      {/* Visual Dual Comparison Bars */}
      <div className="space-y-2.5 pt-1">
        <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
          <Activity className="w-3.5 h-3.5 text-emerald-400" /> {tL(lang, '赛后技术统计对比可视化', 'Match Statistics')}
        </div>
        {statRows.map((row) => (
          <div key={row.label} className="space-y-1 text-[11px]">
            <div className="flex justify-between font-bold">
              <span className="text-emerald-300">{row.home}</span>
              <span className="text-slate-400 font-medium">{row.label}</span>
              <span className="text-sky-300">{row.away}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all"
                style={{ width: `${Math.max(8, Math.min(92, row.hPct))}%` }}
              />
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-sky-600 flex-1"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Narrative Phase Breakdown */}
      {report.narrativeSummary.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
          <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> {tL(lang, '比赛进程战术总结', 'Tactical Summary')}
          </div>
          <div className="space-y-1.5">
            {report.narrativeSummary.map((line, idx) => (
              <p
                key={idx}
                className="text-xs text-slate-300 bg-slate-900/80 border border-slate-800 rounded-xl px-3 py-2 leading-relaxed"
              >
                {line}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Visual Match Event Timeline */}
      {report.timeline.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
          <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-sky-400" /> {tL(lang, '关键事件时间轴 (0’ – 90’)', 'Key Event Timeline (0’ – 90’)')}
          </div>
          <div className="relative pl-4 border-l-2 border-slate-700/80 space-y-2 max-h-56 overflow-y-auto pr-1">
            {report.timeline.map((evt, idx) => {
              const isGoal = evt.type === 'goal' || evt.type === 'penalty_scored';
              const isCard = evt.type === 'red' || evt.type === 'yellow';
              return (
                <div key={idx} className="relative flex items-start gap-2 text-xs">
                  <span
                    className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full border-2 border-slate-950 ${
                      isGoal ? 'bg-emerald-400' : isCard ? 'bg-rose-400' : 'bg-sky-400'
                    }`}
                  />
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-black text-[10px] shrink-0">
                    {evt.minute}'
                  </span>
                  <span className="text-slate-200 leading-snug">{evt.text}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 pt-1">
        <Shield className="w-3 h-3" /> {tL(lang, '数据由战术分析室实时采样 · 100%还原比赛进程', 'Live tactical analysis telemetry · Full match timeline')}
      </div>
    </div>
  );
};
