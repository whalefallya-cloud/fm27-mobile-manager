import React, { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Download,
  Eye,
  Globe,
  Hand,
  Monitor,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Upload,
  Wrench,
  X
} from 'lucide-react';
import type { GameState } from '../types/game';
import { exportSaveToJson, getActiveSlotId, importSaveFromJson } from '../engine/saveStorage';
import { exportDebugBundle } from '../engine/rng';
import { pushBackHandler, type DisplaySettings } from '../utils/nativeDisplay';
import { useLang, tL } from '../i18n';
import { InGameEditorModal } from './InGameEditorModal';
import { FacepackSettingsCard } from './FacepackSettingsCard';
import { OtaUpdateSettingsCard } from './OtaUpdateSettingsCard';
import { playNotify, refreshSoundVolume, unlockSound } from '../utils/sound';
import {
  loadUserPreferences,
  updateUserPreferences,
  type AccentTheme,
  type AttrColorMode,
  type CAPAVisibilityMode,
  type CurrencyCode,
  type DensityMode,
  type FontScaleMode,
  type NameMode,
  type NumberFormatMode,
  type ThemeMode,
  type UserPreferences
} from '../utils/userPreferences';

interface GameSettingsModalProps {
  settings: DisplaySettings;
  onUpdateSettings: (next: DisplaySettings) => void;
  clubColors?: { primary?: string; secondary?: string };
  gameState?: GameState | null;
  onCommitState?: (
    mutator: (draft: GameState) => { ok?: boolean; message?: string } | void,
    toastMsg: string
  ) => void;
  onPreferencesChange?: (prefs: UserPreferences) => void;
  onOpenGuide?: () => void;
  onReturnToMenu?: () => void;
  onClose: () => void;
}

export const GameSettingsModal: React.FC<GameSettingsModalProps> = ({
  settings,
  onUpdateSettings,
  clubColors,
  gameState,
  onCommitState,
  onPreferencesChange,
  onOpenGuide,
  onReturnToMenu,
  onClose
}) => {
  const lang = useLang();
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(
    () =>
      pushBackHandler(() => {
        if (editorOpen) {
          setEditorOpen(false);
          return true;
        }
        onClose();
        return true;
      }),
    [editorOpen, onClose]
  );

  const [prefs, setPrefs] = useState<UserPreferences>(() => loadUserPreferences());

  const patchPrefs = (patch: Partial<UserPreferences>) => {
    const next = updateUserPreferences(patch, clubColors);
    setPrefs(next);
    onPreferencesChange?.(next);
    if (typeof patch.fullscreen === 'boolean') {
      onUpdateSettings({ ...settings, fullscreen: patch.fullscreen });
    }
  };

  const themeOptions: { id: ThemeMode; label: string; desc: string }[] = [
    { id: 'light', label: tL(lang, '浅色模式 (日间)', 'Light Mode'), desc: tL(lang, '明亮高对比白底护眼办公/室外阅读', 'Bright high-contrast daytime theme') },
    { id: 'dark', label: tL(lang, '深色模式 (夜场)', 'Dark Mode'), desc: tL(lang, '经典战术板深夜低蓝光配色', 'Classic low-glare tactical dark theme') },
    { id: 'oled', label: tL(lang, 'OLED 纯黑', 'OLED Black'), desc: tL(lang, '极致暗黑省电与纯粹聚焦对比', 'True black high-contrast surface') },
    { id: 'system', label: tL(lang, '跟随系统', 'System'), desc: tL(lang, '随手机/电脑昼夜模式自动切换', 'Follows device light/dark mode') }
  ];

  const accentOptions: { id: AccentTheme; label: string; dot: string }[] = [
    { id: 'emerald', label: tL(lang, '翡翠绿茵', 'Pitch Emerald'), dot: '#10b981' },
    { id: 'sky', label: tL(lang, '欧冠深空蓝', 'UCL Sky'), dot: '#0ea5e9' },
    { id: 'amber', label: tL(lang, '冠军荣耀金', 'Trophy Gold'), dot: '#f59e0b' },
    { id: 'rose', label: tL(lang, '红魔炙焰红', 'Crimson Red'), dot: '#f43f5e' },
    { id: 'violet', label: tL(lang, '战术紫罗兰', 'Tactical Violet'), dot: '#8b5cf6' },
    { id: 'club', label: tL(lang, '跟随主队配色', 'Club Colors'), dot: clubColors?.primary ?? '#10b981' }
  ];

  return (
    <div className="fixed inset-0 z-[85] bg-[#070b14]/95 backdrop-blur-md flex flex-col overflow-hidden">
      <div className="bg-slate-950 border-b border-slate-800 px-4 pb-3 safe-modal-top shrink-0">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-emerald-400">PREFERENCES</div>
            <h2 className="text-lg font-black text-white">{tL(lang, '主题外观、显示与赛程设置', 'Language, Theme & Settings')}</h2>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10"
            aria-label={tL(lang, '关闭设置', 'Close Settings')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 max-w-xl w-full mx-auto space-y-4">
        {/* 0. Language Selector (Bilingual zh / en) */}
        <div className="bg-slate-900/90 border border-emerald-500/35 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Globe className="w-4 h-4 text-emerald-400" />
            <span>Language / 界面语言</span>
          </div>
          <div className="grid grid-cols-2 gap-2" data-no-i18n="true">
            {([
              { id: 'zh' as const, label: '简体中文', desc: '完整原版中文界面与赛事解说' },
              { id: 'en' as const, label: 'English', desc: 'Native bilingual UI, Clubs & Players' }
            ]).map((opt) => {
              const active = (prefs.language ?? 'zh') === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() =>
                    patchPrefs({
                      language: opt.id,
                      numberFormat: opt.id === 'en' ? 'intl' : 'cn'
                    })
                  }
                  className={`p-2.5 rounded-xl border text-left transition ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                      : 'bg-slate-950/70 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black">{opt.label}</span>
                    {active && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-[10px] opacity-80 mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Built-in Real-Time In-Game Editor */}
        <div className="bg-slate-900/90 border border-amber-500/35 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-black text-amber-300">
              <Wrench className="w-4 h-4 text-amber-400" />
              <span>{tL(lang, '内置实时游戏编辑器（自定义数值修改器）', 'Built-in Live Editor')}</span>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {tL(
              lang,
              '可随时自定义修改全库任意球员的 CA/PA、25 项细分属性、年龄、身价周薪、球探探索度、转会归属，以及俱乐部预算声望与主帅档案，保存即刻生效。',
              "Edit any player's CA/PA, 25 attributes, age, value, wage, scouting progress, club transfer, plus club finances and manager profile in real time."
            )}
          </p>
          {gameState && onCommitState ? (
            <button
              onClick={() => setEditorOpen(true)}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow"
            >
              <Wrench className="w-4 h-4" /> {tL(lang, '打开内置实时编辑器', 'Open Live Editor')}
            </button>
          ) : (
            <div className="text-[11px] text-slate-400 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2">
              {tL(lang, '载入或开启执教存档后，即可在设置中启用实时编辑器。', 'Load or start a career save to unlock the live editor.')}
            </div>
          )}
        </div>

        {/* 1. Theme Skin & Visual Customization */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Sun className="w-4 h-4 text-amber-400" />
            <span>{tL(lang, '1. 主题皮肤（浅色/深色/纯黑）与俱乐部主色调', '1. Theme Mode & Accent Color')}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {themeOptions.map((t) => {
              const active = prefs.theme === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => patchPrefs({ theme: t.id })}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                      : 'bg-slate-950/70 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black">{t.label}</span>
                    {active && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-[10px] opacity-80 mt-0.5">{t.desc}</div>
                </button>
              );
            })}
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300 mb-2">
              <Palette className="w-3.5 h-3.5 text-emerald-400" />
              <span>{tL(lang, '全局交互强调色皮肤', 'Accent Color')}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {accentOptions.map((ac) => {
                const active = prefs.accentTheme === ac.id;
                return (
                  <button
                    key={ac.id}
                    onClick={() => patchPrefs({ accentTheme: ac.id })}
                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-400 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                      style={{ backgroundColor: ac.dot }}
                    />
                    <span className="truncate">{ac.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">{tL(lang, '字体比例', 'Font Scale')}</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['compact', tL(lang, '紧凑', 'Small')],
                    ['standard', tL(lang, '标准', 'Normal')],
                    ['large', tL(lang, '大字', 'Large')]
                  ] as [FontScaleMode, string][]
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    onClick={() => patchPrefs({ fontScale: id })}
                    className={`py-1.5 rounded-lg border text-[11px] font-bold ${
                      prefs.fontScale === id
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">{tL(lang, '信息密度', 'Layout Density')}</div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['compact', tL(lang, '紧凑清单', 'Compact')],
                    ['comfortable', tL(lang, '舒展间距', 'Spacious')]
                  ] as [DensityMode, string][]
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    onClick={() => patchPrefs({ density: id })}
                    className={`py-1.5 rounded-lg border text-[11px] font-bold ${
                      prefs.density === id
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Currency, Number Formatting & Attribute Readability */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Coins className="w-4 h-4 text-emerald-400" />
            <span>{tL(lang, '2. 币种单位、数字读写习惯与能力分级配色', '2. Currency, Numbers & Attribute Colors')}</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">{tL(lang, '显示币种', 'Currency')}</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['EUR', tL(lang, '€ 欧元', '€ EUR')],
                    ['GBP', tL(lang, '£ 英镑', '£ GBP')],
                    ['USD', tL(lang, '$ 美元', '$ USD')]
                  ] as [CurrencyCode, string][]
                ).map(([c, lbl]) => (
                  <button
                    key={c}
                    onClick={() => patchPrefs({ currency: c })}
                    className={`py-1.5 rounded-lg border text-[11px] font-bold ${
                      prefs.currency === c
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">{tL(lang, '金额缩写格式', 'Number Format')}</div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['cn', tL(lang, '中文亿/万', 'CN (亿/万)')],
                    ['intl', tL(lang, '国际 M / K', 'Intl M / K')]
                  ] as [NumberFormatMode, string][]
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    onClick={() => patchPrefs({ numberFormat: id })}
                    className={`py-1.5 rounded-lg border text-[11px] font-bold ${
                      prefs.numberFormat === id
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 mb-1.5">
              <Eye className="w-3.5 h-3.5 text-sky-400" />
              <span>{tL(lang, '球员能力属性配色方案', 'Attribute Color Palette')}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['standard', tL(lang, '现代绿蓝灰', 'Modern')],
                  ['fm_classic', tL(lang, '经典分级配色', 'Classic FM')],
                  ['colorblind', tL(lang, '色盲高对比', 'Colorblind')]
                ] as [AttrColorMode, string][]
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  onClick={() => patchPrefs({ attrColorMode: id })}
                  className={`py-1.5 rounded-lg border text-[11px] font-bold ${
                    prefs.attrColorMode === id
                      ? 'bg-sky-600 border-sky-400 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 mb-1.5">
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              <span>{tL(lang, '能力与潜力数值展示设置', 'CA / PA Visibility')}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['show', tL(lang, '常规展示 (受球探等级影响)', 'Standard')],
                  ['hide_pa', tL(lang, '仅隐藏潜力 PA', 'Hide PA')],
                  ['hide_all', tL(lang, '全隐 CA & PA', 'Hide Both')]
                ] as [CAPAVisibilityMode, string][]
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  onClick={() => patchPrefs({ caPaVisibility: id })}
                  className={`py-1.5 px-1 rounded-lg border text-[11px] font-bold ${
                    (prefs.caPaVisibility ?? 'hide_pa') === id
                      ? 'bg-amber-600 border-amber-400 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 mb-1.5">
              <Globe className="w-3.5 h-3.5 text-violet-400" />
              <span>{tL(lang, '球队 / 球员名称模式', 'Club & Player Name Mode')}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['real', tL(lang, '真实名称', 'Real Names')],
                  ['fictional', tL(lang, '虚构名称（规避版权）', 'Fictional Names')]
                ] as [NameMode, string][]
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  onClick={() => patchPrefs({ nameMode: id })}
                  className={`py-1.5 px-1 rounded-lg border text-[11px] font-bold ${
                    (prefs.nameMode ?? 'real') === id
                      ? 'bg-violet-600 border-violet-400 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 mt-1.5 leading-relaxed">
              {tL(
                lang,
                '虚构模式将俱乐部、联赛、球员姓名与队徽替换为生成的虚构版本，切换即时生效且可切回；仅为显示层替换。',
                'Fictional mode replaces club, league and player names and badges with generated versions. Applies instantly and can be switched back; display layer only.'
              )}
            </p>
          </div>

          <FacepackSettingsCard
            lang={lang}
            fictionalMode={(prefs.nameMode ?? 'real') === 'fictional'}
          />

          <OtaUpdateSettingsCard lang={lang} />

          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 mb-1.5">
              <span>{tL(lang, '声音（音效）', 'Sound (Effects)')}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const next = !(prefs.soundEnabled ?? true);
                  patchPrefs({ soundEnabled: next });
                  if (next) {
                    unlockSound();
                    setTimeout(() => playNotify(), 60);
                  } else {
                    refreshSoundVolume();
                  }
                }}
                className={`py-1.5 px-3 rounded-lg border text-[11px] font-bold shrink-0 ${
                  (prefs.soundEnabled ?? true)
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                {(prefs.soundEnabled ?? true) ? tL(lang, '已开启', 'On') : tL(lang, '已静音', 'Muted')}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round((prefs.soundVolume ?? 0.5) * 100)}
                onChange={(e) => {
                  patchPrefs({ soundVolume: Number(e.target.value) / 100 });
                  unlockSound();
                  refreshSoundVolume();
                }}
                className="flex-1 accent-emerald-500"
                aria-label={tL(lang, '音量', 'Volume')}
              />
              <span className="text-[11px] font-bold text-slate-300 w-9 text-right">
                {Math.round((prefs.soundVolume ?? 0.5) * 100)}%
              </span>
            </div>
          </div>
        </div>

        {/* 3. Match Rhythm, Fullscreen & Swipe Gestures */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <span>{tL(lang, '3. 比赛节奏与手机显示交互设置', '3. Match Speed & Display Controls')}</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">{tL(lang, '3D 比赛默认倍速', 'Default Match Speed')}</div>
              <div className="grid grid-cols-2 gap-1">
                {([1, 2] as const).map((spd) => (
                  <button
                    key={spd}
                    onClick={() => patchPrefs({ defaultMatchSpeed: spd })}
                    className={`py-1.5 rounded-lg border text-xs font-bold ${
                      prefs.defaultMatchSpeed === spd
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    {spd}x {spd === 1 ? tL(lang, '沉浸默认', 'Default') : tL(lang, '快速', 'Fast')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">{tL(lang, '赛前新闻发布会托管', 'Pre-Match Press')}</div>
              <button
                onClick={() => patchPrefs({ autoDelegatePrePress: !prefs.autoDelegatePrePress })}
                className={`w-full py-1.5 rounded-lg border text-xs font-bold ${
                  prefs.autoDelegatePrePress
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                {prefs.autoDelegatePrePress
                  ? tL(lang, '自动委托助教出席', 'Auto-Delegate Asst.')
                  : tL(lang, '亲自回答媒体提问', 'Attend Personally')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => {
                onUpdateSettings({ ...settings, fullscreen: true });
                patchPrefs({ fullscreen: true });
              }}
              className={`p-2.5 rounded-xl border text-left transition ${
                settings.fullscreen
                  ? 'bg-emerald-500/15 border-emerald-400 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-xs font-black flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5" /> {tL(lang, '全屏沉浸模式', 'Fullscreen Mode')}
                </span>
                {settings.fullscreen && <Check className="w-3.5 h-3.5 text-emerald-400" />}
              </div>
              <div className="text-[10px] opacity-80">{tL(lang, '隐藏安卓顶部状态栏', 'Hide system status bar')}</div>
            </button>

            <button
              onClick={() => {
                onUpdateSettings({ ...settings, fullscreen: false });
                patchPrefs({ fullscreen: false });
              }}
              className={`p-2.5 rounded-xl border text-left transition ${
                !settings.fullscreen
                  ? 'bg-emerald-500/15 border-emerald-400 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-xs font-black">{tL(lang, '显示顶部状态栏', 'Show Status Bar')}</span>
                {!settings.fullscreen && <Check className="w-3.5 h-3.5 text-emerald-400" />}
              </div>
              <div className="text-[10px] opacity-80">{tL(lang, '安全区避让顶部按钮', 'Keep safe-area padding')}</div>
            </button>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Hand className="w-4 h-4 text-sky-400" />
              <span>{tL(lang, '边缘左/右滑手势返回', 'Edge Swipe Back Gesture')}</span>
            </div>
            <button
              onClick={() =>
                onUpdateSettings({ ...settings, swipeBackEnabled: !settings.swipeBackEnabled })
              }
              className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                settings.swipeBackEnabled
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {settings.swipeBackEnabled ? tL(lang, '已开启', 'On') : tL(lang, '已关闭', 'Off')}
            </button>
          </div>
        </div>

        {/* Save Backup Export & Import (Overwrite-Safe & Cross-Device) */}
        {gameState && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Download className="w-4 h-4 text-emerald-400" />
              <span>{tL(lang, '存档备份与恢复（防丢档 / 跨设备迁移）', 'Save Backup & Restore (JSON)')}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {tL(
                lang,
                '同签名覆盖安装会自动保留本地存档；如更换设备、重签证书或清理缓存，可通过导出/导入 .json 备份文件无损恢复。',
                'Export/import a .json backup anytime to move saves across devices or keep progress safe across reinstalls.'
              )}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const json = exportSaveToJson(gameState);
                  const blob = new Blob([json], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  const cName = gameState.clubs[gameState.userClubId]?.shortName ?? 'FM27';
                  a.href = url;
                  a.download = `FM27_${cName}_${gameState.currentDate}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> {tL(lang, '导出备份文件', 'Export JSON')}
              </button>
              <label className="py-2.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {tL(lang, '导入恢复存档', 'Import JSON')}
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    const res = await importSaveFromJson(text, getActiveSlotId());
                    if (res.ok && res.state && onCommitState) {
                      onCommitState((draft) => {
                        Object.assign(draft, res.state);
                        return { ok: true, message: res.message };
                      }, res.message);
                      onClose();
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* REQ-A3 debug: world seed + event log export */}
        {gameState && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Wrench className="w-4 h-4 text-violet-400" />
              <span>{tL(lang, '调试：世界种子与事件日志', 'Debug: World Seed & Event Log')}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {tL(
                lang,
                `世界种子 ${gameState.rng?.seed ?? '—'} · 已推进 ${gameState.rng?.draws ?? 0} 次随机。导出后可用同一种子复现本存档的比赛与推进。`,
                `World seed ${gameState.rng?.seed ?? '—'} · ${gameState.rng?.draws ?? 0} draws so far. Export to replay this save's matches and weeks from the same seed.`
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([exportDebugBundle(gameState)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `FM27_debug_seed${gameState.rng?.seed ?? 'na'}_${gameState.currentDate}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="w-full py-2.5 rounded-xl bg-violet-600/20 hover:bg-violet-600/35 border border-violet-500/40 text-violet-300 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> {tL(lang, '导出种子与事件日志', 'Export Seed & Event Log')}
            </button>
          </div>
        )}

        {/* Version Info & Return to Cover */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Monitor className="w-4 h-4 text-amber-400" />
            <span>{tL(lang, '版本信息', 'About')}</span>
          </div>
          <div className="text-xs text-slate-400 leading-relaxed">
            {tL(
              lang,
              '绿茵传奇足球经理 2027 · v2.4.0 开源版（Transfermarkt 真实生涯数据 · 3D/2D 实况比赛 · 覆盖安装无损保档与 JSON 备份）',
              'Football Manager Mobile 2027 · v2.4.0 Open-Source Edition (Real Career Data · 3D/2D Match Engine · JSON Backups)'
            )}
          </div>
          {onOpenGuide && (
            <button
              onClick={() => {
                onClose();
                onOpenGuide();
              }}
              className="w-full py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" /> {tL(lang, '查看新手上任五大板块功能引导', 'Open Quick-Start Tour')}
            </button>
          )}
          {onReturnToMenu && (
            <button
              onClick={() => {
                onClose();
                onReturnToMenu();
              }}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> {tL(lang, '返回主封面 / 读档切换界面', 'Return to Main Menu')}
            </button>
          )}
        </div>
      </div>

      {editorOpen && gameState && onCommitState && (
        <InGameEditorModal
          state={gameState}
          onCommitState={onCommitState}
          onClose={() => setEditorOpen(false)}
        />
      )}
    </div>
  );
};
