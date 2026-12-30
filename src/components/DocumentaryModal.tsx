import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard, Download, Film, Share2, Sparkles, X } from 'lucide-react';
import type { GameState } from '../types/game';
import { buildDocumentary } from '../engine/documentaryEngine';
import {
  documentaryShareFileName,
  renderDocumentarySharePng
} from './documentaryShareImage';
import { ClubBadge } from './ClubBadge';
import { pushBackHandler } from '../utils/nativeDisplay';
import { tL, useLang, useNameMode } from '../i18n';

interface DocumentaryModalProps {
  state: GameState;
  onClose: () => void;
}

/**
 * v3.5 赛季纪录片: vertical chapter page + shareable long image.
 * The page and the share image follow the global real/fictional name
 * mode: real names + the real club badge by default; fictional names
 * and a procedural shield only when the player has opted into
 * fictional mode (or flips the share toggle).
 */
export const DocumentaryModal: React.FC<DocumentaryModalProps> = ({ state, onClose }) => {
  const lang = useLang();
  const nameMode = useNameMode();
  const [season, setSeason] = useState(state.season);
  const [fictionalShare, setFictionalShare] = useState(() => nameMode === 'fictional');
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const shareBlobRef = useRef<Blob | null>(null);

  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);
  useEffect(() => () => {
    if (shareUrl) URL.revokeObjectURL(shareUrl);
  }, [shareUrl]);

  const seasons = useMemo(() => {
    const past = state.history.map((h) => h.season).filter((s) => s !== state.season);
    return [state.season, ...past.sort((a, b) => b - a)];
  }, [state.history, state.season]);

  const { doc, genMs } = useMemo(() => {
    const t0 = performance.now();
    const built = buildDocumentary(state, { nameMode, season });
    return { doc: built, genMs: Math.max(1, Math.round(performance.now() - t0)) };
  }, [state, nameMode, season]);

  const club = state.clubs[state.userClubId];
  const pick = (t: { zh: string; en: string }) => (lang === 'en' ? t.en : t.zh);

  const makeShareImage = async () => {
    setShareBusy(true);
    try {
      const shareDoc = buildDocumentary(state, {
        nameMode: fictionalShare ? 'fictional' : nameMode,
        season
      });
      const blob = await renderDocumentarySharePng(shareDoc, lang);
      shareBlobRef.current = blob;
      setShareUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
    } finally {
      setShareBusy(false);
    }
  };

  const downloadShare = () => {
    if (!shareUrl) return;
    const a = document.createElement('a');
    a.href = shareUrl;
    a.download = documentaryShareFileName(doc);
    a.click();
  };

  const systemShare = async () => {
    const blob = shareBlobRef.current;
    if (!blob) return;
    const file = new File([blob], documentaryShareFileName(doc), { type: 'image/png' });
    const nav = navigator as Navigator & {
      canShare?: (data: { files: File[] }) => boolean;
      share?: (data: { files: File[]; title: string }) => Promise<void>;
    };
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      await nav.share({ files: [file], title: pick(doc.title) }).catch(() => undefined);
    } else {
      downloadShare();
    }
  };

  const maxRank = Math.max(...doc.rankTrajectory.map((t) => t.rank), 20);

  return (
    <div className="fixed inset-0 z-[70] bg-[#070b14] text-slate-100 overflow-y-auto">
      <div className="max-w-3xl mx-auto px-4 pb-16">
        {/* Sticky bar */}
        <div className="sticky top-0 z-10 -mx-4 px-4 py-3 safe-modal-top bg-[#070b14]/92 backdrop-blur border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-black text-sm">
            <Clapperboard className="w-4 h-4 text-amber-400" />
            {tL(lang, '赛季纪录片', 'Season Documentary')}
          </div>
          <div className="flex items-center gap-2">
            {seasons.length > 1 && (
              <select
                value={season}
                onChange={(e) => { setSeason(Number(e.target.value)); setShareUrl(null); }}
                className="bg-slate-800 border border-slate-700 rounded-lg text-xs font-bold px-2 py-2 min-h-[38px]"
                aria-label={tL(lang, '选择赛季', 'Choose season')}
              >
                {seasons.map((s) => (
                  <option key={s} value={s}>
                    {s}/{String(s + 1).slice(-2)}
                    {s === state.season ? tL(lang, '（本季）', ' (current)') : ''}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700"
              aria-label={tL(lang, '关闭纪录片', 'Close documentary')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hero */}
        <div
          className="mt-5 rounded-3xl border border-slate-800 px-5 py-8 text-center relative overflow-hidden"
          style={{
            background: `radial-gradient(ellipse at 50% 0%, ${doc.crest.primaryColor}40 0%, rgba(2,6,23,0.4) 60%), linear-gradient(180deg,#101a2e,#0b111e)`
          }}
        >
          {club && (
            <div className="flex justify-center mb-4">
              <ClubBadge club={club} size="xl" />
            </div>
          )}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[11px] font-black mb-3">
            <Film className="w-3.5 h-3.5" />
            {pick(doc.arcLabel)} · {tL(lang, '叙事弧', 'Narrative Arc')}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black leading-snug" style={{ color: '#f8fafc' }}>{pick(doc.title)}</h2>
          <p className="mt-2 text-xs" style={{ color: '#cbd5e1' }}>{pick(doc.subtitle)}</p>
          <p className="mt-3 text-[11px] text-slate-500">
            {tL(
              lang,
              `引用 ${doc.referencedEventIds.length} 个真实事件 · 生成耗时 ${genMs}ms`,
              `Quoting ${doc.referencedEventIds.length} real events · generated in ${genMs}ms`
            )}
          </p>
          {doc.degraded && (
            <p className="mt-3 mx-auto max-w-md text-xs leading-relaxed text-amber-200/90 bg-amber-500/10 border border-amber-400/30 rounded-xl px-3 py-2">
              {tL(
                lang,
                '素材不足，已降级为赛季回顾：账本从本赛季开始积累，踢完更多比赛后回来，纪录片会自动成篇。',
                'Not enough material yet — degraded to a season review. The ledger accumulates from this season; come back after more matches and the film will assemble itself.'
              )}
            </p>
          )}
        </div>

        {/* Data cards */}
        {doc.dataCards.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mt-4">
            {doc.dataCards.slice(0, 6).map((card, i) => (
              <div key={i} className="rounded-2xl bg-slate-900/80 border border-slate-800 px-2 py-3 text-center">
                <div className="font-black text-base text-white truncate">{pick(card.value)}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{pick(card.label)}</div>
              </div>
            ))}
          </div>
        )}

        {/* Rank trajectory */}
        {doc.rankTrajectory.length >= 4 && (
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 px-4 py-3 mt-3">
            <div className="text-[11px] font-bold text-slate-400 mb-2">
              {tL(lang, '排名轨迹（每轮）', 'Rank journey (by round)')}
            </div>
            <div className="flex items-end gap-[2px] h-16">
              {doc.rankTrajectory.map((t) => {
                const frac = 1 - (t.rank - 1) / Math.max(1, maxRank - 1);
                return (
                  <div
                    key={t.round}
                    title={`R${t.round} #${t.rank}`}
                    className={`flex-1 rounded-sm ${t.rank <= 4 ? 'bg-emerald-400' : t.rank > maxRank - 3 ? 'bg-rose-400' : 'bg-slate-500'}`}
                    style={{ height: `${Math.max(8, frac * 100)}%` }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Chapters */}
        {doc.chapters.map((chapter) => (
          <section key={chapter.key} className="mt-8">
            <h3 className="flex items-center gap-2 text-lg font-black text-white">
              <span className="w-1.5 h-6 rounded bg-amber-400 inline-block" />
              {pick(chapter.title)}
            </h3>
            {chapter.paragraphs.map((p, i) => (
              <p key={i} className="mt-3 text-[15px] leading-relaxed text-slate-200">
                {pick(p)}
              </p>
            ))}
            {chapter.beats.length > 0 && (
              <div className="mt-4 space-y-2">
                {chapter.beats.map((beat) => (
                  <div
                    key={beat.id}
                    className={`rounded-xl border px-3 py-2.5 ${
                      beat.isDecision
                        ? 'bg-amber-500/8 border-amber-400/30'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="font-bold text-sm text-slate-100">{pick(beat.headline)}</div>
                      <div className="text-[11px] text-slate-500 shrink-0">{beat.date}</div>
                    </div>
                    {beat.detail && (
                      <div className="text-xs text-slate-400 mt-1 leading-relaxed">{pick(beat.detail)}</div>
                    )}
                    {beat.isDecision && (
                      <span className="inline-block mt-1.5 text-[10px] font-black text-amber-300 bg-amber-500/15 border border-amber-400/30 rounded-full px-2 py-0.5">
                        {tL(lang, '你的决定', 'Your decision')}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}

        {/* Protagonists */}
        {doc.protagonists.length > 0 && (
          <section className="mt-10">
            <h3 className="flex items-center gap-2 text-lg font-black text-white">
              <Sparkles className="w-5 h-5 text-amber-400" />
              {tL(lang, '主角们 · 生涯连载', 'The Protagonists · Career Serial')}
            </h3>
            <div className="mt-4 space-y-3">
              {doc.protagonists.map((person) => (
                <div key={person.playerId} className="rounded-2xl bg-slate-900/80 border border-slate-800 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-black text-slate-100">{pick(person.name)}</div>
                    <span className="text-[11px] font-bold text-amber-300">{pick(person.stage)}</span>
                  </div>
                  {person.lines.map((line, i) => (
                    <p key={i} className="mt-1.5 text-sm leading-relaxed text-slate-300">
                      {pick(line)}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Share */}
        <section className="mt-10 rounded-3xl border border-slate-800 bg-slate-900/70 px-4 py-4">
          <h3 className="font-black text-white flex items-center gap-2">
            <Share2 className="w-4 h-4 text-amber-400" />
            {tL(lang, '分享长图', 'Share Long Image')}
          </h3>
          <label className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-300">
            <span>
              {tL(lang, '虚构名称与盾徽', 'Fictional names & crest')}
              <span className="block text-[11px] text-slate-500 mt-0.5">
                {tL(
                  lang,
                  '默认显示真实队名与真实队徽；开启后才替换为虚构名称与程序盾徽',
                  'Real club name and badge by default; turn on to replace them with fictional names and a procedural shield'
                )}
              </span>
            </span>
            <button
              role="switch"
              aria-checked={fictionalShare}
              onClick={() => { setFictionalShare((v) => !v); setShareUrl(null); }}
              className={`shrink-0 w-12 h-7 rounded-full transition-colors ${fictionalShare ? 'bg-amber-500' : 'bg-slate-700'}`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${fictionalShare ? 'translate-x-6' : 'translate-x-1'}`}
              />
            </button>
          </label>
          <button
            onClick={makeShareImage}
            disabled={shareBusy}
            className="mt-4 w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-black text-sm"
          >
            {shareBusy
              ? tL(lang, '正在绘制长图…', 'Drawing…')
              : tL(lang, '生成分享长图', 'Generate Share Image')}
          </button>
          {shareUrl && (
            <div className="mt-4">
              <img
                src={shareUrl}
                alt={pick(doc.title)}
                className="w-full rounded-2xl border border-slate-700"
              />
              <p className="mt-2 text-[11px] text-slate-500 text-center">
                {tL(lang, '手机可长按图片保存，或使用下方按钮', 'Long-press the image to save on mobile, or use the buttons below')}
              </p>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button
                  onClick={downloadShare}
                  className="min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 font-bold text-sm flex items-center justify-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  {tL(lang, '保存 PNG', 'Save PNG')}
                </button>
                <button
                  onClick={systemShare}
                  className="min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 font-bold text-sm flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  {tL(lang, '系统分享', 'Share')}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
