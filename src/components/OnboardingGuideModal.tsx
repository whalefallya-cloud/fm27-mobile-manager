import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  ChevronRight,
  Home,
  Sparkles,
  Trophy,
  Users,
  X
} from 'lucide-react';
import { pushBackHandler } from '../utils/nativeDisplay';
import { useLang, tL } from '../i18n';

interface OnboardingGuideModalProps {
  onClose: () => void;
}

export const OnboardingGuideModal: React.FC<OnboardingGuideModalProps> = ({ onClose }) => {
  const lang = useLang();
  const [stepIdx, setStepIdx] = useState(0);
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const guideSections = [
    {
      icon: Home,
      color: 'text-emerald-400',
      title: tL(lang, '日程 / 新闻（主帅办公桌）', 'Home / Inbox (Manager’s Desk)'),
      desc: tL(
        lang,
        '查看下轮赛程、处理赛前/赛后新闻发布会（可委托助教代答）、推进游戏日程，并直接在本页筛选阅读球探报告、足坛流言与战报分析。',
        'Track upcoming fixtures, handle pre- and post-match press conferences (or delegate to your assistant), advance the calendar, and filter scout reports, rumours, and match reports.'
      )
    },
    {
      icon: Users,
      color: 'text-sky-400',
      title: tL(lang, '球队（一线队、战术板、训练、职员、青训与财务）', 'Squad (First Team, Tactics, Training, Staff, Youth & Finance)'),
      desc: tL(
        lang,
        '可在一线队完成 25 人注册与身价排序；在拖拽战术板调整阵型与替补；在「训练」开启每日自动训练托管；以及管理教练/医疗/球探团队、青训月度选材与商业赞助预算分配。',
        'Manage 25-man squad registration and valuations, drag-and-drop formations and subs on the tactics board, enable daily auto-training, and oversee coaching, medical, scouting, academy intakes, and club finances.'
      )
    },
    {
      icon: Trophy,
      color: 'text-amber-400',
      title: tL(lang, '赛事（7国14级联赛与欧战抽签）', 'Competitions (14 Leagues Across 7 Nations & Euro Draws)'),
      desc: tL(
        lang,
        '浏览英超、西甲、意甲、德甲、法甲、荷甲、葡超一二级联赛积分榜与射手/助攻榜，主持欧冠/欧联/欧协联淘汰赛尼翁抽签仪式。',
        'Browse top- and second-tier tables plus Golden Boot and assist charts across England, Spain, Italy, Germany, France, Netherlands, and Portugal, and host live Champions, Europa, and Conference League draws.'
      )
    },
    {
      icon: ArrowLeftRight,
      color: 'text-cyan-400',
      title: tL(lang, '转会 / 租借（全球转会窗与转会专栏）', 'Transfers / Loans (Global Market & Wire)'),
      desc: tL(
        lang,
        '按身价与赛季表现检索全球球员并派球探考察，开启跨天多阶段转会与自由薪资谈判，并在「足坛转会专栏」追踪各大联赛重磅官宣。',
        'Search global players by value and form, dispatch scouts, run multi-stage transfer and contract negotiations, and follow major confirmed deals in the transfer news feed.'
      )
    },
    {
      icon: Building2,
      color: 'text-purple-400',
      title: tL(lang, '俱乐部 / 生涯（名帅晋升、跳槽与20槽位存档）', 'Club / Career (Progression, Jobs & 20 Save Slots)'),
      desc: tL(
        lang,
        '管理球场与基地设施扩建、个人资产消费、主帅技能天赋点与欧足联执教执照，查看荣誉殿堂、投递新俱乐部面试（含60天履新冷静期），并随时切换 20 个大容量存档槽。',
        'Upgrade your stadium and training facilities, invest personal earnings, spend skill points, earn UEFA licences, browse the trophy room, interview for new jobs (60-day cooldown), and manage up to 20 save slots.'
      )
    }
  ];

  const current = guideSections[stepIdx];
  const Icon = current.icon;

  return (
    <div className="fixed inset-0 z-[90] bg-[#070b14]/92 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-emerald-500/40 rounded-3xl overflow-hidden shadow-2xl">
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-black">
            <Sparkles className="w-4 h-4" />{' '}
            {tL(
              lang,
              `新手上任引导（${stepIdx + 1}/${guideSections.length}）`,
              `Quick Start Guide (${stepIdx + 1}/${guideSections.length})`
            )}
          </div>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300"
            aria-label={tL(lang, '跳过引导', 'Skip guide')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
              <Icon className={`w-6 h-6 ${current.color}`} />
            </div>
            <div>
              <div className="text-base font-black text-white">{current.title}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {tL(lang, '主教练执教核心板块一览', 'Core managerial areas overview')}
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
            {current.desc}
          </p>

          <div className="flex items-center justify-center gap-1.5">
            {guideSections.map((s, idx) => (
              <button
                key={s.title}
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx ? 'w-6 bg-emerald-400' : 'w-2 bg-slate-700'
                }`}
                aria-label={tL(lang, `第 ${idx + 1} 步`, `Step ${idx + 1}`)}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
            >
              {tL(lang, '跳过全部引导', 'Skip Guide')}
            </button>
            {stepIdx < guideSections.length - 1 ? (
              <button
                onClick={() => setStepIdx((i) => i + 1)}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white flex items-center gap-1"
              >
                {tL(lang, '下一页', 'Next')} <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-black text-slate-950"
              >
                {tL(lang, '我已熟悉，开始执教！', 'Got It, Let’s Manage!')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
