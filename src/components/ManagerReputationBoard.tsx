import React from 'react';
import { Building2, Landmark, ShieldAlert, Sparkles } from 'lucide-react';
import type { GameState } from '../types/game';
import {
  agendaLabel,
  BOARD_FACTION_LABELS,
  boardFactionView,
  deriveReputationTags,
  REPUTATION_TAG_LABELS,
  reputationTierLabel
} from '../engine/managerReputationEngine';
import { displayPlayerName, tL, useLang } from '../i18n';

/**
 * v3.5 manager reputation portrait + board faction politics.
 * Qualitative only: no raw tag strength / faction numbers are shown.
 */
export const ManagerReputationBoard: React.FC<{
  state: GameState;
  onResolveSaleDemand?: (accept: boolean) => void;
}> = ({ state, onResolveSaleDemand }) => {
  const lang = useLang();
  const club = state.clubs[state.userClubId];
  const tags = deriveReputationTags(state);
  const factions = boardFactionView(state);
  const demand = club.boardPolitics?.pendingSaleDemand;
  const demandPlayer = demand ? state.players[demand.playerId] : null;
  const log = club.boardPolitics?.log ?? [];
  const security =
    club.boardConfidence >= 75
      ? tL(lang, '帅位稳固', 'Secure')
      : club.boardConfidence >= 58
        ? tL(lang, '基本稳固', 'Fairly secure')
        : club.boardConfidence >= 42
          ? tL(lang, '需要成绩证明', 'Needs results')
          : club.boardConfidence >= 28
            ? tL(lang, '岌岌可危', 'Under serious threat')
            : tL(lang, '下课倒计时', 'On the brink');

  return (
    <div className="space-y-4">
      {/* Reputation portrait */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
        <div className="text-sm font-bold text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          {tL(lang, '主帅声誉画像', 'Manager Reputation Portrait')}
        </div>
        {tags.length === 0 ? (
          <p className="text-xs text-slate-400 leading-relaxed">
            {tL(
              lang,
              '尚未形成鲜明的执教标签。重用青训、赢下杯赛、管好更衣室或在转会市场留下印记，业内都会慢慢给你贴上标签——面试时董事会也会当面问起。',
              'No clear managerial identity yet. Trust youth, win cups, command the dressing room or leave a mark in the market, and the game will label you — boards will ask about it in interviews.'
            )}
          </p>
        ) : (
          <div className="space-y-2">
            {tags.map((tag) => {
              const label = REPUTATION_TAG_LABELS[tag.id];
              const tier = reputationTierLabel(tag.tier);
              return (
                <div key={tag.id} className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-amber-300">
                      {lang === 'en' ? label.en : label.zh}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 border border-amber-500/30 shrink-0">
                      {lang === 'en' ? tier.en : tier.zh}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">{lang === 'en' ? label.blurbEn : label.blurbZh}</p>
                  <p className="text-[11px] text-slate-500">{lang === 'en' ? tag.evidenceEn : tag.evidenceZh}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Board factions */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
        <div className="text-sm font-bold text-white flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-sky-400" />
            {tL(lang, '董事会三方立场', 'Boardroom Factions')}
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-700 text-emerald-300 shrink-0">
            {tL(lang, `职位安全：${security}`, `Job security: ${security}`)}
          </span>
        </div>
        <p className="text-[11px] text-slate-500">
          {tL(
            lang,
            '职位安全由三方支持加权决定；引援、出售、续约都会分别触动他们的议程。',
            'Job security is the weighted support of all three factions; signings, sales and renewals each touch their agendas differently.'
          )}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {factions.map((f) => (
            <div key={f.id} className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-white">
                  {lang === 'en' ? BOARD_FACTION_LABELS[f.id].en : BOARD_FACTION_LABELS[f.id].zh}
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                    f.support >= 58
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : f.support >= 42
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  }`}
                >
                  {lang === 'en' ? f.stanceEn : f.stanceZh}
                </span>
              </div>
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${f.support >= 58 ? 'bg-emerald-400' : f.support >= 42 ? 'bg-amber-400' : 'bg-rose-400'}`}
                  style={{ width: `${f.support}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                {lang === 'en' ? agendaLabel(f.agenda).en : agendaLabel(f.agenda).zh}
              </p>
            </div>
          ))}
        </div>

        {demand && demandPlayer && (
          <div className="bg-rose-500/10 border border-rose-500/40 rounded-xl p-3 space-y-2">
            <div className="text-xs font-black text-rose-200 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              {tL(
                lang,
                `财务派要求出售 ${displayPlayerName(demandPlayer, lang)} 回补现金流`,
                `Finance faction demands the sale of ${displayPlayerName(demandPlayer, lang)}`
              )}
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {tL(
                lang,
                '拒绝：财务派支持下降，主席派态度不变，体育总监乐见保住核心。接受：球员挂牌，财务派满意，主席派惋惜。',
                'Refuse: finance support falls, the chairman is unchanged, the sporting director is glad to keep the core. Accept: the player is listed, finance is satisfied, the chairman regrets it.'
              )}
            </p>
            {onResolveSaleDemand && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onResolveSaleDemand(false)}
                  className="py-2 rounded-xl bg-emerald-600/25 border border-emerald-400/40 text-emerald-200 text-xs font-black"
                >
                  {tL(lang, '拒绝出售，保住核心', 'Refuse — keep the core')}
                </button>
                <button
                  type="button"
                  onClick={() => onResolveSaleDemand(true)}
                  className="py-2 rounded-xl bg-rose-600/25 border border-rose-400/40 text-rose-200 text-xs font-black"
                >
                  {tL(lang, '接受挂牌出售', 'Accept — list him')}
                </button>
              </div>
            )}
          </div>
        )}

        {log.length > 0 && (
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              {tL(lang, '近期董事会动态', 'Recent boardroom moves')}
            </div>
            {log.slice(0, 4).map((entry, i) => (
              <p key={i} className="text-[11px] text-slate-500">
                {entry.date} · {lang === 'en' ? entry.en : entry.zh}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
