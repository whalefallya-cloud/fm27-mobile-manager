import React, { useEffect, useState } from 'react';
import { FastForward, Sparkles, Trophy, X } from 'lucide-react';
import type { DomesticCupDrawState, GameState } from '../types/game';
import { formatChineseDate } from '../engine/utils';
import { pushBackHandler } from '../utils/nativeDisplay';
import { displayClubName, formatDateLocalized, tL, useLang } from '../i18n';
import { displayCountry, displayLeague } from '../i18n/gameLabels';
import { ClubBadge } from './ClubBadge';

interface DomesticCupDrawModalProps {
  draw: DomesticCupDrawState;
  state: GameState;
  onDrawOneTeam: (cupId: string) => {
    ok: boolean;
    step?: 'club_picked' | 'tie_completed';
    message: string;
    remaining: number;
    completed: boolean;
  };
  onDrawOneTie: (cupId: string) => {
    ok: boolean;
    pairText?: string;
    remaining: number;
    completed: boolean;
  };
  onDrawAll: (cupId: string) => void;
  onSelectClub: (clubId: string) => void;
  onClose: () => void;
}

export const DomesticCupDrawModal: React.FC<DomesticCupDrawModalProps> = ({
  draw,
  state,
  onDrawOneTeam,
  onDrawOneTie,
  onDrawAll,
  onSelectClub,
  onClose
}) => {
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const lang = useLang();
  const [drawLog, setDrawLog] = useState<string[]>([]);
  const stagedClub = draw.stagedTeamId ? state.clubs[draw.stagedTeamId] : null;
  const upperPairs = draw.pairs.filter((p) => p.bracketHalf === 'upper');
  const lowerPairs = draw.pairs.filter((p) => p.bracketHalf === 'lower');
  const cupTitle = displayLeague({ id: draw.cupId, name: draw.cupName }, lang);

  const handleOneTeam = () => {
    const res = onDrawOneTeam(draw.cupId);
    if (res.ok && res.message) setDrawLog((prev) => [res.message, ...prev]);
  };

  const handleOneTie = () => {
    const res = onDrawOneTie(draw.cupId);
    if (res.ok && res.pairText) {
      setDrawLog((prev) => [tL(lang, `抽出对阵：${res.pairText}`, `Drawn tie: ${res.pairText}`), ...prev]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070b14] flex flex-col overflow-hidden">
      <div className="px-4 pb-3 safe-modal-top bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div>
          <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />{' '}
            {tL(
              lang,
              `${draw.country}足协杯赛抽签演播厅 · 现场直播`,
              `${displayCountry(draw.country, lang)} FA Cup Draw Studio · Live`
            )}
          </div>
          <h2 className="text-base font-black text-white">
            {cupTitle} · {draw.roundName}{' '}
            {tL(
              lang,
              `淘汰赛抽签（${formatChineseDate(draw.matchDate)} 开战）`,
              `Draw (${formatDateLocalized(draw.matchDate, lang)})`
            )}
          </h2>
        </div>
        <button
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10"
          aria-label={tL(lang, '关闭杯赛抽签', 'Close cup draw')}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
        {!draw.completed ? (
          <div className="bg-slate-900/90 border border-amber-500/35 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-300">
                {tL(
                  lang,
                  `待抽取抽签球（池内剩余 ${draw.remainingTeams.length} 支晋级球队）`,
                  `Draw Pot (${draw.remainingTeams.length} clubs remaining)`
                )}
              </span>
              <span className="text-[11px] text-slate-400">
                {tL(lang, '单场淘汰制 · 自动分落上下半区', 'Single-leg knockout · Split bracket')}
              </span>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-wrap gap-1.5">
              {draw.remainingTeams.map((cid) => {
                const c = state.clubs[cid];
                if (!c) return null;
                return (
                  <span
                    key={cid}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                      cid === state.userClubId
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-slate-700 text-slate-200'
                    }`}
                  >
                    <ClubBadge club={c} size="xs" /> {displayClubName(c, true, lang)}
                  </span>
                );
              })}
            </div>

            {stagedClub && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center gap-3 text-xs">
                <div className="flex items-center gap-1.5 font-black text-amber-200">
                  <ClubBadge club={stagedClub} size="sm" />
                  <span>
                    {displayClubName(stagedClub, false, lang)}
                    {tL(lang, '（主场抽签球）', ' (Home Ball)')}
                  </span>
                </div>
                <span className="font-black text-slate-400">VS</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-sky-400/50 text-sky-300 font-bold animate-pulse">
                  {tL(lang, '？待抽取客队签球', '? Drawing away club')}
                </span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                onClick={handleOneTeam}
                className="py-3 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:brightness-110 text-slate-950 font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 shadow-lg"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                {stagedClub
                  ? tL(lang, '抽取客队球队', 'Draw Away Club')
                  : tL(lang, '逐队抽取(1队)', 'Draw 1 Club')}
              </button>
              <button
                onClick={handleOneTie}
                className="py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 shadow-lg"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" /> {tL(lang, '逐组抽取(1组)', 'Draw 1 Tie')}
              </button>
              <button
                onClick={() => onDrawAll(draw.cupId)}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 border border-slate-700"
              >
                <FastForward className="w-3.5 h-3.5 shrink-0" /> {tL(lang, '一键抽出全部', 'Draw All')}
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-2xl p-4 text-center space-y-2">
            <div className="text-sm font-black text-emerald-300">
              {tL(
                lang,
                `🎉 ${draw.cupName} ${draw.roundName} 抽签仪式完成！赛程已正式生成！`,
                `🎉 ${cupTitle} ${draw.roundName} draw complete! Fixtures confirmed.`
              )}
            </div>
            <button
              onClick={onClose}
              className="px-6 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              {tL(lang, '返回国内杯赛赛程', 'Back to Cup Fixtures')}
            </button>
          </div>
        )}

        {drawLog.length > 0 && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
            <div className="text-[11px] font-bold text-amber-300">
              {tL(lang, '🎙️ 现场抽签最新播报：', '🎙️ Latest draw updates:')}
            </div>
            {drawLog.slice(0, 6).map((line, i) => (
              <div key={i} className={`text-xs ${i === 0 ? 'text-white font-black' : 'text-slate-400'}`}>
                {line}
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { title: tL(lang, '🪙 上半区对阵 (Upper)', '🪙 Upper Half'), list: upperPairs },
            { title: tL(lang, '🏆 下半区对阵 (Lower)', '🏆 Lower Half'), list: lowerPairs }
          ].map((col) => (
            <div key={col.title} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 space-y-2">
              <div className="text-xs font-black text-slate-200 flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span>{col.title}</span>
                <span className="text-[10px] text-slate-400">
                  {tL(lang, `${col.list.length} 组`, `${col.list.length} ties`)}
                </span>
              </div>
              {col.list.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center">
                  {tL(lang, '等待抽出签位...', 'Awaiting draw...')}
                </div>
              ) : (
                col.list.map((p) => {
                  const hc = state.clubs[p.homeClubId];
                  const ac = state.clubs[p.awayClubId];
                  const isUser = p.homeClubId === state.userClubId || p.awayClubId === state.userClubId;
                  return (
                    <div
                      key={p.id}
                      className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        isUser ? 'bg-amber-500/15 border-amber-400/50' : 'bg-slate-950/70 border-slate-800'
                      }`}
                    >
                      <button
                        onClick={() => hc && onSelectClub(hc.id)}
                        className="flex items-center gap-1.5 font-bold text-white truncate flex-1 text-left"
                      >
                        <ClubBadge club={hc} size="xs" />{' '}
                        <span className="truncate">{hc ? displayClubName(hc, true, lang) : p.homeClubId}</span>
                      </button>
                      <span className="text-[10px] text-slate-400 font-black">VS</span>
                      <button
                        onClick={() => ac && onSelectClub(ac.id)}
                        className="flex items-center justify-end gap-1.5 font-bold text-white truncate flex-1 text-right"
                      >
                        <span className="truncate">{ac ? displayClubName(ac, true, lang) : p.awayClubId}</span>{' '}
                        <ClubBadge club={ac} size="xs" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
