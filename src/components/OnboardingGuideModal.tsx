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

interface OnboardingGuideModalProps {
  onClose: () => void;
}

const GUIDE_SECTIONS = [
  {
    icon: Home,
    color: 'text-emerald-400',
    title: '日程 / 新闻（主帅办公桌）',
    desc: '查看下轮赛程、处理赛前/赛后新闻发布会（可委托助教代答）、推进游戏日程，并直接在本页筛选阅读球探报告、足坛流言与战报分析。'
  },
  {
    icon: Users,
    color: 'text-sky-400',
    title: '球队（一线队、战术板、训练、职员、青训与财务）',
    desc: '可在一线队完成 25 人注册与身价排序；在拖拽战术板调整阵型与替补；在「训练」开启每日自动训练托管；以及管理教练/医疗/球探团队、青训月度选材与商业赞助预算分配。'
  },
  {
    icon: Trophy,
    color: 'text-amber-400',
    title: '赛事（7国14级联赛与欧战抽签）',
    desc: '浏览英超、西甲、意甲、德甲、法甲、荷甲、葡超一二级联赛积分榜与射手/助攻榜，主持欧冠/欧联/欧协联淘汰赛尼翁抽签仪式。'
  },
  {
    icon: ArrowLeftRight,
    color: 'text-cyan-400',
    title: '转会 / 租借（全球转会窗与转会专栏）',
    desc: '按身价与赛季表现检索全球球员并派球探考察，开启跨天多阶段转会与自由薪资谈判，并在「足坛转会专栏」追踪各大联赛重磅官宣。'
  },
  {
    icon: Building2,
    color: 'text-purple-400',
    title: '俱乐部 / 生涯（名帅晋升、跳槽与20槽位存档）',
    desc: '管理球场与基地设施扩建、个人资产消费、主帅技能天赋点与欧足联执教执照，查看荣誉殿堂、投递新俱乐部面试（含60天履新冷静期），并随时切换 20 个大容量存档槽。'
  }
];

export const OnboardingGuideModal: React.FC<OnboardingGuideModalProps> = ({ onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const current = GUIDE_SECTIONS[stepIdx];
  const Icon = current.icon;

  return (
    <div className="fixed inset-0 z-[90] bg-[#070b14]/92 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-emerald-500/40 rounded-3xl overflow-hidden shadow-2xl">
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-black">
            <Sparkles className="w-4 h-4" /> 新手上任引导（{stepIdx + 1}/{GUIDE_SECTIONS.length}）
          </div>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300"
            aria-label="跳过引导"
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
              <div className="text-[11px] text-slate-400 mt-0.5">主教练执教核心板块一览</div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
            {current.desc}
          </p>

          <div className="flex items-center justify-center gap-1.5">
            {GUIDE_SECTIONS.map((s, idx) => (
              <button
                key={s.title}
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx ? 'w-6 bg-emerald-400' : 'w-2 bg-slate-700'
                }`}
                aria-label={`第 ${idx + 1} 步`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
            >
              跳过全部引导
            </button>
            {stepIdx < GUIDE_SECTIONS.length - 1 ? (
              <button
                onClick={() => setStepIdx((i) => i + 1)}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white flex items-center gap-1"
              >
                下一页 <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-black text-slate-950"
              >
                我已熟悉，开始执教！
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
