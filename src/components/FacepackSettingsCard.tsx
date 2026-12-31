import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Link2, Trash2, Upload } from 'lucide-react';
import { tL, type LanguageCode } from '../i18n';
import {
  clearFacepack,
  getFacepackMeta,
  importFacepackFromUrl,
  importFacepackZip,
  isFacepackEnabled,
  setFacepackEnabled,
  useFacepackVersion,
  type FacepackProgress
} from '../utils/facepackStore';

interface FacepackSettingsCardProps {
  lang: LanguageCode;
  fictionalMode: boolean;
}

function formatMB(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FacepackSettingsCard: React.FC<FacepackSettingsCardProps> = ({
  lang,
  fictionalMode
}) => {
  useFacepackVersion();
  const fileRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<FacepackProgress | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const meta = getFacepackMeta();
  const enabled = isFacepackEnabled();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setStatusMsg(null);
    const res = await importFacepackZip(file, setProgress);
    setBusy(false);
    setProgress(null);
    if (res.ok) {
      setStatusMsg({
        ok: true,
        text: tL(
          lang,
          `已导入 ${res.count} 张头像（${formatMB(res.totalBytes)}），已离线生效`,
          `Imported ${res.count} portraits (${formatMB(res.totalBytes)}) for offline use`
        )
      });
    } else {
      setStatusMsg({
        ok: false,
        text:
          res.error === 'NO_IMAGES'
            ? tL(lang, '压缩包内未找到 WebP/JPG/PNG 图片', 'No WebP/JPG/PNG images found in ZIP')
            : tL(lang, `导入失败：${res.error}`, `Import failed: ${res.error}`)
      });
    }
  };

  const handleUrlImport = async () => {
    const target = urlInput.trim();
    if (!target) return;
    setBusy(true);
    setStatusMsg(null);
    const res = await importFacepackFromUrl(target, setProgress);
    setBusy(false);
    setProgress(null);
    if (res.ok) {
      setStatusMsg({
        ok: true,
        text: tL(
          lang,
          `已拉取并缓存 ${res.count} 张头像（${formatMB(res.totalBytes)}）`,
          `Downloaded and cached ${res.count} portraits (${formatMB(res.totalBytes)})`
        )
      });
    } else {
      setStatusMsg({
        ok: false,
        text: tL(lang, `拉取失败：${res.error}`, `Fetch failed: ${res.error}`)
      });
    }
  };

  const handleClear = async () => {
    setBusy(true);
    await clearFacepack();
    setBusy(false);
    setStatusMsg({
      ok: true,
      text: tL(lang, '已清空本地面补缓存', 'Cleared local facepack cache')
    });
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;

  return (
    <div className="space-y-2 pt-2 border-t border-slate-800/80">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
          <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
          <span>{tL(lang, '外置球员面补包（Facepack）', 'Custom Facepack')}</span>
        </div>
        <button
          type="button"
          disabled={fictionalMode}
          onClick={() => setFacepackEnabled(!enabled)}
          className={`px-2.5 py-0.5 rounded-lg border text-[10px] font-bold ${
            fictionalMode
              ? 'bg-slate-800 border-slate-700 text-slate-400 cursor-not-allowed'
              : enabled
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-slate-950/60 border-slate-800 text-slate-400'
          }`}
        >
          {fictionalMode
            ? tL(lang, '虚构模式已禁用', 'Disabled in Fictional')
            : enabled
              ? tL(lang, '已开启', 'On')
              : tL(lang, '已关闭', 'Off')}
        </button>
      </div>

      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 space-y-2 text-[11px]">
        <div className="flex items-center justify-between text-slate-400">
          <span>
            {meta.count > 0
              ? tL(
                  lang,
                  `已缓存 ${meta.count} 张 · ${formatMB(meta.totalBytes)}`,
                  `${meta.count} cached · ${formatMB(meta.totalBytes)}`
                )
              : tL(lang, '未导入面补包（当前使用卡通头像）', 'No facepack loaded (using SVG avatars)')}
          </span>
          {meta.count > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleClear}
              className="text-rose-400 hover:underline font-semibold inline-flex items-center gap-0.5"
            >
              <Trash2 className="w-3 h-3" />
              {tL(lang, '清空', 'Clear')}
            </button>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={handleFile}
        />

        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{tL(lang, '一键导入面补 ZIP（iPhone 从「文件」选取）', 'Import Facepack ZIP')}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <div className="flex-1 flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5">
            <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={tL(lang, '或填局域网/直链 ZIP 地址', 'Or paste LAN/direct ZIP URL')}
              className="w-full bg-transparent text-[11px] text-white outline-none placeholder:text-slate-500"
            />
          </div>
          <button
            type="button"
            disabled={busy || !urlInput.trim()}
            onClick={handleUrlImport}
            className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold shrink-0"
          >
            {tL(lang, '拉取', 'Fetch')}
          </button>
        </div>

        {progress && (
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
              <span>
                {progress.stage === 'reading'
                  ? tL(lang, '正在读取压缩包…', 'Reading ZIP…')
                  : tL(lang, `正在写入本地缓存 (${progress.done}/${progress.total})`, `Saving (${progress.done}/${progress.total})`)}
              </span>
              <span>{pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${Math.max(4, pct)}%` }} />
            </div>
          </div>
        )}

        {statusMsg && (
          <div className={`text-[10px] font-semibold ${statusMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {statusMsg.text}
          </div>
        )}

        <p className="text-[10px] text-slate-400 leading-relaxed">
          {tL(
            lang,
            '面补仅存于本机离线缓存，不随源码分发；覆盖更新 App 后自动保留，缺失球员自动回退卡通头像。',
            'Portraits stay cached locally on your device only and are not bundled with the app. Missing players fall back to SVG avatars.'
          )}
        </p>
      </div>
    </div>
  );
};
