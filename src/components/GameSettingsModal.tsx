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
import { pushBackHandler, type DisplaySettings } from '../utils/nativeDisplay';
import { InGameEditorModal } from './InGameEditorModal';
import {
  loadUserPreferences,
  updateUserPreferences,
  type AccentTheme,
  type AttrColorMode,
  type CAPAVisibilityMode,
  type CurrencyCode,
  type DensityMode,
  type FontScaleMode,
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
    { id: 'light', label: '浅色模式 (日间)', desc: '明亮高对比白底护眼办公/室外阅读' },
    { id: 'dark', label: '深色模式 (夜场)', desc: '经典战术板深夜低蓝光配色' },
    { id: 'oled', label: 'OLED 纯黑', desc: '极致暗黑省电与纯粹聚焦对比' },
    { id: 'system', label: '跟随系统', desc: '随手机/电脑昼夜模式自动切换' }
  ];

  const accentOptions: { id: AccentTheme; label: string; dot: string }[] = [
    { id: 'emerald', label: '翡翠绿茵', dot: '#10b981' },
    { id: 'sky', label: '欧冠深空蓝', dot: '#0ea5e9' },
    { id: 'amber', label: '冠军荣耀金', dot: '#f59e0b' },
    { id: 'rose', label: '红魔炙焰红', dot: '#f43f5e' },
    { id: 'violet', label: '战术紫罗兰', dot: '#8b5cf6' },
    { id: 'club', label: '跟随主队配色', dot: clubColors?.primary ?? '#10b981' }
  ];

  return (
    <div className="fixed inset-0 z-[85] bg-[#070b14]/95 backdrop-blur-md flex flex-col overflow-hidden">
      <div className="bg-slate-950 border-b border-slate-800 px-4 pb-3 safe-modal-top shrink-0">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-emerald-400">PREFERENCES</div>
            <h2 className="text-lg font-black text-white">主题外观、显示与赛程设置</h2>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10"
            aria-label="关闭设置"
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
              { id: 'en' as const, label: 'English (Beta)', desc: 'Core UI, Clubs & Players · News bodies stay ZH for now' }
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
              <span>内置实时游戏编辑器（自定义数值修改器）</span>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            可随时自定义修改全库任意球员的 CA/PA、25 项细分属性、年龄、身价周薪、球探探索度、转会归属，以及俱乐部预算声望与主帅档案，保存即刻生效。
          </p>
          {gameState && onCommitState ? (
            <button
              onClick={() => setEditorOpen(true)}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow"
            >
              <Wrench className="w-4 h-4" /> 打开内置实时编辑器
            </button>
          ) : (
            <div className="text-[11px] text-slate-400 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2">
              载入或开启执教存档后，即可在设置中启用实时编辑器。
            </div>
          )}
        </div>

        {/* 1. Theme Skin & Visual Customization */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Sun className="w-4 h-4 text-amber-400" />
            <span>1. 主题皮肤（浅色/深色/纯黑）与俱乐部主色调</span>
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
              <span>全局交互强调色皮肤</span>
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
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">字体比例</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['compact', '紧凑'],
                    ['standard', '标准'],
                    ['large', '大字']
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
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">信息密度</div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['compact', '紧凑清单'],
                    ['comfortable', '舒展间距']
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
            <span>2. 币种单位、数字读写习惯与能力分级配色</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">显示币种</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['EUR', '€ 欧元'],
                    ['GBP', '£ 英镑'],
                    ['USD', '$ 美元']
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
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">金额缩写格式</div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['cn', '中文亿/万'],
                    ['intl', '国际 M / K']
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
              <span>球员能力属性配色方案</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['standard', '现代绿蓝灰'],
                  ['fm_classic', '经典分级配色'],
                  ['colorblind', '色盲高对比']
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
              <span>能力与潜力数值展示设置</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['show', '常规展示 (受球探等级影响)'],
                  ['hide_pa', '仅隐藏潜力 PA'],
                  ['hide_all', '全隐 CA & PA']
                ] as [CAPAVisibilityMode, string][]
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  onClick={() => patchPrefs({ caPaVisibility: id })}
                  className={`py-1.5 px-1 rounded-lg border text-[11px] font-bold ${
                    (prefs.caPaVisibility ?? 'show') === id
                      ? 'bg-amber-600 border-amber-400 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3. Match Rhythm, Fullscreen & Swipe Gestures */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <span>3. 比赛节奏与手机显示交互设置</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">3D 比赛默认倍速</div>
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
                    {spd}x {spd === 1 ? '沉浸默认' : '快速'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold text-slate-400 mb-1.5">赛前新闻发布会托管</div>
              <button
                onClick={() => patchPrefs({ autoDelegatePrePress: !prefs.autoDelegatePrePress })}
                className={`w-full py-1.5 rounded-lg border text-xs font-bold ${
                  prefs.autoDelegatePrePress
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                {prefs.autoDelegatePrePress ? '自动委托助教出席' : '亲自回答媒体提问'}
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
                  <Smartphone className="w-3.5 h-3.5" /> 全屏沉浸模式
                </span>
                {settings.fullscreen && <Check className="w-3.5 h-3.5 text-emerald-400" />}
              </div>
              <div className="text-[10px] opacity-80">隐藏安卓顶部状态栏</div>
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
                <span className="text-xs font-black">显示顶部状态栏</span>
                {!settings.fullscreen && <Check className="w-3.5 h-3.5 text-emerald-400" />}
              </div>
              <div className="text-[10px] opacity-80">安全区避让顶部按钮</div>
            </button>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Hand className="w-4 h-4 text-sky-400" />
              <span>边缘左/右滑手势返回</span>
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
              {settings.swipeBackEnabled ? '已开启' : '已关闭'}
            </button>
          </div>
        </div>

        {/* Save Backup Export & Import (Overwrite-Safe & Cross-Device) */}
        {gameState && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Download className="w-4 h-4 text-emerald-400" />
              <span>存档备份与恢复（防丢档 / 跨设备迁移）</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              同签名覆盖安装会自动保留本地存档；如更换设备、重签证书或清理缓存，可通过导出/导入 `.json` 备份文件无损恢复。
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
                <Download className="w-3.5 h-3.5" /> 导出备份文件
              </button>
              <label className="py-2.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> 导入恢复存档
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

        {/* Version Info & Return to Cover */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Monitor className="w-4 h-4 text-amber-400" />
            <span>版本信息</span>
          </div>
          <div className="text-xs text-slate-400 leading-relaxed">
            绿茵传奇足球经理 2027 · V2.3 真实生涯典藏版（核心球星真实历史生涯数据 · 覆盖安装无损保档与JSON导出导入）
          </div>
          {onOpenGuide && (
            <button
              onClick={() => {
                onClose();
                onOpenGuide();
              }}
              className="w-full py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" /> 查看新手上任五大板块功能引导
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
              <RotateCcw className="w-4 h-4" /> 返回主封面 / 读档切换界面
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
