import React, { useEffect } from 'react';
import { CheckCircle2, Mic, X } from 'lucide-react';
import { pushBackHandler } from '../utils/nativeDisplay';
import { assetUrl } from '../utils/assetUrl';
import type { PressConferenceSession } from '../types/game';
import { tL, useLang } from '../i18n';
import { playPressShutter } from '../utils/sound';

interface PressConferenceModalProps {
  session: PressConferenceSession;
  onAnswerQuestion: (sessionId: string, qIdx: number, choiceIdx: number) => void;
  onClose: () => void;
}

export const PressConferenceModal: React.FC<PressConferenceModalProps> = ({
  session,
  onAnswerQuestion,
  onClose
}) => {
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const lang = useLang();
  const answeredCount = session.questions.filter((q) => q.answeredIndex !== undefined).length;
  const totalCount = session.questions.length;

  return (
    <div className="fixed inset-0 z-[70] bg-[#070b14] flex flex-col overflow-hidden">
      {/* Press Room Banner */}
      <div className="fm-preserve-dark relative h-44 sm:h-48 shrink-0 bg-slate-950 border-b border-slate-800 overflow-hidden">
        <img
          src={assetUrl('/assets/press-room.jpg')}
          alt={session.title}
          className="w-full h-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-slate-950/60 to-transparent" />
        <button
          onClick={onClose}
          className="absolute safe-floating-close right-3 z-20 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-950/90 text-slate-100 border border-white/15 shadow-lg backdrop-blur"
          aria-label={tL(lang, '离开新闻发布厅', 'Leave press room')}
        >
          <X className="w-5 h-5" />
        </button>
        <div className="absolute bottom-3 left-4 right-4 max-w-2xl mx-auto">
          <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-400">
            <Mic className="w-3.5 h-3.5" />
            <span>
              {session.phase === 'pre_match'
                ? tL(lang, '赛前新闻发布会', 'Pre-Match Press Conference')
                : tL(lang, '赛后新闻发布会', 'Post-Match Press Conference')}{' '}
              · {tL(lang, '进度', 'Progress')} {answeredCount}/{totalCount}
            </span>
          </div>
          <h2 className="text-lg font-black text-white mt-0.5">{session.title}</h2>
          <div className="text-[11px] text-slate-400">{session.subtitle}</div>
        </div>
      </div>

      {/* 5 Contextual Questions */}
      <div className="flex-1 overflow-y-auto p-4 max-w-2xl w-full mx-auto space-y-4">
        {session.questions.map((q, qIdx) => {
          const isAnswered = q.answeredIndex !== undefined;
          return (
            <div
              key={qIdx}
              className={`rounded-2xl border p-4 space-y-3 transition ${
                isAnswered
                  ? 'bg-slate-900/50 border-emerald-500/30'
                  : 'bg-slate-900/95 border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-300">
                  {tL(
                    lang,
                    `第 ${qIdx + 1}/5 问 · ${q.outlet}（${q.reporter}）`,
                    `Q${qIdx + 1}/${totalCount} · ${q.outlet} (${q.reporter})`
                  )}
                </span>
                {isAnswered && (
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {tL(lang, '已回答', 'Answered')}
                  </span>
                )}
              </div>

              <div className="text-sm font-bold text-white leading-relaxed">{q.question}</div>

              <div className="space-y-2">
                {q.choices.map((ch, cIdx) => {
                  const chosen = q.answeredIndex === cIdx;
                  return (
                    <button
                      key={cIdx}
                      disabled={isAnswered}
                      onClick={() => { playPressShutter(); onAnswerQuestion(session.id, qIdx, cIdx); }}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                        chosen
                          ? 'bg-emerald-600/25 border-emerald-400 text-white'
                          : isAnswered
                            ? 'bg-slate-950/40 border-slate-800 text-slate-500'
                            : 'bg-slate-800/70 hover:bg-emerald-600/15 border-slate-700 hover:border-emerald-500 text-slate-200'
                      }`}
                    >
                      <div className="font-semibold leading-relaxed">{ch.label}</div>
                      <div className="text-[10px] text-emerald-400 mt-1">{ch.effectText}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {answeredCount === totalCount && (
          <button
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm"
          >
            {tL(lang, '发布会圆满结束 · 返回游戏', 'End Press Conference')}
          </button>
        )}
      </div>
    </div>
  );
};
