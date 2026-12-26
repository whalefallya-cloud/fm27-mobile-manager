import React, { useEffect, useState } from 'react';
import { FastForward, Sparkles, Trophy, X } from 'lucide-react';
import { pushBackHandler } from '../utils/nativeDisplay';
import type { Club, EuropeanCompetition, GameState } from '../types/game';
import { displayClubName, tL, useLang } from '../i18n';
import { displayLeague } from '../i18n/gameLabels';
import { ClubBadge } from './ClubBadge';

interface EuropeanDrawModalProps {
  comp: EuropeanCompetition;
  state: GameState;
  onDrawOneTeam?: (compId: 'ucl' | 'uel' | 'uecl') => {
    ok: boolean;
    step?: 'club_picked' | 'tie_completed';
    message: string;
    remaining: number;
    completed: boolean;
  };
  onDrawOnePair: (compId: 'ucl' | 'uel' | 'uecl') => { ok: boolean; pairText?: string; remaining: number; completed: boolean };
  onDrawAll: (compId: 'ucl' | 'uel' | 'uecl') => void;
  onSelectClub: (clubId: string) => void;
  onClose: () => void;
}

export const EuropeanDrawModal: React.FC<EuropeanDrawModalProps> = ({
  comp,
  state,
  onDrawOneTeam,
  onDrawOnePair,
  onDrawAll,
  onSelectClub,
  onClose
}) => {
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const lang = useLang();
  const [drawLog, setDrawLog] = useState<string[]>([]);
  const pending = comp.pendingDrawPairs;
  const stagedSeedClub = pending?.stagedSeedId ? state.clubs[pending.stagedSeedId] : null;
  const stageLabels: Record<string, string> = {
    playoffs: tL(lang, '淘汰赛附加赛 (9-24名)', 'Knockout Play-offs (9th–24th)'),
    r16: tL(lang, '16强淘汰赛', 'Round of 16'),
    qf: tL(lang, '1/4 决赛', 'Quarter-Finals'),
    sf: tL(lang, '半决赛', 'Semi-Finals'),
    final: tL(lang, '决赛', 'Final')
  };
  const activeStage = pending?.stage ?? comp.stage;
  const currentTies = comp.ties.filter((t) => t.stage === activeStage);
  const upperTies = currentTies.filter((t) => t.bracketHalf !== 'lower');
  const lowerTies = currentTies.filter((t) => t.bracketHalf === 'lower');

  const handleDrawOneTeam = () => {
    if (!onDrawOneTeam) return;
    const res = onDrawOneTeam(comp.id);
    if (res.ok && res.message) {
      setDrawLog((prev) => [res.message, ...prev]);
    }
  };

  const handleDrawSingle = () => {
    const res = onDrawOnePair(comp.id);
    if (res.ok && res.pairText) {
      setDrawLog((prev) => [res.pairText!, ...prev]);
    }
  };

  const renderTieCard = (t: (typeof currentTies)[number]) => {
    const h: Club | undefined = state.clubs[t.homeClubId];
    const a: Club | undefined = state.clubs[t.awayClubId];
    if (!h || !a) return null;
    const isUserTie = h.id === state.userClubId || a.id === state.userClubId;
    return (
      <div
        key={t.id}
        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
          isUserTie
            ? 'bg-amber-500/15 border-amber-400/60'
            : 'bg-slate-900/80 border-slate-800'
        }`}
      >
        <button
          onClick={() => onSelectClub(h.id)}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left hover:text-emerald-300"
        >
          <ClubBadge club={h} size="xs" />
          <span className="font-bold text-white truncate">{displayClubName(h, true, lang)}</span>
        </button>
        <span className="text-[10px] font-black text-slate-400 px-1.5 py-0.5 rounded bg-slate-950">
          VS
        </span>
        <button
          onClick={() => onSelectClub(a.id)}
          className="flex items-center justify-end gap-1.5 min-w-0 flex-1 text-right hover:text-emerald-300"
        >
          <span className="font-bold text-white truncate">{displayClubName(a, true, lang)}</span>
          <ClubBadge club={a} size="xs" />
        </button>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#070b14] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 pb-3 safe-modal-top bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div>
          <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" /> {tL(lang, '瑞士尼翁欧足联总部 · 现场抽签仪式', 'UEFA HQ, Nyon · Live Draw Ceremony')}
          </div>
          <h2 className="text-base font-black text-white">
            {displayLeague({ id: comp.id, name: comp.name }, lang)} · {stageLabels[activeStage] ?? activeStage}
          </h2>
        </div>
        <button
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10"
          aria-label={tL(lang, '关闭抽签仪式', 'Close draw ceremony')}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
        {/* Pot Showcase */}
        {pending ? (
          <div className="bg-slate-900/90 border border-amber-500/35 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-300">
                {tL(
                  lang,
                  `待抽签池（剩余 ${pending.seededIds.length} 组对阵未抽出）`,
                  `Draw Pots (${pending.seededIds.length} ties remaining)`
                )}
              </span>
              <span className="text-[11px] text-slate-400">
                {tL(lang, '同半区保护 · 主客场两回合固定路线', 'Seeded path · Two-legged knockout ties')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="text-[11px] font-bold text-emerald-400">
                  {tL(lang, '种子池（次回合主场）', 'Seeded Pot (2nd Leg Home)')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pending.seededIds.map((id) => {
                    const c = state.clubs[id];
                    return (
                      <span
                        key={id}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                          id === state.userClubId
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-900 border-slate-700 text-slate-200'
                        }`}
                      >
                        <ClubBadge club={c} size="xs" /> {displayClubName(c, true, lang)}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="text-[11px] font-bold text-sky-400">
                  {tL(lang, '非种子池（首回合主场）', 'Unseeded Pot (1st Leg Home)')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pending.unseededIds.map((id) => {
                    const c = state.clubs[id];
                    return (
                      <span
                        key={id}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                          id === state.userClubId
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-900 border-slate-700 text-slate-200'
                        }`}
                      >
                        <ClubBadge club={c} size="xs" /> {displayClubName(c, true, lang)}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Podium Stage when drawing team-by-team */}
            {stagedSeedClub && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center gap-3 text-xs">
                <div className="flex items-center gap-1.5 font-black text-amber-200">
                  <ClubBadge club={stagedSeedClub} size="sm" />
                  <span>
                    {displayClubName(stagedSeedClub, false, lang)}
                    {tL(lang, '（次回合主场）', ' (2nd Leg Home)')}
                  </span>
                </div>
                <span className="font-black text-slate-400">VS</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-sky-400/50 text-sky-300 font-bold animate-pulse">
                  {tL(lang, '？待抽取对手', '? Drawing opponent')}
                </span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                onClick={handleDrawOneTeam}
                className="py-3 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:brightness-110 text-slate-950 font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 shadow-lg"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                {stagedSeedClub
                  ? tL(lang, '抽取对手球队', 'Draw Opponent')
                  : tL(lang, '逐队抽取(1队)', 'Draw 1 Team')}
              </button>
              <button
                onClick={handleDrawSingle}
                className="py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 shadow-lg"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" /> {tL(lang, '逐组抽取(1组)', 'Draw 1 Tie')}
              </button>
              <button
                onClick={() => onDrawAll(comp.id)}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 border border-slate-700"
              >
                <FastForward className="w-3.5 h-3.5 shrink-0" /> {tL(lang, '直接模拟全部', 'Simulate All')}
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-2xl p-4 text-center space-y-2">
            <div className="text-sm font-black text-emerald-300">
              {tL(
                lang,
                '🎉 本阶段抽签仪式已全部完成！上下半区淘汰赛路线图已落位！',
                '🎉 Draw complete! Both knockout halves are now confirmed.'
              )}
            </div>
            <button
              onClick={onClose}
              className="px-6 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              {tL(lang, '返回赛事对阵页', 'Back to Bracket')}
            </button>
          </div>
        )}

        {/* Latest Ball Draw Ticker */}
        {drawLog.length > 0 && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
            <div className="text-[11px] font-bold text-amber-300">
              {tL(lang, '🎙️ 现场嘉宾刚刚抽出的签位：', '🎙️ Latest drawn ties:')}
            </div>
            {drawLog.map((line, i) => (
              <div
                key={i}
                className={`text-xs ${i === 0 ? 'text-white font-black' : 'text-slate-400'}`}
              >
                {line}
              </div>
            ))}
          </div>
        )}

        {/* Upper vs Lower Half Bracket Split (2024-27 UEFA Format!) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-slate-900/80 border border-slate-700/80 rounded-2xl p-3 space-y-2">
            <div className="text-xs font-black text-slate-200 flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span>{tL(lang, '🪙 银色上半区 (Upper Half)', '🪙 Silver Side (Upper Half)')}</span>
              <span className="text-[10px] text-slate-400">{tL(lang, `${upperTies.length} 组`, `${upperTies.length} ties`)}</span>
            </div>
            {upperTies.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">
                {tL(lang, '等待抽出上半区对阵...', 'Awaiting upper-half ties...')}
              </div>
            ) : (
              <div className="space-y-2">{upperTies.map(renderTieCard)}</div>
            )}
          </div>

          <div className="bg-slate-900/80 border border-sky-500/30 rounded-2xl p-3 space-y-2">
            <div className="text-xs font-black text-sky-300 flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span>{tL(lang, '🔷 蓝色下半区 (Lower Half)', '🔷 Blue Side (Lower Half)')}</span>
              <span className="text-[10px] text-slate-400">{tL(lang, `${lowerTies.length} 组`, `${lowerTies.length} ties`)}</span>
            </div>
            {lowerTies.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">
                {tL(lang, '等待抽出下半区对阵...', 'Awaiting lower-half ties...')}
              </div>
            ) : (
              <div className="space-y-2">{lowerTies.map(renderTieCard)}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
