import React, { useEffect, useState } from 'react';
import { DownloadCloud, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { tL, type LanguageCode } from '../i18n';
import {
  checkForOtaUpdate,
  DEFAULT_OTA_MANIFEST_URL,
  downloadAndApplyOtaUpdate,
  getOtaManifestUrl,
  getOtaStatus,
  resetOtaToBuiltin,
  setOtaManifestUrl,
  type OtaManifest,
  type OtaStatusInfo
} from '../utils/otaUpdater';

interface OtaUpdateSettingsCardProps {
  lang: LanguageCode;
}

export const OtaUpdateSettingsCard: React.FC<OtaUpdateSettingsCardProps> = ({ lang }) => {
  const [status, setStatus] = useState<OtaStatusInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [available, setAvailable] = useState<OtaManifest | null>(null);
  const [needsNative, setNeedsNative] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showCustomUrl, setShowCustomUrl] = useState(false);
  const [manifestUrl, setManifestUrl] = useState(() => getOtaManifestUrl());

  useEffect(() => {
    void getOtaStatus().then(setStatus);
  }, []);

  const handleCheck = async () => {
    setOtaManifestUrl(manifestUrl);
    setChecking(true);
    setMsg(null);
    setAvailable(null);
    setNeedsNative(false);
    const res = await checkForOtaUpdate(manifestUrl);
    setChecking(false);
    if (!res.ok) {
      setMsg({
        ok: false,
        text: tL(lang, `检查失败：${res.error}`, `Check failed: ${res.error}`)
      });
      return;
    }
    if (res.hasUpdate && res.manifest) {
      setAvailable(res.manifest);
      setNeedsNative(res.requiresNativeUpgrade);
      setMsg({
        ok: true,
        text: res.requiresNativeUpgrade
          ? tL(
              lang,
              `发现 v${res.manifest.version}（需安装新 APK/IPA 底包）`,
              `v${res.manifest.version} found (requires a newer APK/IPA base build)`
            )
          : tL(lang, `发现热更新版本 v${res.manifest.version}`, `Update available: v${res.manifest.version}`)
      });
    } else {
      setMsg({
        ok: true,
        text: tL(lang, `当前已是最新版本（v${res.currentVersion}）`, `Already up to date (v${res.currentVersion})`)
      });
    }
  };

  const handleApply = async (applyNow: boolean) => {
    if (!available) return;
    setDownloading(true);
    setProgress(0);
    setMsg(null);
    const res = await downloadAndApplyOtaUpdate(available, {
      applyNow,
      onProgress: setProgress
    });
    setDownloading(false);
    if (!res.ok) {
      setProgress(null);
      setMsg({
        ok: false,
        text:
          res.error === 'WEB_PLATFORM'
            ? tL(lang, '网页版刷新页面即可获取最新版本', 'Refresh the page to load the latest web version')
            : tL(lang, `更新失败：${res.error}`, `Update failed: ${res.error}`)
      });
      return;
    }
    if (!applyNow) {
      setMsg({
        ok: true,
        text: tL(
          lang,
          `v${available.version} 已下载完成，下次启动自动生效`,
          `v${available.version} downloaded — applies on next launch`
        )
      });
      setAvailable(null);
    }
  };

  const handleReset = async () => {
    const ok = await resetOtaToBuiltin();
    if (ok) {
      setMsg({
        ok: true,
        text: tL(lang, '已切回内置底包版本，重启后生效', 'Reverted to built-in bundle; takes effect on restart')
      });
      void getOtaStatus().then(setStatus);
    }
  };

  return (
    <div className="space-y-2 pt-2 border-t border-slate-800/80">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
          <DownloadCloud className="w-3.5 h-3.5 text-sky-400" />
          <span>{tL(lang, '在线热更新（保留存档与面补）', 'Over-the-Air Updates')}</span>
        </div>
        <span className="text-[10px] font-bold text-slate-400 tabular-nums">
          v{status?.bundleVersion ?? '...'}
          {status && !status.isUsingBuiltin ? ' (OTA)' : ''}
        </span>
      </div>

      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 space-y-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={checking || downloading}
            onClick={handleCheck}
            className="flex-1 py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? tL(lang, '检查中…', 'Checking…') : tL(lang, '检查热更新', 'Check for Updates')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCustomUrl((v) => !v)}
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white shrink-0"
            title={tL(lang, '自定义更新源', 'Custom update source')}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        {showCustomUrl && (
          <div className="space-y-1">
            <input
              type="url"
              value={manifestUrl}
              onChange={(e) => setManifestUrl(e.target.value)}
              placeholder={DEFAULT_OTA_MANIFEST_URL}
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-[10px] text-white outline-none placeholder:text-slate-500"
            />
          </div>
        )}

        {progress !== null && (
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
              <span>{tL(lang, '正在下载更新包…', 'Downloading update…')}</span>
              <span>{progress}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full bg-sky-400 transition-all" style={{ width: `${Math.max(4, progress)}%` }} />
            </div>
          </div>
        )}

        {available && !needsNative && status?.isNative && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={downloading}
              onClick={() => handleApply(true)}
              className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold"
            >
              {tL(lang, '立即更新并重启', 'Update & Restart')}
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => handleApply(false)}
              className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 font-bold"
            >
              {tL(lang, '下次启动生效', 'Apply Next Launch')}
            </button>
          </div>
        )}

        {msg && (
          <div className={`text-[10px] font-semibold ${msg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {msg.text}
          </div>
        )}

        {status?.isNative && !status.isUsingBuiltin && (
          <button
            type="button"
            disabled={downloading}
            onClick={handleReset}
            className="text-[10px] text-amber-300 hover:underline font-semibold inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{tL(lang, '恢复内置底包版本', 'Revert to built-in bundle')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
