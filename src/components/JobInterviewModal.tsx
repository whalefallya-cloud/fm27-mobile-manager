import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import type { Club, GameState } from '../types/game';
import {
  buildJobInterviewQuestions,
  evaluateClubInterview,
  getJobSwitchCooldownRemaining,
  JOB_SWITCH_COOLDOWN_DAYS
} from '../engine/managerEngine';
import { formatMoney, formatWage } from '../engine/utils';
import { pushBackHandler } from '../utils/nativeDisplay';
import { displayClubName, tL, useLang } from '../i18n';
import { displayCountry, displayLeague } from '../i18n/gameLabels';
import { ClubBadge } from './ClubBadge';

interface JobInterviewModalProps {
  club: Club;
  state: GameState;
  offerId?: string;
  onCompleteInterview: (mutator: (draft: GameState) => { ok: boolean; msg: string }) => void;
  onClose: () => void;
}

export const JobInterviewModal: React.FC<JobInterviewModalProps> = ({
  club,
  state,
  offerId,
  onCompleteInterview,
  onClose
}) => {
  const lang = useLang();
  const questions = useMemo(() => buildJobInterviewQuestions(state, club.id), [state, club.id]);
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => 0));
  const [result, setResult] = useState<{ passed: boolean; score: number; message: string; salary: number } | null>(
    null
  );

  const league = state.leagues[club.leagueId];
  const m = state.manager;
  const estSalary = Math.round((club.reputation * 980 + m.level * 1250) / 500) * 500;
  const switchCooldown = getJobSwitchCooldownRemaining(state);
  const clubLabel = displayClubName(club, false, lang);

  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const handleSubmit = () => {
    onCompleteInterview((draft) => {
      const res = evaluateClubInterview(draft, club.id, answers, questions, offerId);
      setResult(res);
      return { ok: res.passed, msg: res.message };
    });
  };

  return (
    <div className="fixed inset-0 z-[75] bg-[#070b14] flex flex-col overflow-hidden">
      <div className="px-4 pb-3 safe-modal-top bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <ClubBadge club={club} size="sm" />
          <div>
            <div className="font-black text-sm text-white flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-emerald-400" />
              {tL(lang, `${club.name} 主教练上任董事会面试`, `${clubLabel} — Board Interview`)}
            </div>
            <div className="text-[11px] text-slate-400">
              {league ? displayLeague(league, lang) : displayCountry(club.country, lang)} ·{' '}
              {tL(lang, '声望', 'Rep')} {club.reputation} · {tL(lang, '预算', 'Budget')} {formatMoney(club.transferBudget)} ·{' '}
              {tL(lang, '参考周薪', 'Est. Wage')} {formatWage(estSalary)}
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10"
          aria-label={tL(lang, '关闭面试界面', 'Close interview')}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 max-w-2xl w-full mx-auto space-y-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 text-xs text-slate-300 space-y-1">
          <div className="font-bold text-amber-300">
            {tL(
              lang,
              `面试资格评估（你的当前声望：${m.reputation} vs 俱乐部声望：${club.reputation}）`,
              `Profile Check (Your Rep: ${m.reputation} vs Club Rep: ${club.reputation})`
            )}
          </div>
          {switchCooldown > 0 ? (
            <div className="text-rose-300 font-bold">
              {tL(
                lang,
                `⏳ 跳槽冷却期中：刚履新不久，合同规定需执教满 ${JOB_SWITCH_COOLDOWN_DAYS} 天后方可再次跳槽（尚余 ${switchCooldown} 天）。`,
                `⏳ Job-switch cooldown active: stay at least ${JOB_SWITCH_COOLDOWN_DAYS} days before moving again (${switchCooldown}d remaining).`
              )}
            </div>
          ) : (
            <div>
              {club.aiManager?.isVacant
                ? tL(
                    lang,
                    '✅ 该俱乐部主帅席位处于空缺状态，董事会将重点考察您的战术哲学与财政配合度。',
                    '✅ The managerial seat is vacant. The board will focus on your tactical vision and budget alignment.'
                  )
                : tL(
                    lang,
                    '📌 目标俱乐部并非空缺状态，你需要以突出的声望、执教胜率与高度契合的理念打动董事局。',
                    '📌 This role is currently filled. You will need strong reputation, win rate, and vision to convince the board.'
                  )}
            </div>
          )}
        </div>

        {result ? (
          <div
            className={`p-5 rounded-2xl border text-center space-y-3 ${
              result.passed
                ? 'bg-emerald-500/15 border-emerald-500/40'
                : 'bg-rose-500/15 border-rose-500/40'
            }`}
          >
            {result.passed ? (
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
            ) : (
              <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
            )}
            <div className="text-base font-black text-white">
              {result.passed
                ? tL(lang, '🎉 面试通过 · 正式签约入主！', '🎉 Interview Passed · Appointed Manager!')
                : tL(lang, '❌ 应聘失败 · 董事会拒绝任命', '❌ Unsuccessful · Board Declined Appointment')}
            </div>
            <div className="text-xs text-slate-200 leading-relaxed">{result.message}</div>
            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
            >
              {tL(lang, '返回游戏', 'Return to Game')}
            </button>
          </div>
        ) : (
          <>
            {questions.map((q, qIdx) => (
              <div
                key={qIdx}
                className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5"
              >
                <div className="text-[11px] font-bold text-emerald-400">
                  {tL(lang, `面试环节 ${qIdx + 1}/3 · ${q.topic}`, `Question ${qIdx + 1}/3 · ${q.topic}`)}
                </div>
                <div className="text-sm font-bold text-white leading-relaxed">{q.question}</div>
                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => {
                    const selected = answers[qIdx] === oIdx;
                    return (
                      <button
                        key={oIdx}
                        onClick={() =>
                          setAnswers((prev) => prev.map((v, i) => (i === qIdx ? oIdx : v)))
                        }
                        className={`w-full text-left p-3 rounded-xl border text-xs font-semibold transition ${
                          selected
                            ? 'bg-emerald-600/25 border-emerald-400 text-white'
                            : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <button
              onClick={handleSubmit}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-lg"
            >
              {tL(lang, '提交董事会面试答卷并等待决议', 'Submit Answers & Await Decision')}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
