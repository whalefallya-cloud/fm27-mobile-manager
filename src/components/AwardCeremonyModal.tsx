import React, { useEffect } from 'react';
import { Award, Crown, Sparkles, Star, Trophy, X } from 'lucide-react';
import { pushBackHandler } from '../utils/nativeDisplay';
import { assetUrl } from '../utils/assetUrl';
import type { AwardCeremonyPayload } from '../types/game';
import { formatChineseDate } from '../engine/utils';
import { displayClubString, displayPlayerName, formatDateLocalized, tL, useLang } from '../i18n';

interface AwardCeremonyModalProps {
  ceremony: AwardCeremonyPayload;
  onCongratulate: (ceremonyId: string, style: 'humble' | 'proud' | 'ambitious') => void;
  onClose: () => void;
}

export const AwardCeremonyModal: React.FC<AwardCeremonyModalProps> = ({
  ceremony,
  onCongratulate,
  onClose
}) => {
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const lang = useLang();
  const winner = ceremony.topList[0];
  const scopeLabel =
    ceremony.scope === 'global'
      ? tL(lang, '全球足坛年度最高盛典', 'Global Annual Football Gala')
      : ceremony.scope === 'season'
        ? tL(lang, '赛季荣誉表彰典礼', 'End-of-Season Awards Ceremony')
        : ceremony.scope === 'month'
          ? tL(lang, '月度最佳颁奖台', 'Monthly Awards Podium')
          : tL(lang, '本周高光聚焦', 'Weekly Spotlight');
  const displayNomineeName = (name: string) =>
    displayPlayerName({ name }, lang);
  const displayWinnerClub = (clubName: string) =>
    displayClubString(clubName, lang);

  return (
    <div className="fixed inset-0 z-[70] bg-[#070b14] flex flex-col overflow-hidden">
      {/* Golden Spotlight Stage Banner */}
      <div className="fm-preserve-dark relative h-56 shrink-0 overflow-hidden bg-slate-950 border-b border-amber-500/30">
        <img
          src={assetUrl('/assets/trophy-cabinet.jpg')}
          alt={ceremony.awardName}
          className="w-full h-full object-cover opacity-45 scale-105 animate-pulse"
          style={{ animationDuration: '5s' }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-amber-950/40 to-black/60" />
        <button
          onClick={onClose}
          className="absolute safe-floating-close right-3 z-20 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-950/90 text-slate-100 border border-white/15 shadow-lg backdrop-blur"
          aria-label={tL(lang, '关闭颁奖典礼', 'Close awards ceremony')}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[11px] font-black mb-2 animate-bounce">
            <Sparkles className="w-3.5 h-3.5" /> {scopeLabel} ·{' '}
            {lang === 'en' ? formatDateLocalized(ceremony.date, lang) : formatChineseDate(ceremony.date)}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white drop-shadow">
            {ceremony.awardName}
          </h2>
          {winner && (
            <div className="mt-2 flex items-center gap-2 text-amber-300 font-black text-sm sm:text-base">
              <Trophy className="w-5 h-5 text-amber-400" />
              <span>
                {tL(
                  lang,
                  `第 1 名得主：${winner.name}（${winner.clubName} · ${winner.score} 分）`,
                  `Winner: ${displayNomineeName(winner.name)} (${displayWinnerClub(winner.clubName)} · ${winner.score} pts)`
                )}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Main Scrollable Gala Content */}
      <div className="flex-1 overflow-y-auto p-4 max-w-2xl w-full mx-auto space-y-4">
        <div className="bg-gradient-to-r from-amber-500/15 via-slate-900 to-amber-500/10 border border-amber-500/35 rounded-2xl p-4 space-y-1.5">
          <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
            <Crown className="w-4 h-4" /> {tL(lang, '评奖官方规则与评分模型', 'Official Voting Criteria')}
          </div>
          <div className="text-xs text-slate-200 leading-relaxed">{ceremony.formulaDescription}</div>
        </div>

        {/* Full Ranked Podium & Shortlist */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-950/70 border-b border-slate-800 text-xs font-bold text-white flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-400" />{' '}
              {tL(
                lang,
                `正式得票评分榜单（前 ${ceremony.topList.length} 名）`,
                `Final Standings (Top ${ceremony.topList.length})`
              )}
            </span>
            <span className="text-[11px] text-slate-400">
              {tL(lang, '按真实赛场加权得分排名', 'Ranked by weighted match score')}
            </span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {ceremony.topList.map((n) => (
              <div
                key={`${n.rank}_${n.targetId}`}
                className={`px-4 py-3 flex items-center justify-between gap-3 ${
                  n.rank === 1
                    ? 'bg-amber-500/10'
                    : n.rank <= 3
                      ? 'bg-emerald-500/5'
                      : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                      n.rank === 1
                        ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/40'
                        : n.rank === 2
                          ? 'bg-slate-300 text-slate-950'
                          : n.rank === 3
                            ? 'bg-amber-700 text-white'
                            : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {n.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-black text-white truncate">
                      {displayNomineeName(n.name)}
                      <span className="ml-2 text-[11px] font-semibold text-emerald-400">
                        {displayWinnerClub(n.clubName)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {n.positionLabel} · {n.statSummary}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-black text-amber-300">
                    {tL(lang, `${n.score} 分`, `${n.score} pts`)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {n.rank === 1
                      ? tL(lang, '🏆 冠军奖杯', '🏆 Winner')
                      : n.rank <= 3
                        ? tL(lang, '🥇 领奖台席位', '🥇 Podium')
                        : tL(lang, `第 ${n.rank} 位`, `#${n.rank}`)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Team of the Period (TOTW / TOTS) */}
        {ceremony.teamOfPeriod && ceremony.teamOfPeriod.length > 0 && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
              <Star className="w-4 h-4" /> {tL(lang, '官方最佳 11 人入选阵容', 'Official Team of the Period (XI)')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ceremony.teamOfPeriod.map((m) => (
                <div
                  key={m.targetId}
                  className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/70 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="text-emerald-400 font-bold mr-1.5">{m.positionLabel}</span>
                    <span className="font-bold text-white">{displayNomineeName(m.name)}</span>
                  </div>
                  <span className="text-[11px] text-slate-300">{displayWinnerClub(m.clubName)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Coach Ceremony Reaction */}
        <div className="bg-slate-900/95 border border-emerald-500/35 rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-white">
            {ceremony.userClubContenderRank
              ? tL(
                  lang,
                  `🎉 我队成员（${ceremony.userClubWinnerName ?? '本队球员'}）高居榜单第 ${ceremony.userClubContenderRank} 名！主教练发表获奖感言与祝贺：`,
                  `🎉 Our player (${displayNomineeName(ceremony.userClubWinnerName ?? 'Squad Player')}) finished #${ceremony.userClubContenderRank}! Share your reaction:`
                )
              : tL(
                  lang,
                  '🎙️ 现场记者邀请您对本次足坛盛典发表主帅致辞：',
                  '🎙️ Reporters invite you to comment on tonight’s ceremony:'
                )}
          </div>
          <div className="grid grid-cols-1 gap-2">
            <button
              onClick={() => onCongratulate(ceremony.id, 'humble')}
              className="w-full text-left p-3 rounded-xl bg-slate-800 hover:bg-emerald-600/25 border border-slate-700 hover:border-emerald-500 text-xs text-slate-100 font-semibold transition"
            >
              {tL(
                lang,
                '“祝贺所有实至名归的获奖者！个人荣誉永远离不开团队一整季的无私奉献。”（更衣室士气大振 · 声望有所提升）',
                '“Congratulations to every deserving winner! Individual honours always start with the team.” (Dressing room buzzing · Reputation grows)'
              )}
            </button>
            <button
              onClick={() => onCongratulate(ceremony.id, 'proud')}
              className="w-full text-left p-3 rounded-xl bg-slate-800 hover:bg-emerald-600/25 border border-slate-700 hover:border-emerald-500 text-xs text-slate-100 font-semibold transition"
            >
              {tL(
                lang,
                '“这个奖项只是我们征服欧洲与顶级联赛征程中的一个完美注脚！”（商业影响力提升 · 士气明显提振 · 声望有所提升）',
                '“This award is just one chapter in our push for domestic and European glory!” (Influence grows · Morale clearly lifted · Reputation grows)'
              )}
            </button>
            <button
              onClick={() => onCongratulate(ceremony.id, 'ambitious')}
              className="w-full text-left p-3 rounded-xl bg-slate-800 hover:bg-amber-600/25 border border-slate-700 hover:border-amber-500 text-xs text-slate-100 font-semibold transition"
            >
              {tL(
                lang,
                '“下个赛季，我们会有更多弟子站上金球奖与年度最佳的最高领奖台！”（声望明显提升 · 商业影响力提升 · 士气明显提振）',
                '“Next season, even more of our players will stand on that top podium!” (Reputation rises notably · Influence grows · Morale clearly lifted)'
              )}
            </button>
          </div>
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-xs font-bold border border-slate-700"
          >
            {tL(lang, '已阅览榜单，关闭典礼提示', 'Close Ceremony')}
          </button>
        </div>
      </div>
    </div>
  );
};
