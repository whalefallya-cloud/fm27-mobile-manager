import React, { useEffect, useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  loadUserPreferences,
  subscribeUserPreferences,
  updateUserPreferences,
  type LanguageCode
} from '../utils/userPreferences';
import {
  ArrowLeft,
  Award,
  Building2,
  ChevronRight,
  FolderOpen,
  Minus,
  Play,
  Plus,
  Settings,
  Shield,
  Sparkles,
  Trophy,
  UserCheck
} from 'lucide-react';
import { LEAGUE_CONFIGS } from '../data/worldGenerator';
import {
  COACHING_STYLE_PRESETS,
  computeInitialManagerProfileStats,
  LICENSE_ORDER,
  PLAYING_EXPERIENCE_PRESETS
} from '../engine/managerEngine';
import { formatMoney } from '../engine/utils';
import { formatSaveTimestamp, type SaveSlotSummary } from '../engine/saveStorage';
import type {
  CoachingStyleId,
  LicenseLevel,
  ManagerAttributes,
  ManagerCreationConfig,
  PlayingExperienceId,
  SandboxConfig
} from '../types/game';
import { ClubBadge, LeagueBadge } from './ClubBadge';

export type EntryScreenStage = 'cover' | 'menu' | 'coach' | 'club';

interface NewGameScreenProps {
  saves: SaveSlotSummary[];
  stage: EntryScreenStage;
  onChangeStage: (stage: EntryScreenStage) => void;
  onStartNewGame: (
    clubId: string,
    managerConfig: ManagerCreationConfig,
    sandboxConfig?: SandboxConfig
  ) => void;
  onLoadSlot: (slotId: string) => void;
  onOpenSettings: () => void;
}

const COUNTRIES = ['英格兰', '西班牙', '意大利', '德国', '法国', '荷兰', '葡萄牙'] as const;
const NATIONALITIES = ['中国', '英格兰', '西班牙', '德国', '法国', '意大利', '荷兰', '葡萄牙', '阿根廷', '巴西'];

const ATTR_LABELS: { key: keyof ManagerAttributes; label: string }[] = [
  { key: 'tactical', label: '战术造诣' },
  { key: 'manManagement', label: '球员管理' },
  { key: 'negotiation', label: '谈判口才' },
  { key: 'youthAssessment', label: '青训眼光' },
  { key: 'fitnessCoaching', label: '体能训练' },
  { key: 'mediaHandling', label: '媒体公关' },
  { key: 'financialAcumen', label: '财政商业' }
];

export const NewGameScreen: React.FC<NewGameScreenProps> = ({
  saves,
  stage,
  onChangeStage,
  onStartNewGame,
  onLoadSlot,
  onOpenSettings
}) => {
  const [lang, setLang] = useState<LanguageCode>(() => loadUserPreferences().language ?? 'zh');
  useEffect(
    () => subscribeUserPreferences((prefs) => setLang(prefs.language ?? 'zh')),
    []
  );
  const [managerName, setManagerName] = useState('林教练');
  const [ageInput, setAgeInput] = useState('34');
  const [nationality, setNationality] = useState('中国');
  const [licenseLevel, setLicenseLevel] = useState<LicenseLevel>('国家B级');
  const [playingExperience, setPlayingExperience] = useState<PlayingExperienceId>('pro_domestic');
  const [coachingStyle, setCoachingStyle] = useState<CoachingStyleId>('tactician');
  const [bonusAttributes, setBonusAttributes] = useState<Partial<ManagerAttributes>>({});

  const [country, setCountry] = useState<string>('英格兰');
  const [tier, setTier] = useState<1 | 2>(1);
  const [selectedClubId, setSelectedClubId] = useState<string>('arsenal');
  const [budgetMultiplier, setBudgetMultiplier] = useState<number>(1);
  const [marketDifficulty, setMarketDifficulty] = useState<'easy' | 'normal' | 'hardcore'>('normal');
  const [disablePAFog, setDisablePAFog] = useState<boolean>(false);

  const activeLeague = LEAGUE_CONFIGS.find((l) => l.country === country && l.tier === tier)!;
  const clubs = activeLeague.seeds;
  const selectedSeed = clubs.find((c) => c.id === selectedClubId) ?? clubs[0];

  const expPreset =
    PLAYING_EXPERIENCE_PRESETS.find((e) => e.id === playingExperience) ??
    PLAYING_EXPERIENCE_PRESETS[2];
  const spentBonus = Object.values(bonusAttributes).reduce((s, v) => s + (v ?? 0), 0);
  const remainingBonus = Math.max(0, expPreset.bonusPoints - spentBonus);

  const coachConfig: ManagerCreationConfig = useMemo(
    () => ({
      name: managerName.trim() || '林教练',
      age: Math.min(68, Math.max(24, parseInt(ageInput, 10) || 34)),
      nationality,
      licenseLevel,
      playingExperience,
      coachingStyle,
      bonusAttributes
    }),
    [managerName, ageInput, nationality, licenseLevel, playingExperience, coachingStyle, bonusAttributes]
  );

  const previewStats = useMemo(
    () => computeInitialManagerProfileStats(coachConfig, selectedSeed?.reputation ?? 80),
    [coachConfig, selectedSeed?.reputation]
  );

  const handleSelectExp = (id: PlayingExperienceId) => {
    setPlayingExperience(id);
    setBonusAttributes({});
  };

  const adjustBonusAttr = (key: keyof ManagerAttributes, delta: number) => {
    const cur = bonusAttributes[key] ?? 0;
    if (delta > 0 && remainingBonus <= 0) return;
    if (delta < 0 && cur <= 0) return;
    setBonusAttributes((prev) => ({ ...prev, [key]: Math.max(0, cur + delta) }));
  };

  const euroBadge = (comp?: 'ucl' | 'uel' | 'uecl') => {
    if (comp === 'ucl')
      return (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/25 text-indigo-300 border border-indigo-400/40">
          欧冠
        </span>
      );
    if (comp === 'uel')
      return (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/25 text-orange-300 border border-orange-400/40">
          欧联
        </span>
      );
    if (comp === 'uecl')
      return (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
          欧协联
        </span>
      );
    return null;
  };

  // Stage 0: Game Cover / Splash Screen (Req #8)
  if (stage === 'cover') {
    return (
      <div className="fm-preserve-dark min-h-screen bg-[#070b14] text-slate-100 flex flex-col justify-between relative overflow-hidden safe-bottom">
        <img
          src={assetUrl('/assets/stadium-hero.jpg')}
          alt="绿茵传奇足球经理 2027 封面"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-[#070b14]/70 to-[#070b14]/85" />

        <div className="relative z-10 px-4 pt-3 safe-modal-top flex items-center justify-between max-w-3xl w-full mx-auto">
          <div
            data-no-i18n="true"
            className="inline-flex items-center rounded-xl bg-slate-900/85 border border-white/15 p-1 backdrop-blur"
          >
            {(['zh', 'en'] as LanguageCode[]).map((code) => {
              const active = lang === code;
              return (
                <button
                  key={code}
                  onClick={() =>
                    updateUserPreferences({
                      language: code,
                      numberFormat: code === 'en' ? 'intl' : 'cn'
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                    active ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {code === 'zh' ? '中文' : 'EN (Beta)'}
                </button>
              );
            })}
          </div>
          <button
            onClick={onOpenSettings}
            className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 backdrop-blur"
          >
            <Settings className="w-4 h-4 text-emerald-400" /> 游戏设置
          </button>
        </div>

        <div className="relative z-10 px-5 max-w-2xl w-full mx-auto text-center space-y-6 my-auto">
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white drop-shadow-lg leading-tight">
            绿茵传奇足球经理
            <span className="block text-emerald-400 mt-1">欧洲足坛 2027</span>
          </h1>

          <div className="pt-2 max-w-sm mx-auto">
            <button
              onClick={() => onChangeStage('menu')}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-base shadow-xl shadow-emerald-600/30 flex items-center justify-center gap-2 transition transform active:scale-[0.98]"
            >
              <Play className="w-5 h-5 fill-slate-950" /> 确认进入游戏
            </button>
          </div>
        </div>

        <div className="relative z-10 h-4" />
      </div>
    );
  }

  // Stage 1: Load Save vs New Game Menu
  if (stage === 'menu') {
    return (
      <div className="min-h-screen bg-[#0b111e] text-slate-100 flex flex-col safe-bottom">
        <div className="px-4 pb-3 safe-modal-top bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <button
            onClick={() => onChangeStage('cover')}
            className="min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> 返回封面
          </button>
          <span className="text-sm font-black text-white">主控大厅 · 存档与新生涯</span>
          <button
            onClick={onOpenSettings}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 text-slate-200"
            aria-label="设置"
          >
            <Settings className="w-4 h-4 text-emerald-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-5">
          <button
            onClick={() => onChangeStage('coach')}
            className="w-full p-5 rounded-2xl bg-gradient-to-r from-emerald-600/25 via-teal-600/20 to-slate-900 border border-emerald-400/50 hover:border-emerald-300 text-left flex items-center justify-between gap-4 shadow-lg transition"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-300">
                <Sparkles className="w-4 h-4" /> NEW CAREER
              </div>
              <div className="text-lg font-black text-white">开始全新执教生涯</div>
              <div className="text-xs text-slate-300">
                先设定主教练背景（教练证等级、球员履历、战术流派与加点），再挑选中意球队上任
              </div>
            </div>
            <ChevronRight className="w-6 h-6 text-emerald-400 shrink-0" />
          </button>

          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-amber-400" /> 读取本地存档（支持 20 槽位）
              </span>
              <span className="text-[11px] text-slate-400">{saves.length} / 20 个已用槽位</span>
            </div>
            {saves.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                暂无本地执教存档，请点击上方「开始全新执教生涯」创建您的第一份经理履历！
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[55vh] overflow-y-auto pr-1">
                {saves.map((s) => (
                  <button
                    key={s.slotId}
                    onClick={() => onLoadSlot(s.slotId)}
                    className="text-left p-3.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 hover:border-emerald-500/60 transition flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">{s.clubName}</div>
                      <div className="text-xs text-slate-300 mt-0.5 truncate">
                        主帅 {s.managerName} · 第 {s.season} 赛季 ({s.currentDate})
                      </div>
                      <div className="text-[11px] text-emerald-400 mt-0.5">
                        保存于 {formatSaveTimestamp(s.savedAt)}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Stage 2: FM27 Coach Creation Stage
  if (stage === 'coach') {
    return (
      <div className="min-h-screen bg-[#0b111e] text-slate-100 flex flex-col safe-bottom">
        <div className="px-4 pb-3 safe-modal-top bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
          <button
            onClick={() => onChangeStage('menu')}
            className="min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> 返回大厅
          </button>
          <span className="text-sm font-black text-white">步骤 1/2 · 创建主教练档案</span>
          <button
            onClick={onOpenSettings}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 text-slate-200"
            aria-label="设置"
          >
            <Settings className="w-4 h-4 text-emerald-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
          {/* Basic Profile */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-emerald-400 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" /> 主教练基础身份
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">教练姓名</span>
                <input
                  type="text"
                  value={managerName}
                  maxLength={16}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="w-full bg-transparent text-white font-bold outline-none"
                  placeholder="请输入姓名"
                />
              </label>
              <label className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">国籍</span>
                <select
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  className="w-full bg-slate-950 text-white font-bold outline-none"
                >
                  {NATIONALITIES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">年龄（24 - 68岁）</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value.replace(/[^\d]/g, '').slice(0, 2))}
                  className="w-full bg-transparent text-white font-bold outline-none"
                />
              </label>
            </div>
          </div>

          {/* Coaching Badge Level */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
              <Award className="w-4 h-4" /> 执教证书等级（直接决定初始能力基础盘）
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {LICENSE_ORDER.map((lic) => {
                const active = licenseLevel === lic.level;
                return (
                  <button
                    key={lic.level}
                    onClick={() => setLicenseLevel(lic.level)}
                    className={`p-3 rounded-xl border text-left transition ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-400 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-black">
                      <span>{lic.level}</span>
                      <span className="text-emerald-400">全属性基底 {lic.baseAttr}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">{lic.summary}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Past Playing Experience */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-black text-sky-300 flex items-center gap-1.5">
              <Trophy className="w-4 h-4" /> 过往球员时代履历（影响初始声望与自由属性点）
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PLAYING_EXPERIENCE_PRESETS.map((exp) => {
                const active = playingExperience === exp.id;
                return (
                  <button
                    key={exp.id}
                    onClick={() => handleSelectExp(exp.id)}
                    className={`p-3 rounded-xl border text-left transition ${
                      active
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-black">
                      <span>{exp.label}</span>
                      <span className="text-amber-300">
                        声望 {exp.repDelta >= 0 ? `+${exp.repDelta}` : exp.repDelta} · 天赋 +{exp.bonusPoints}点
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">{exp.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Coaching Style + Live Attribute Allocation */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-purple-300">执教流派专精与属性微调</div>
            <div className="grid grid-cols-2 gap-2">
              {COACHING_STYLE_PRESETS.map((st) => {
                const active = coachingStyle === st.id;
                return (
                  <button
                    key={st.id}
                    onClick={() => setCoachingStyle(st.id)}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      active
                        ? 'bg-purple-500/15 border-purple-400 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="text-xs font-black">{st.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{st.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200">自由属性点分配（上限 20）</span>
                <span className="font-black text-emerald-400">剩余可用点数：{remainingBonus}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ATTR_LABELS.map(({ key, label }) => {
                  const val = previewStats.attributes[key];
                  const added = bonusAttributes[key] ?? 0;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs"
                    >
                      <span className="text-slate-300 font-semibold">{label}</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => adjustBonusAttr(key, -1)}
                          disabled={added <= 0}
                          className="w-7 h-7 rounded-lg bg-slate-800 disabled:opacity-30 flex items-center justify-center text-slate-200"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-black text-emerald-400">{val}</span>
                        <button
                          onClick={() => adjustBonusAttr(key, 1)}
                          disabled={remainingBonus <= 0 || val >= 20}
                          className="w-7 h-7 rounded-lg bg-emerald-600/30 border border-emerald-500/40 disabled:opacity-30 flex items-center justify-center text-emerald-300"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            onClick={() => onChangeStage('club')}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm shadow-lg flex items-center justify-center gap-2"
          >
            <span>下一步：挑选执教俱乐部（14大联赛 272队）</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // Stage 3: Club Selection Stage
  return (
    <div className="min-h-screen bg-[#0b111e] text-slate-100 flex flex-col safe-bottom">
      <div className="px-4 pb-3 safe-modal-top bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
        <button
          onClick={() => onChangeStage('coach')}
          className="min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300 flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" /> 返回改教练
        </button>
        <span className="text-sm font-black text-white">步骤 2/2 · 选择俱乐部</span>
        <button
          onClick={onOpenSettings}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 text-slate-200"
          aria-label="设置"
        >
          <Settings className="w-4 h-4 text-emerald-400" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
        <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" /> 选择联赛与执教俱乐部（14大联赛共272队）
            </div>
            <div className="text-[11px] text-emerald-300 font-bold">
              {coachConfig.name} · {licenseLevel} · 预计初始声望 {previewStats.reputation}
            </div>
          </div>

          {/* 7 Countries Selector */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {COUNTRIES.map((c) => (
              <button
                key={c}
                onClick={() => {
                  setCountry(c);
                  const lg = LEAGUE_CONFIGS.find((l) => l.country === c && l.tier === tier)!;
                  setSelectedClubId(lg.seeds[0].id);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition ${
                  country === c
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {/* Tier 1 / Tier 2 Switch */}
          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
            {(() => {
              const t1Lg = LEAGUE_CONFIGS.find((l) => l.country === country && l.tier === 1);
              const t2Lg = LEAGUE_CONFIGS.find((l) => l.country === country && l.tier === 2);
              return (
                <>
                  <button
                    onClick={() => {
                      setTier(1);
                      if (t1Lg) setSelectedClubId(t1Lg.seeds[0].id);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      tier === 1 ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LeagueBadge leagueId={t1Lg?.id} size="xs" />
                    <span>{t1Lg?.name}（顶级）</span>
                  </button>
                  <button
                    onClick={() => {
                      setTier(2);
                      if (t2Lg) setSelectedClubId(t2Lg.seeds[0].id);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      tier === 2 ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LeagueBadge leagueId={t2Lg?.id} size="xs" />
                    <span>{t2Lg?.name}（二级）</span>
                  </button>
                </>
              );
            })()}
          </div>

          {/* Club Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[42vh] overflow-y-auto pr-1">
            {clubs.map((c) => {
              const selected = selectedSeed.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedClubId(c.id)}
                  className={`p-2.5 rounded-xl border text-left transition flex items-center gap-3 ${
                    selected
                      ? 'bg-emerald-500/15 border-emerald-400 shadow-lg'
                      : 'bg-slate-800/50 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <ClubBadge club={c} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-bold text-sm text-white truncate flex items-center gap-1.5">
                        {c.name}
                        {euroBadge(c.europeanComp)}
                      </span>
                      <span className="text-[11px] font-bold text-amber-400 shrink-0">
                        声望 {c.reputation}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {c.stadiumName} · {c.stadiumCapacity.toLocaleString('zh-CN')}人
                    </div>
                    <div className="text-[10px] text-emerald-400 font-semibold mt-0.5">
                      转会预算 {formatMoney(c.transferBudget)} · 建队 {c.foundedYear}年
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Club Spotlight */}
          {selectedSeed && (
            <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
              <div className="font-bold text-white flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                {selectedSeed.name} 俱乐部简介（{selectedSeed.city} · 建于{selectedSeed.foundedYear}年）
              </div>
              <p className="text-slate-400 leading-relaxed">{selectedSeed.historySummary}</p>
            </div>
          )}

          {/* Sandbox / Difficulty Modifiers */}
          <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2.5 text-xs">
            <div className="font-bold text-emerald-300">开档环境偏好设置</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <div className="text-[10px] text-slate-400 mb-1">俱乐部起始资金</div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    [0.5, '0.5x 严苛'],
                    [1, '1x 标准'],
                    [2, '2x 充裕']
                  ].map(([m, lbl]) => (
                    <button
                      key={lbl}
                      onClick={() => setBudgetMultiplier(m as number)}
                      className={`py-1.5 rounded-lg border text-[10px] font-bold ${
                        budgetMultiplier === m
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-400 mb-1">转会市场谈判难度</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['easy', '友好'],
                      ['normal', '写实'],
                      ['hardcore', '强硬']
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      onClick={() => setMarketDifficulty(id)}
                      className={`py-1.5 rounded-lg border text-[10px] font-bold ${
                        marketDifficulty === id
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-400 mb-1">球探潜力保密深度</div>
                <button
                  onClick={() => setDisablePAFog((v) => !v)}
                  className={`w-full py-1.5 rounded-lg border text-[10px] font-bold ${
                    disablePAFog
                      ? 'bg-amber-600 border-amber-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {disablePAFog ? '直接展示全部潜力' : '按真实球探体系逐步考察 (推荐)'}
                </button>
              </div>
            </div>
          </div>

          <button
            onClick={() =>
              onStartNewGame(selectedSeed.id, coachConfig, {
                budgetMultiplier,
                marketDifficulty,
                disablePAFog
              })
            }
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-base shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2"
          >
            <Shield className="w-5 h-5" /> 签约执教 {selectedSeed.name}，开启主帅生涯
          </button>
        </div>
      </div>
    </div>
  );
};
