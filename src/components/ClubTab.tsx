import React, { useEffect, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  ArrowUpCircle,
  Award,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  UserCheck
} from 'lucide-react';
import type { ClubFacilities, GameState, ManagerAttributes } from '../types/game';
import { getFacilityUpgradeCost } from '../engine/seasonEngine';
import {
  ALL_SAVE_SLOT_IDS,
  deleteSaveSlot,
  formatSaveTimestamp,
  listSaveSlots
} from '../engine/saveStorage';
import {
  checkManagerEligibilityForClub,
  LICENSE_ORDER,
  MANAGER_MILESTONES,
  MANAGER_PERKS
} from '../engine/managerEngine';
import { daysBetween, formatMoney, formatWage } from '../engine/utils';
import { ClubBadge } from './ClubBadge';
import { ManagerReputationBoard } from './ManagerReputationBoard';
import { Stadium3D } from './Stadium3D';
import { useLang, tL, displayClubName, displayPlayerName, displayClubString, displayStaffName, displayText } from '../i18n';
import { displayCountry, displayLeague, displayStadium, displayCity } from '../i18n/gameLabels';
import {
  PERK_CATEGORY_EN,
  PERK_EN,
  MILESTONE_TIER_EN,
  MILESTONE_CAT_EN,
  MILESTONE_EN,
  LICENSE_EN,
  displayLicense
} from '../i18n/managerTranslations';

interface ClubTabProps {
  state: GameState;
  deepLinkRoute?: { subTab?: string; nonce: number } | null;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onUpgradeFacility: (key: keyof ClubFacilities) => void;
  onUpgradeLicense: () => void;
  onBuyPerk: (perkId: string) => void;
  onInvestSkillPoint: (attrKey: keyof ManagerAttributes) => void;
  onRequestPayRaise: () => void;
  onResolveSaleDemand?: (accept: boolean) => void;
  onAcceptJobOffer: (offerId: string) => void;
  onRejectJobOffer?: (offerId: string) => void;
  onOpenInterview: (clubId: string, offerId?: string) => void;
  onSelectClub: (clubId: string) => void;
  onSaveToSlot: (slotId: string) => Promise<void> | void;
  onLoadFromSlot: (slotId: string) => Promise<void> | void;
  onExitToMenu: () => void;
}

export const ClubTab: React.FC<ClubTabProps> = ({
  state,
  deepLinkRoute,
  controlledSubTab,
  onSubTabChange,
  onUpgradeFacility,
  onUpgradeLicense,
  onBuyPerk,
  onInvestSkillPoint,
  onRequestPayRaise,
  onResolveSaleDemand,
  onRejectJobOffer,
  onOpenInterview,
  onSelectClub,
  onSaveToSlot,
  onLoadFromSlot,
  onExitToMenu
}) => {
  const lang = useLang();
  const [subTabState, setSubTabState] = useState<'dossier' | 'stadium' | 'manager' | 'jobs'>('dossier');
  const subTab = (controlledSubTab as typeof subTabState | undefined) ?? subTabState;
  const setSubTab = (v: typeof subTabState) => { setSubTabState(v); onSubTabChange?.(v); };

  useEffect(() => {
    if (!deepLinkRoute?.subTab) return;
    const t = deepLinkRoute.subTab;
    if (t === 'career' || t === 'jobs') setSubTab('jobs');
    else if (t === 'manager' || t === 'stadium' || t === 'dossier') setSubTab(t);
  }, [deepLinkRoute]);
  const [dossierClubId, setDossierClubId] = useState<string>(state.userClubId);
  const [dossierSection, setDossierSection] = useState<'info' | 'trophies' | 'transfers'>('info');
  const [perkCat, setPerkCat] = useState<
    '全部' | '学习进修' | '幕僚人脉' | '豪宅名车' | '慈善与商业'
  >('全部');
  const [perksOpen, setPerksOpen] = useState(false);
  const [milestonesOpen, setMilestonesOpen] = useState(false);
  const [transferFilter, setTransferFilter] = useState<'in' | 'out'>('in');
  const [transferYearFilter, setTransferYearFilter] = useState<'ALL' | number>('ALL');
  const [transferWindowFilter, setTransferWindowFilter] = useState<'ALL' | '夏窗' | '冬窗'>('ALL');
  const [, setRefreshKey] = useState(0);

  const userClub = state.clubs[state.userClubId];
  const inspectClub = state.clubs[dossierClubId] ?? userClub;
  const m = state.manager;

  // By default ONLY show user's own club + explicitly followed clubs!
  const showcaseClubIds = Array.from(
    new Set([userClub.id, ...(state.followedClubIds ?? [])])
  ).filter((id) => Boolean(state.clubs[id]));

  const pendingJobs = state.jobOffers.filter((j) => j.status === 'pending');
  const jobMarketClubs = Object.values(state.clubs)
    .filter((c) => c.id !== state.userClubId && Boolean(state.leagues[c.leagueId]))
    .sort((a, b) => {
      const av = a.aiManager?.isVacant ? 1 : 0;
      const bv = b.aiManager?.isVacant ? 1 : 0;
      if (av !== bv) return bv - av;
      return b.reputation - a.reputation;
    })
    .slice(0, 48);

  const nextLicenseIdx = LICENSE_ORDER.findIndex((l) => l.level === m.licenseLevel) + 1;
  const nextLicense =
    nextLicenseIdx > 0 && nextLicenseIdx < LICENSE_ORDER.length
      ? LICENSE_ORDER[nextLicenseIdx]
      : null;

  const displayManagerName = (name: string) =>
    lang === 'en' && name === '林教练' ? 'Coach Lin' : name;

  const displayTransferWindow = (label: string) =>
    lang === 'en'
      ? label.replace(/夏窗/g, 'Summer Window').replace(/冬窗/g, 'Winter Window')
      : label;

  const displayFeeText = (fee: string) => {
    if (lang !== 'en') return fee;
    return fee
      .replace('免签', 'Free')
      .replace('租借回归', 'Loan Return')
      .replace('租借', 'Loan')
      .replace('未透露', 'Undisclosed')
      .replace(/([\d.]+)亿/g, (_, n) => `${Math.round(Number(n) * 100)}M`)
      .replace(/([\d.]+)万/g, (_, n) => (Number(n) >= 100 ? `${(Number(n) / 100).toFixed(1)}M` : `${Math.round(Number(n) * 10)}K`));
  };

  const facilitiesMeta: {
    key: keyof ClubFacilities;
    name: string;
    desc: string;
  }[] = [
    {
      key: 'stadiumLevel',
      name: tL(lang, '主场球场', 'Stadium'),
      desc: tL(lang, '扩建 3D 看台与顶棚，按容量提升门票收入', 'Expand 3D stands and roof to increase matchday ticket revenue.')
    },
    {
      key: 'trainingLevel',
      name: tL(lang, '训练基地', 'Training Ground'),
      desc: tL(lang, '加快球员 CA 成长速度并降低伤病率', 'Accelerates player CA development and reduces injury risk.')
    },
    {
      key: 'youthLevel',
      name: tL(lang, '青训学院', 'Youth Academy'),
      desc: tL(lang, '提高 U18 试训与地区招聘苗子的初始和潜力上限', 'Raises starting quality and potential ceilings of U18 academy intakes.')
    },
    {
      key: 'scoutingLevel',
      name: tL(lang, '球探网络', 'Scouting Network'),
      desc: tL(lang, '增加海外考察名额；达到满级后全面掌握球员潜力评估', 'Unlocks more scouting assignments; max level reveals full potential ratings.')
    }
  ];

  const savedSlots = listSaveSlots();

  // Historical league rank polyline points (Screenshot 14 style)
  const rankHistory = inspectClub.pastRankHistory ?? [];
  const rankPolyPoints = rankHistory
    .map((pt, idx) => {
      const x = rankHistory.length <= 1 ? 160 : 18 + (idx / (rankHistory.length - 1)) * 284;
      const y = 14 + ((Math.min(20, Math.max(1, pt.rank)) - 1) / 19) * 68;
      return { x, y, ...pt };
    });
  const rankPolylineStr = rankPolyPoints.map((p) => `${p.x},${p.y}`).join(' ');

  const clubTransfers = inspectClub.transferLog ?? [];
  const availableTransferYears = Array.from(
    new Set(clubTransfers.map((t) => t.season))
  ).sort((a, b) => b - a);
  const filteredTransfers = clubTransfers.filter((t) => {
    const dirMatch = transferFilter === 'in' ? t.kind === 'in' || t.kind === 'loan_in' : t.kind === 'out';
    if (!dirMatch) return false;
    if (transferYearFilter !== 'ALL' && t.season !== transferYearFilter) return false;
    if (transferWindowFilter !== 'ALL' && !t.windowLabel.includes(transferWindowFilter)) return false;
    return true;
  });

  const filteredPerks =
    perkCat === '全部' ? MANAGER_PERKS : MANAGER_PERKS.filter((p) => p.category === perkCat);

  const unlockedSet = new Set(m.milestonesUnlocked ?? []);

  return (
    <div className="space-y-4">
      <div className="fm-subnav grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
        {(
          [
            ['dossier', tL(lang, '资料荣誉', 'Profile')],
            ['stadium', tL(lang, '3D球场', 'Stadium')],
            ['manager', `${tL(lang, '名帅', 'Manager')}${(m.skillPoints ?? 0) > 0 ? '★' : ''}`],
            ['jobs', `${tL(lang, '跳槽存档', 'Jobs & Saves')}${pendingJobs.length > 0 ? '●' : ''}`]
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setSubTab(key)}
            className={`py-2 rounded-lg text-[11px] font-bold transition ${
              subTab === key
                ? 'bg-emerald-600 text-white'
                : key === 'jobs' && pendingJobs.length > 0
                  ? 'text-amber-300 bg-amber-500/15'
                  : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 1. 懂球帝 Club Dossier (Trophies + Info + Rank Trend + Past Managers + Transfers!) */}
      {subTab === 'dossier' && (
        <div className="space-y-4">
          {/* Top Club Switcher (User club + followed clubs ONLY by default) */}
          <div className="flex items-center gap-2 flex-wrap pb-1">
            {showcaseClubIds.map((cid) => {
              const c = state.clubs[cid];
              const active = c.id === inspectClub.id;
              return (
                <button
                  key={cid}
                  onClick={() => setDossierClubId(cid)}
                  className={`px-3 py-2 rounded-xl border flex items-center gap-1.5 text-xs font-bold shrink-0 transition ${
                    active
                      ? 'bg-slate-800 border-emerald-400 text-white shadow'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <ClubBadge club={c} size="xs" />
                  <span>{displayClubName(c, false, lang)}</span>
                </button>
              );
            })}
            {showcaseClubIds.length === 1 && (
              <span className="text-[11px] text-slate-500 px-2">
                {tL(
                  lang,
                  '提示：可在赛事/新闻/转会中点击任意球队并「关注」以同步切换',
                  'Tip: Follow any club from tables, news, or transfers to quick-switch here'
                )}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            {(
              [
                ['info', tL(lang, '基本资料与战绩', 'Overview')],
                ['trophies', tL(lang, '荣誉殿堂', 'Trophy Room')],
                ['transfers', tL(lang, '转会记录', 'Transfers')]
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setDossierSection(k)}
                className={`py-1.5 rounded-lg font-bold ${
                  dossierSection === k ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {dossierSection === 'info' && (
            <div className="space-y-4">
              {/* Basic Club Info Card (Screenshot 14) */}
              <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <ClubBadge club={inspectClub} size="md" />
                    <div>
                      <div className="text-base font-black text-white">{displayClubName(inspectClub, false, lang)}</div>
                      <div className="text-xs text-emerald-400 font-semibold">
                        {state.leagues[inspectClub.leagueId]
                          ? displayLeague(state.leagues[inspectClub.leagueId], lang)
                          : tL(
                              lang,
                              `${inspectClub.country}俱乐部`,
                              `${displayCountry(inspectClub.country, lang)} Club`
                            )}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onSelectClub(inspectClub.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold whitespace-nowrap shrink-0"
                    >
                      {tL(lang, '完整赛程与数据 ›', 'Full Schedule ›')}
                    </button>
                    <button
                      onClick={() => setSubTab('stadium')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold whitespace-nowrap shrink-0"
                    >
                      {tL(lang, '参观 3D 球场', '3D Stadium')}
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-800/70 text-xs">
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-400">{tL(lang, '成立时间', 'Founded')}</span>
                    <span className="font-semibold text-white">
                      {tL(lang, `${inspectClub.foundedYear}年`, `${inspectClub.foundedYear}`)}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-400">{tL(lang, '所在地区', 'Location')}</span>
                    <span className="font-semibold text-white">
                      {displayCountry(inspectClub.country, lang)} · {displayCity(inspectClub.city, lang)}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <span className="text-slate-400 shrink-0">{tL(lang, '球队主场', 'Stadium')}</span>
                    <span className="font-semibold text-white text-right">
                      {displayStadium(inspectClub.stadiumName, lang)} ·{' '}
                      {tL(
                        lang,
                        `可容纳${inspectClub.stadiumCapacity.toLocaleString('zh-CN')}人`,
                        `Cap. ${inspectClub.stadiumCapacity.toLocaleString('en-US')}`
                      )}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-400">{tL(lang, '俱乐部绰号', 'Nickname')}</span>
                    <span className="font-semibold text-amber-300">
                      {inspectClub.nickname ?? displayClubName(inspectClub, true, lang)}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/70">
                  {inspectClub.historySummary}
                </p>
              </div>

              {/* Recent League Rank Curve (Screenshot 14) */}
              {rankPolyPoints.length > 0 && (
                <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-2">
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />{' '}
                    {tL(lang, '近年联赛排名走势', 'Recent League Finishes')}
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                    <svg viewBox="0 0 320 110" className="w-full h-32">
                      <defs>
                        <linearGradient id="fmRankArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f97316" stopOpacity="0.28" />
                          <stop offset="100%" stopColor="#f97316" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      {[1, 10, 20].map((r) => {
                        const gy = 14 + ((r - 1) / 19) * 68;
                        return (
                          <g key={r}>
                            <line
                              x1="22"
                              y1={gy}
                              x2="306"
                              y2={gy}
                              stroke="rgba(148,163,184,0.16)"
                              strokeWidth="0.7"
                            />
                            <text
                              x="4"
                              y={gy + 2.5}
                              fontSize="6"
                              fill="currentColor"
                              className="text-slate-400"
                            >
                              #{r}
                            </text>
                          </g>
                        );
                      })}
                      {rankPolyPoints.length > 1 && (
                        <polygon
                          fill="url(#fmRankArea)"
                          points={`${rankPolyPoints[0].x},86 ${rankPolylineStr} ${rankPolyPoints[rankPolyPoints.length - 1].x},86`}
                        />
                      )}
                      <polyline
                        fill="none"
                        stroke="#f97316"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={rankPolylineStr}
                      />
                      {rankPolyPoints.map((pt, i) => (
                        <g key={i}>
                          <circle cx={pt.x} cy={pt.y} r="3.4" fill="#f97316" stroke="#fff" strokeWidth="1" />
                          <text
                            x={pt.x}
                            y={pt.y - 6}
                            textAnchor="middle"
                            fontSize="7.5"
                            fontWeight="bold"
                            fill="currentColor"
                            className="text-slate-100"
                          >
                            {pt.rank}
                          </text>
                          <text
                            x={pt.x}
                            y="102"
                            textAnchor="middle"
                            fontSize="6.5"
                            fill="currentColor"
                            className="text-slate-400"
                          >
                            {pt.seasonLabel}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                </div>
              )}

              {/* Past Managers Win-Rate List (Screenshot 14) */}
              <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-sm font-bold text-white">{tL(lang, '历任主教练', 'Manager History')}</span>
                  <span className="text-slate-400">{tL(lang, '胜率(胜/平/负) · 在任时长', 'Win% (W/D/L) · Tenure')}</span>
                </div>
                <div className="divide-y divide-slate-800/70">
                  {inspectClub.id === userClub.id ? (
                    <div className="py-2.5 flex items-center justify-between text-xs bg-emerald-500/10 px-2 rounded-lg">
                      <div>
                        <div className="font-black text-emerald-300">
                          {displayManagerName(m.name)}{tL(lang, '（现任）', ' (Current)')}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {tL(lang, '胜率', 'Win%')} {m.matchesManaged > 0 ? ((m.wins / m.matchesManaged) * 100).toFixed(1) : '0.0'}% (
                          <span className="text-rose-400">{m.wins}</span>/
                          <span className="text-emerald-400">{m.draws}</span>/
                          <span className="text-sky-400">{m.losses}</span>)
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-white">{tL(lang, '现役任期', 'Current Spell')}</div>
                        <div className="text-[10px] text-slate-400">{state.season}.07~</div>
                      </div>
                    </div>
                  ) : (
                    inspectClub.aiManager && (
                      <div className="py-2.5 flex items-center justify-between text-xs bg-sky-500/10 px-2 rounded-lg">
                        <div>
                          <div className="font-black text-sky-300">
                            {inspectClub.aiManager.isVacant
                              ? tL(lang, '帅位空缺，临时主帅代理', 'Caretaker manager in charge')
                              : `${displayStaffName(inspectClub.aiManager, lang)}${tL(lang, '（现任主帅）', ' (Manager)')}`}
                          </div>
                          <div className="text-[11px] text-slate-300">
                            {displayCountry(inspectClub.aiManager.nationality, lang)} ·{' '}
                            {tL(lang, '帅位稳固度', 'Job Security')} {inspectClub.aiManager.jobSecurity}%
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-white">
                            {tL(lang, '上任', 'Hired')} {inspectClub.aiManager.hiredDate}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {tL(lang, '董事会执教考评中', 'Under board review')}
                          </div>
                        </div>
                      </div>
                    )
                  )}
                  {inspectClub.chairman && (
                    <div className="py-2 flex items-center justify-between text-xs px-1">
                      <div className="font-bold text-amber-200">
                        {displayStaffName(inspectClub.chairman, lang)}
                        {tL(lang, '（主席）', ' (Chairman)')}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {inspectClub.chairman.nationality
                          ? displayCountry(inspectClub.chairman.nationality, lang)
                          : ''}
                      </div>
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 px-1">
                    {inspectClub.historyAnchored
                      ? tL(lang, '荣誉与历任主帅为真实历史档案', 'Honours and past managers from real club history')
                      : tL(lang, '俱乐部档案为游戏世界生成记录', 'Club archive generated for this game world')}
                  </div>
                  {(inspectClub.pastManagers ?? []).map((pm, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between text-xs px-1">
                      <div>
                        <div className="font-bold text-white">{displayText(pm.name)}</div>
                        <div className="text-[11px] text-slate-400">
                          {tL(lang, '胜率', 'Win%')} {pm.winRate}% (<span className="text-rose-400">{pm.won}</span>/
                          <span className="text-emerald-400">{pm.drawn}</span>/
                          <span className="text-sky-400">{pm.lost}</span>)
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-slate-200">{pm.durationLabel}</div>
                        <div className="text-[10px] text-slate-500">{pm.periodLabel}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Trophy Showcase Hall (Screenshot 12 style + Nano Banana trophy-cabinet.jpg) */}
          {dossierSection === 'trophies' && (
            <div className="space-y-4">
              <div className="fm-preserve-dark relative h-28 rounded-2xl overflow-hidden border border-amber-500/40 bg-slate-950">
                <img
                  src={assetUrl('/assets/trophy-cabinet.jpg')}
                  alt="Trophy Cabinet"
                  className="w-full h-full object-cover opacity-50"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent flex items-end p-3.5">
                  <div className="flex items-center gap-2">
                    <ClubBadge club={inspectClub} size="sm" />
                    <div>
                      <div className="text-sm font-black text-white">
                        {tL(
                          lang,
                          `${inspectClub.name} 荣誉陈列室`,
                          `${displayClubName(inspectClub, false, lang)} Trophy Room`
                        )}
                      </div>
                      <div className="text-[11px] text-amber-300">
                        {tL(lang, '重大历史荣誉奖杯殿堂', 'Major Historical Honours')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {(inspectClub.trophiesList ?? []).length === 0 ? (
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
                  {tL(
                    lang,
                    '暂无历史顶级桂冠记录，等待你率队捧起首座重大冠军奖杯！',
                    'No major trophies on record yet — lead the club to its first silverware!'
                  )}
                </div>
              ) : (
                (inspectClub.trophiesList ?? []).map((grp, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3"
                  >
                    <div className="text-sm font-black text-white flex items-center justify-between">
                      <span>{displayLeague(grp.competitionName, lang)}</span>
                      <span className="text-amber-400">
                        {tL(lang, `${grp.totalCount ?? grp.years.length} 个`, `${grp.totalCount ?? grp.years.length}×`)}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                      {grp.years.slice(0, 15).map((yr, i) => (
                        <div
                          key={i}
                          className="flex flex-col items-center p-2 rounded-xl bg-slate-950/60 border border-amber-500/20"
                        >
                          <Trophy className="w-7 h-7 text-amber-400 drop-shadow" />
                          <span className="text-[10px] font-bold text-slate-300 mt-1">{yr}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Transfer Records with Multi-Year & Winter/Summer Window Filter */}
          {dossierSection === 'transfers' && (
            <div className="bg-slate-900/85 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm font-bold text-white">
                    {displayClubName(inspectClub, false, lang)} · {tL(lang, '历届转会窗流水', 'Transfer History')}
                  </span>
                  <div className="flex gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-[11px]">
                    <button
                      onClick={() => setTransferFilter('in')}
                      className={`px-2.5 py-1 rounded font-bold ${
                        transferFilter === 'in' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      {tL(lang, '转入', 'In')}
                    </button>
                    <button
                      onClick={() => setTransferFilter('out')}
                      className={`px-2.5 py-1 rounded font-bold ${
                        transferFilter === 'out' ? 'bg-sky-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      {tL(lang, '转出', 'Out')}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                  <div className="flex gap-1 overflow-x-auto">
                    <button
                      onClick={() => setTransferYearFilter('ALL')}
                      className={`px-2 py-1 rounded-md font-semibold ${
                        transferYearFilter === 'ALL' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {tL(lang, '全部年份', 'All Years')}
                    </button>
                    {availableTransferYears.map((yr) => (
                      <button
                        key={yr}
                        onClick={() => setTransferYearFilter(yr)}
                        className={`px-2 py-1 rounded-md font-semibold shrink-0 ${
                          transferYearFilter === yr ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {tL(lang, `${yr}赛季`, `${yr}`)}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                    {(['ALL', '夏窗', '冬窗'] as const).map((w) => (
                      <button
                        key={w}
                        onClick={() => setTransferWindowFilter(w)}
                        className={`px-2 py-0.5 rounded font-bold ${
                          transferWindowFilter === w ? 'bg-indigo-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        {w === 'ALL'
                          ? tL(lang, '全窗', 'All')
                          : w === '夏窗'
                            ? tL(lang, '夏窗', 'Summer')
                            : tL(lang, '冬窗', 'Winter')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {filteredTransfers.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {tL(
                    lang,
                    '该年份/转会窗暂无匹配的转入或转出记录。',
                    'No matching transfer records for this year or window.'
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {filteredTransfers.map((tr) => (
                    <div key={tr.id} className="px-4 py-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-white">{displayPlayerName({ name: tr.playerName }, lang)}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {tL(lang, `${tr.age}岁`, `${tr.age}yo`)} / {tr.posLabel} / {displayCountry(tr.nationality, lang)} ·{' '}
                          {displayTransferWindow(tr.windowLabel)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-emerald-300 font-semibold">
                          {displayClubString(tr.otherClubName, lang)}
                        </div>
                        <div className="font-black text-amber-300">{displayFeeText(tr.feeText)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. 3D Stadium & Facilities */}
      {subTab === 'stadium' && (
        <div className="space-y-4">
          <Stadium3D club={userClub} />
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex items-center justify-between text-xs">
            <span className="text-slate-400">{tL(lang, '俱乐部现金余额', 'Club Balance')}</span>
            <span className="text-base font-black text-emerald-400">{formatMoney(userClub.balance)}</span>
          </div>

          {facilitiesMeta.map((fac) => {
            const level = userClub.facilities[fac.key];
            const cost = getFacilityUpgradeCost(level);
            const isMax = level >= 5;
            return (
              <div key={fac.key} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-sky-400" />
                    <span className="font-bold text-sm text-white">{fac.name}</span>
                  </div>
                  <span className="text-xs font-bold text-amber-400">Lv.{level} / 5</span>
                </div>
                <p className="text-xs text-slate-400">{fac.desc}</p>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <div
                      key={n}
                      className={`h-2 flex-1 rounded-full ${n <= level ? 'bg-emerald-500' : 'bg-slate-800'}`}
                    />
                  ))}
                </div>
                <button
                  disabled={isMax || userClub.balance < cost}
                  onClick={() => onUpgradeFacility(fac.key)}
                  className={`w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                    isMax
                      ? 'bg-slate-800 text-slate-500'
                      : userClub.balance < cost
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <ArrowUpCircle className="w-4 h-4" />
                  {isMax
                    ? tL(lang, '已达最高等级', 'Max Level Reached')
                    : tL(
                        lang,
                        `扩建升级至 Lv.${level + 1}（费用 ${formatMoney(cost)}）`,
                        `Upgrade to Lv.${level + 1} (${formatMoney(cost)})`
                      )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Expanded Manager RPG & Wealth Spending (Point 8!) */}
      {subTab === 'manager' && (
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-bold">
                    Lv.{m.level}
                  </span>
                  <span className="text-base font-black text-white">{displayManagerName(m.name)}</span>
                  <span className="text-xs text-emerald-400 font-semibold">{displayLicense(m.licenseLevel, lang)}</span>
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  {tL(
                    lang,
                    `声望 ${m.reputation} · ${m.matchesManaged}场 (${m.wins}胜 ${m.draws}平 ${m.losses}负) · 奖杯 ${m.trophies}座`,
                    `Rep ${m.reputation} · ${m.matchesManaged}P (${m.wins}W ${m.draws}D ${m.losses}L) · ${m.trophies} Trophies`
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400">{tL(lang, '个人净资产', 'Personal Wealth')}</div>
                <div className="text-base font-black text-amber-400">{formatMoney(m.personalWealth)}</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">{tL(lang, '执教周薪', 'Weekly Wage')}</span>
                <span className="font-bold text-white">{formatWage(m.weeklySalary)}</span>
              </div>
              <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">{tL(lang, '商业代言收入', 'Endorsements')}</span>
                <span className="font-bold text-emerald-400">+{formatWage(m.passiveIncome ?? 0)}</span>
              </div>
              <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">{tL(lang, '每周资产维护', 'Upkeep')}</span>
                <span className="font-bold text-rose-400">-{formatWage(m.weeklyExpenses ?? 0)}</span>
              </div>
            </div>

            <div className="bg-slate-950/70 rounded-xl p-2 border border-slate-800 space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>
                  {tL(
                    lang,
                    `主帅执教等级经验 (Lv.${m.level}/99 · 每5级+1天赋点)`,
                    `Manager XP (Lv.${m.level}/99 · +1 Skill Pt / 5 Lvs)`
                  )}
                </span>
                <span className="text-emerald-300 font-bold">
                  {m.level >= 99 ? tL(lang, '已满级 Lv.99', 'MAX Lv.99') : `${m.xp} / ${m.xpToNext} XP`}
                </span>
              </div>
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-amber-400"
                  style={{ width: `${m.level >= 99 ? 100 : Math.min(100, Math.round((m.xp / Math.max(1, m.xpToNext)) * 100))}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="font-bold text-slate-300">
                {tL(lang, '七维名帅执教属性 (上限 20)', 'Manager Attributes (Max 20)')}
              </span>
              <span className="text-amber-300 font-bold">
                {tL(lang, '可用天赋点：', 'Skill Points: ')}{m.skillPoints ?? 0}
              </span>
            </div>

            {(() => {
              const mgrAttrs: [keyof ManagerAttributes, string, number][] = [
                ['tactical', tL(lang, '战术', 'Tactical'), m.attributes.tactical],
                ['manManagement', tL(lang, '管理', 'Man Mgmt'), m.attributes.manManagement],
                ['negotiation', tL(lang, '谈判', 'Negotiate'), m.attributes.negotiation],
                ['youthAssessment', tL(lang, '青训', 'Youth'), m.attributes.youthAssessment],
                ['fitnessCoaching', tL(lang, '体能', 'Fitness'), m.attributes.fitnessCoaching],
                ['mediaHandling', tL(lang, '公关', 'Media'), m.attributes.mediaHandling ?? 10],
                ['financialAcumen', tL(lang, '财务', 'Finance'), m.attributes.financialAcumen ?? 10]
              ];
              const cx = 60;
              const cy = 56;
              const maxR = 36;
              const polyStr = mgrAttrs
                .map(([, , val], i) => {
                  const a = (Math.PI * 2 * i) / mgrAttrs.length - Math.PI / 2;
                  const r = (Math.min(20, Math.max(1, val)) / 20) * maxR;
                  return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
                })
                .join(' ');
              return (
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row items-center gap-3">
                  <svg viewBox="0 0 120 112" className="w-32 h-28 shrink-0">
                    {[12, 24, 36].map((r) => (
                      <polygon
                        key={r}
                        points={mgrAttrs
                          .map((_, i) => {
                            const a = (Math.PI * 2 * i) / mgrAttrs.length - Math.PI / 2;
                            return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
                          })
                          .join(' ')}
                        fill="none"
                        stroke="rgba(148,163,184,0.22)"
                        strokeWidth="0.8"
                      />
                    ))}
                    <polygon
                      points={polyStr}
                      fill="rgba(16,185,129,0.28)"
                      stroke="#10b981"
                      strokeWidth="1.6"
                    />
                    {mgrAttrs.map(([k, label], i) => {
                      const a = (Math.PI * 2 * i) / mgrAttrs.length - Math.PI / 2;
                      const lx = cx + Math.cos(a) * 46;
                      const ly = cy + Math.sin(a) * 46;
                      return (
                        <text
                          key={k}
                          x={lx}
                          y={ly}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize="6.5"
                          fontWeight="600"
                          fill="currentColor"
                          className="text-slate-300"
                        >
                          {label}
                        </text>
                      );
                    })}
                  </svg>
                  <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                    {mgrAttrs.map(([k, label, val]) => (
                      <div key={k} className="flex items-center gap-2 text-[11px]">
                        <span className="w-14 text-slate-300 font-semibold shrink-0 truncate">{label}</span>
                        <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              val >= 15 ? 'bg-emerald-500' : val >= 11 ? 'bg-sky-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${Math.min(100, Math.round((val / 20) * 100))}%` }}
                          />
                        </div>
                        <span className="w-5 text-right font-black text-emerald-400 tabular-nums shrink-0">{val}</span>
                        {(m.skillPoints ?? 0) > 0 && val < 20 && (
                          <button
                            onClick={() => onInvestSkillPoint(k)}
                            className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black flex items-center gap-0.5 shrink-0"
                          >
                            <Plus className="w-2.5 h-2.5" />1
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {(m.awardsWon ?? []).length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5 space-y-1.5">
                <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" /> {tL(lang, '个人执教荣誉奖项', 'Manager Awards')} ({m.awardsWon!.length})
                </div>
                <div className="space-y-1">
                  {m.awardsWon!.map((aw, idx) => (
                    <div key={idx} className="text-[11px] flex items-center justify-between text-slate-200">
                      <span className="font-semibold">
                        🏅 {tL(lang, `${aw.awardName}（第 ${aw.rank} 名）`, `${aw.awardName} (#${aw.rank})`)}
                      </span>
                      <span className="text-[10px] text-slate-400">{aw.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                disabled={!nextLicense}
                onClick={onUpgradeLicense}
                className="py-2 px-3 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/40 text-indigo-200 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Award className="w-3.5 h-3.5" />
                {nextLicense
                  ? tL(
                      lang,
                      `考取${nextLicense.level} (${formatMoney(nextLicense.cost)})`,
                      `Study ${LICENSE_EN[nextLicense.level]?.label ?? nextLicense.level} (${formatMoney(nextLicense.cost)})`
                    )
                  : tL(lang, '已达欧足联Pro最高执照', 'UEFA Pro Licence Earned')}
              </button>
              <button
                onClick={onRequestPayRaise}
                className="py-2 px-3 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <UserCheck className="w-3.5 h-3.5" /> {tL(lang, '向董事会要求涨薪续约', 'Request New Contract')}
              </button>
            </div>
          </div>

          <ManagerReputationBoard state={state} onResolveSaleDemand={onResolveSaleDemand} />

          {/* 18-Item Categorized Personal Wealth Store */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-3">
            <button
              type="button"
              onClick={() => setPerksOpen((v) => !v)}
              aria-expanded={perksOpen}
              className="w-full text-sm font-bold text-white flex items-center justify-between gap-2 text-left"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />{' '}
                <span className="truncate">
                  {tL(lang, '个人资产投资与名帅品位养成', 'Courses, Entourage & Lifestyle')} ({m.ownedPerks.length}/{MANAGER_PERKS.length})
                </span>
              </span>
              <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400">
                {perksOpen ? tL(lang, '收起', 'Hide') : tL(lang, '展开', 'Show')}
                {perksOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>

            {perksOpen && (
            <>
            <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px]">
              {(['全部', '学习进修', '幕僚人脉', '豪宅名车', '慈善与商业'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setPerkCat(cat)}
                  className={`px-2.5 py-1 rounded-lg font-bold shrink-0 border ${
                    perkCat === cat
                      ? 'bg-amber-500 text-slate-950 border-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {cat === '全部'
                    ? tL(lang, '全部', 'All')
                    : lang === 'en'
                      ? PERK_CATEGORY_EN[cat] ?? cat
                      : cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredPerks.map((perk) => {
                const owned = m.ownedPerks.includes(perk.id);
                const pEn = lang === 'en' ? PERK_EN[perk.id] : undefined;
                return (
                  <div
                    key={perk.id}
                    className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                      owned ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-slate-800/50 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{pEn?.name ?? perk.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 shrink-0">
                        {lang === 'en' ? PERK_CATEGORY_EN[perk.category] ?? perk.category : perk.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{pEn?.desc ?? perk.description}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-emerald-400 font-semibold text-[11px]">{pEn?.effect ?? perk.effectText}</span>
                      <button
                        disabled={owned || m.personalWealth < perk.cost}
                        onClick={() => onBuyPerk(perk.id)}
                        className={`px-2.5 py-1 rounded-lg font-bold shrink-0 ${
                          owned
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : m.personalWealth < perk.cost
                              ? 'bg-slate-800 text-slate-500'
                              : 'bg-amber-500 text-slate-950'
                        }`}
                      >
                        {owned ? tL(lang, '已拥有', 'Owned') : formatMoney(perk.cost)}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            </>
            )}
          </div>

          {/* Career Milestones Hall */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <button
              type="button"
              onClick={() => setMilestonesOpen((v) => !v)}
              aria-expanded={milestonesOpen}
              className="w-full text-sm font-bold text-white flex items-center justify-between gap-2 text-left"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Crown className="w-4 h-4 text-amber-400 shrink-0" />{' '}
                <span className="truncate">
                  {tL(lang, '名帅终身成就殿堂', 'Manager Milestones')} ({unlockedSet.size}/{MANAGER_MILESTONES.length})
                </span>
              </span>
              <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400">
                {milestonesOpen ? tL(lang, '收起', 'Hide') : tL(lang, '展开', 'Show')}
                {milestonesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>
            {milestonesOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MANAGER_MILESTONES.map((ms) => {
                const done = unlockedSet.has(ms.id);
                const mEn = lang === 'en' ? MILESTONE_EN[ms.id] : undefined;
                const tierLabel = lang === 'en' ? MILESTONE_TIER_EN[ms.tier] ?? ms.tier : ms.tier;
                const catLabel = lang === 'en' ? MILESTONE_CAT_EN[ms.category] ?? ms.category : ms.category;
                const tierCls =
                  ms.tier === '传奇'
                    ? 'bg-purple-500/20 text-purple-300 border-purple-400/50'
                    : ms.tier === '金徽'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                      : ms.tier === '银徽'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                        : 'bg-orange-500/15 text-orange-300 border-orange-500/30';
                return (
                  <div
                    key={ms.id}
                    className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      done ? 'bg-amber-500/15 border-amber-400/50' : 'bg-slate-950/60 border-slate-800 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`font-bold flex items-center gap-1.5 flex-wrap ${done ? 'text-amber-300' : 'text-slate-300'}`}>
                        <span className={`text-[9px] px-1.5 py-0.2 rounded border ${tierCls}`}>{tierLabel}</span>
                        <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800/80 text-slate-400">{catLabel}</span>
                        <span>{done ? '🏆 ' : ''}{mEn?.title ?? ms.title}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{mEn?.desc ?? ms.desc}</div>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-400 shrink-0">{mEn?.reward ?? ms.rewardText}</span>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Job Market & IndexedDB Save Slots */}
      {subTab === 'jobs' && (
        <div className="space-y-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-3">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-sky-400" /> {tL(lang, '跳槽与名帅招聘市场', 'Job Market')}
            </div>

            {pendingJobs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-amber-300">
                  {tL(lang, '向您发出的限期面试邀请（30日有效）', 'Pending Interview Invitations (30d expiry)')}
                </div>
                {pendingJobs.map((job) => {
                  const daysLeft = Math.max(0, daysBetween(state.currentDate, job.expiresOnDate));
                  const jobClubName = displayClubString(job.clubName, lang);
                  const jobLeagueName = displayLeague(job.leagueName, lang);
                  return (
                    <div key={job.id} className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs space-y-2">
                      <div className="flex items-center justify-between font-bold text-white">
                        <button onClick={() => onSelectClub(job.clubId)} className="text-sky-300 hover:underline text-left">
                          {jobClubName} ({jobLeagueName})
                        </button>
                        <span className="text-amber-300">{formatWage(job.offeredSalary)}</span>
                      </div>
                      <p className="text-slate-300">{job.reason}</p>
                      <div className="text-[11px] text-amber-200 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />{' '}
                        {tL(
                          lang,
                          `截止日期 ${job.expiresOnDate}（剩余 ${daysLeft} 天回复）`,
                          `Expires ${job.expiresOnDate} (${daysLeft}d left)`
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          onClick={() => onOpenInterview(job.clubId, job.id)}
                          className="col-span-2 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
                        >
                          {tL(
                            lang,
                            `参加董事会终面并决定入职 ${job.clubName}`,
                            `Interview with ${jobClubName}`
                          )}
                        </button>
                        <button
                          onClick={() => onRejectJobOffer?.(job.id)}
                          className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold"
                        >
                          {tL(lang, '拒绝邀约', 'Decline')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {jobMarketClubs.map((c) => {
                const isVacant = Boolean(c.aiManager?.isVacant);
                const eligCheck = checkManagerEligibilityForClub(m, c);
                const eligible = eligCheck.eligible;
                const failDate = state.lastFailedJobDates?.[c.id];
                const coolingDays = failDate ? Math.max(0, 60 - daysBetween(failDate, state.currentDate)) : 0;
                const reqLabel =
                  c.reputation >= 85
                    ? tL(lang, `需Pro级照 · 声望≥${c.reputation}`, `UEFA Pro · Rep ≥${c.reputation}`)
                    : c.reputation >= 76
                      ? tL(
                          lang,
                          `需A级照+ · 声望≥${isVacant ? c.reputation - 2 : c.reputation}`,
                          `Nat. A+ · Rep ≥${isVacant ? c.reputation - 2 : c.reputation}`
                        )
                      : tL(
                          lang,
                          `需声望≥${Math.max(50, c.reputation - 5)}`,
                          `Rep ≥${Math.max(50, c.reputation - 5)}`
                        );
                return (
                  <div
                    key={c.id}
                    className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                      isVacant ? 'bg-amber-500/10 border-amber-500/40' : 'bg-slate-800/60 border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectClub(c.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      <ClubBadge club={c} size="xs" />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate flex items-center gap-1.5">
                          <span className="hover:underline">{displayClubName(c, false, lang)}</span>
                          {isVacant && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 border border-rose-500/40 shrink-0">
                              {tL(lang, '帅位空缺', 'Vacant')}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {state.leagues[c.leagueId] ? displayLeague(state.leagues[c.leagueId], lang) : ''} · {reqLabel} ·{' '}
                          {isVacant
                            ? tL(lang, '前任下课，急聘新帅', 'Seeking new manager')
                            : c.aiManager
                              ? tL(
                                  lang,
                                  `现任: ${c.aiManager.name} (稳固${c.aiManager.jobSecurity}%)`,
                                  `Boss: ${c.aiManager.name} (${c.aiManager.jobSecurity}% secure)`
                                )
                              : ''}
                        </div>
                      </div>
                    </button>
                    <button
                      disabled={!eligible || coolingDays > 0}
                      onClick={() => onOpenInterview(c.id)}
                      className={`px-3 py-1.5 rounded-lg font-bold shrink-0 ${
                        coolingDays > 0
                          ? 'bg-rose-950/60 text-rose-300 border border-rose-500/30'
                          : eligible
                            ? isVacant
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-sky-600 hover:bg-sky-500 text-white'
                            : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {coolingDays > 0
                        ? tL(lang, `冷却${coolingDays}天`, `Wait ${coolingDays}d`)
                        : eligible
                          ? isVacant
                            ? tL(lang, '急聘面试', 'Apply Now')
                            : tL(lang, '申请面试', 'Apply')
                          : c.reputation >= 85 && m.licenseLevel !== '欧足联Pro级'
                            ? tL(lang, '需Pro执照', 'Need Pro')
                            : tL(lang, '条件未达标', 'Ineligible')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <Save className="w-4 h-4 text-emerald-400" /> {tL(lang, '我的存档', 'Saved Games')}（{savedSlots.length}/{ALL_SAVE_SLOT_IDS.length}）
              </div>
              <button
                disabled={savedSlots.length >= ALL_SAVE_SLOT_IDS.length}
                onClick={async () => {
                  const used = new Set(savedSlots.map((s) => s.slotId));
                  const nextEmpty = ALL_SAVE_SLOT_IDS.find((id) => !used.has(id));
                  if (!nextEmpty) return;
                  await onSaveToSlot(nextEmpty);
                  setRefreshKey((k) => k + 1);
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold shrink-0"
              >
                {tL(lang, '+ 新建存档', '+ New Save')}
              </button>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-0.5">
              {savedSlots.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-800/40 border border-dashed border-slate-700 text-center text-xs text-slate-400">
                  {tL(
                    lang,
                    '暂无已保存存档，点击右上角「+ 新建存档」保存当前进度',
                    'No saved games yet. Tap "+ New Save" above to store your progress.'
                  )}
                </div>
              ) : (
                savedSlots.map((info) => {
                  const slotNum = info.slotId.replace('slot', '');
                  return (
                    <div key={info.slotId} className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {tL(
                            lang,
                            `存档 #${slotNum}：${info.clubName} (${info.season}赛季)`,
                            `Save #${slotNum}: ${displayClubString(info.clubName, lang)} (${info.season})`
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {displayManagerName(info.managerName)} · {tL(lang, '游戏', 'Date')} {info.currentDate} · {tL(lang, '保存于', 'Saved')}{' '}
                          <span className="text-emerald-300 font-semibold">
                            {info.savedAt ? formatSaveTimestamp(info.savedAt) : tL(lang, '未知时间', 'Unknown')}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={async () => {
                            await onSaveToSlot(info.slotId);
                            setRefreshKey((k) => k + 1);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                        >
                          {tL(lang, '覆盖', 'Overwrite')}
                        </button>
                        <button
                          onClick={() => onLoadFromSlot(info.slotId)}
                          className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold"
                        >
                          {tL(lang, '读取', 'Load')}
                        </button>
                        <button
                          onClick={async () => {
                            await deleteSaveSlot(info.slotId);
                            setRefreshKey((k) => k + 1);
                          }}
                          className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300"
                          aria-label={tL(lang, '删除存档', 'Delete save')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <button
            onClick={onExitToMenu}
            className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> {tL(lang, '返回主菜单（重新选队/开新档）', 'Return to Main Menu (New Career)')}
          </button>
        </div>
      )}
    </div>
  );
};
