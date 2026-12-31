import React from 'react';
import { Star } from 'lucide-react';
import type { Club, Player, PlayerAttributes } from '../../types/game';
import {
  caColorClass,
  formatCALabel,
  positionColor,
  shouldHideCA,
  starRating
} from '../../engine/utils';
import { PlayerAvatar } from '../PlayerAvatar';
import {
  displayPlayerName,
  type LanguageCode,
  tL
} from '../../i18n';
import { displayCountry } from '../../i18n/gameLabels';

const ATTR_SHORT_ZH: Record<keyof PlayerAttributes, string> = {
  finishing: '射门',
  longShots: '远射',
  passing: '传球',
  dribbling: '盘带',
  firstTouch: '停球',
  tackling: '抢断',
  marking: '盯人',
  heading: '头球',
  crossing: '传中',
  vision: '视野',
  decisions: '决断',
  composure: '冷静',
  positioning: '站位',
  offTheBall: '跑位',
  workRate: '投入',
  determination: '意志',
  leadership: '领袖',
  pace: '速度',
  acceleration: '爆发',
  stamina: '体能',
  strength: '强壮',
  jumping: '弹跳',
  agility: '敏捷',
  reflexes: '反应',
  handling: '手控'
};

const ATTR_SHORT_EN: Record<keyof PlayerAttributes, string> = {
  finishing: 'Fin',
  longShots: 'LSh',
  passing: 'Pas',
  dribbling: 'Dri',
  firstTouch: 'FTc',
  tackling: 'Tac',
  marking: 'Mrk',
  heading: 'Hea',
  crossing: 'Cro',
  vision: 'Vis',
  decisions: 'Dec',
  composure: 'Cmp',
  positioning: 'Pos',
  offTheBall: 'OtB',
  workRate: 'Wrk',
  determination: 'Det',
  leadership: 'Ldr',
  pace: 'Pac',
  acceleration: 'Acc',
  stamina: 'Sta',
  strength: 'Str',
  jumping: 'Jmp',
  agility: 'Agi',
  reflexes: 'Ref',
  handling: 'Hnd'
};

interface YouthTrialCardsProps {
  candidates: Player[];
  signedIds: string[];
  club: Club;
  lang: LanguageCode;
  roleTag: (p: Player) => string;
  paLabel: (p: Player) => string;
  signLabel: string;
  signedLabel: string;
  showNationality?: boolean;
  onSign: (id: string) => void;
  onSelectPlayer?: (p: Player) => void;
}

export const YouthTrialCards: React.FC<YouthTrialCardsProps> = ({
  candidates,
  signedIds,
  club,
  lang,
  roleTag,
  paLabel,
  signLabel,
  signedLabel,
  showNationality = false,
  onSign,
  onSelectPlayer
}) => {
  const hideCA = shouldHideCA();
  const signedSet = new Set(signedIds);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 p-3">
      {candidates.map((cand) => {
        const signed = signedSet.has(cand.id);
        const stars = starRating(cand.pa);
        const keys = (Object.keys(cand.attributes) as (keyof PlayerAttributes)[]).filter((k) =>
          cand.position === 'GK'
            ? ['reflexes', 'handling', 'positioning', 'decisions', 'composure'].includes(k)
            : k !== 'reflexes' && k !== 'handling'
        );
        const top3 = keys
          .map((k) => ({ key: k, val: cand.attributes[k] }))
          .sort((a, b) => b.val - a.val)
          .slice(0, 3);

        return (
          <div
            key={cand.id}
            className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2.5 flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div
                className={`flex items-center justify-between gap-2 ${onSelectPlayer ? 'cursor-pointer' : ''}`}
                onClick={() => onSelectPlayer?.(cand)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="shrink-0">
                    <PlayerAvatar
                      avatar={cand.avatar}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      size="sm"
                      playerKey={cand.englishName ?? cand.name}
                      playerId={cand.id}
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">
                      {displayPlayerName(cand, lang)}
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1 flex-wrap">
                      <span className={`font-bold px-1 rounded border ${positionColor(cand.position)}`}>
                        {roleTag(cand)}
                      </span>
                      <span className="tabular-nums">{tL(lang, `${cand.age}岁`, `${cand.age}y`)}</span>
                      {showNationality && (
                        <>
                          <span>·</span>
                          <span className="truncate">{displayCountry(cand.nationality, lang)}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-xs font-black tabular-nums ${caColorClass(cand.ca)}`}>
                    {hideCA ? formatCALabel(cand.ca, { compact: true }) : `CA ${cand.ca}`}
                  </div>
                  <div className="text-[10px] font-bold text-sky-400 tabular-nums">
                    {paLabel(cand)}
                  </div>
                </div>
              </div>

              {/* Potential Star Bar */}
              <div className="flex items-center justify-between gap-2 bg-slate-900/80 border border-slate-800 rounded-lg px-2 py-1">
                <span className="text-[10px] text-slate-400 font-semibold">
                  {tL(lang, '潜力评级', 'Potential')}
                </span>
                <span className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((idx) => (
                    <Star
                      key={idx}
                      className={`w-3 h-3 ${
                        idx <= Math.round(stars)
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </span>
              </div>

              {/* Top 3 Key Attribute Mini Bars */}
              <div className="space-y-1">
                {top3.map((item) => (
                  <div key={item.key} className="flex items-center gap-2 text-[10px]">
                    <span className="w-8 text-slate-400 font-semibold shrink-0 truncate">
                      {lang === 'en' ? ATTR_SHORT_EN[item.key] : ATTR_SHORT_ZH[item.key]}
                    </span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          item.val >= 14
                            ? 'bg-emerald-500'
                            : item.val >= 11
                              ? 'bg-sky-400'
                              : 'bg-slate-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.round((item.val / 20) * 100))}%` }}
                      />
                    </div>
                    <span className="w-5 text-right font-black text-slate-200 tabular-nums shrink-0">
                      {item.val}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={signed}
              onClick={() => onSign(cand.id)}
              className={`w-full min-h-[32px] py-1.5 rounded-lg text-xs font-bold transition ${
                signed
                  ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                  : 'bg-purple-600 hover:bg-purple-500 text-white'
              }`}
            >
              {signed ? signedLabel : signLabel}
            </button>
          </div>
        );
      })}
    </div>
  );
};
