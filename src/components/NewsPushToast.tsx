import React, { useEffect } from 'react';
import { Bell, ChevronRight, X } from 'lucide-react';
import type { NewsItem } from '../types/game';
import type { UserPreferences } from '../utils/userPreferences';
import { displayText, useLang, tL, type LanguageCode } from '../i18n';
import { newsTier } from '../engine/worldMemory';

export function shouldPushNewsItem(item: NewsItem, prefs: UserPreferences): boolean {
  if (!prefs.pushNotifications || item.read || item.pushSent) return false;
  // Background-digest templating never pushes; everything in the visible
  // inbox layer may, subject to the user's category switches. (Previously
  // transfer/rumour pushes additionally required 'breaking', so most done
  // deals and nearly all rumours never pushed at all.)
  if (newsTier(item) === 'background') return false;
  const cat = item.category;
  if (cat === 'match' || cat === 'europe_draw') return prefs.pushCategories.match;
  if (cat === 'transfer' || cat === 'loan' || cat === 'contract' || cat === 'deadline') {
    return prefs.pushCategories.transfer;
  }
  if (cat === 'rumour') return prefs.pushCategories.rumors;
  if (cat === 'board' || cat === 'finance' || cat === 'staff' || cat === 'manager') {
    return (
      (item.importance === 'breaking' || newsTier(item) === 'must') &&
      prefs.pushCategories.board
    );
  }
  if (cat === 'injury') return prefs.pushCategories.injury;
  if (cat === 'award' || cat === 'record') return prefs.pushCategories.award;
  if (cat === 'press' || cat === 'youth' || cat === 'analytics' || cat === 'scouting') {
    return item.importance === 'breaking' && prefs.pushCategories.rumors;
  }
  return item.importance === 'breaking';
}

export function triggerWebNotificationIfEnabled(item: NewsItem, prefs: UserPreferences): void {
  if (!prefs.browserNotifications) return;
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(displayText(item.title), {
        body: displayText(item.subtitle ?? item.body).slice(0, 90),
        tag: item.id
      });
    }
  } catch {
    // Graceful no-op in WebView / SSR
  }
}

function getPushBadge(cat: NewsItem['category'], lang: LanguageCode): { text: string; tone: string } {
  switch (cat) {
    case 'transfer':
    case 'contract':
    case 'deadline':
    case 'loan':
      return { text: tL(lang, '转会速递', 'Transfer Alert'), tone: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/35' };
    case 'rumour':
      return { text: tL(lang, '转会流言', 'Transfer Rumour'), tone: 'bg-violet-500/20 text-violet-300 border-violet-500/35' };
    case 'match':
    case 'europe_draw':
      return { text: tL(lang, '赛事重磅', 'Match News'), tone: 'bg-sky-500/20 text-sky-400 border-sky-500/35' };
    case 'injury':
      return { text: tL(lang, '伤情预警', 'Injury Alert'), tone: 'bg-rose-500/20 text-rose-400 border-rose-500/35' };
    case 'board':
    case 'finance':
      return { text: tL(lang, '管理财务', 'Board & Finance'), tone: 'bg-amber-500/20 text-amber-400 border-amber-500/35' };
    case 'award':
    case 'record':
      return { text: tL(lang, '荣耀时刻', 'Award & Record'), tone: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/35' };
    case 'scouting':
    case 'analytics':
      return { text: tL(lang, '球探分析', 'Scouting & Data'), tone: 'bg-lime-500/20 text-lime-400 border-lime-500/35' };
    case 'youth':
    case 'training':
      return { text: tL(lang, '训练青训', 'Training & Youth'), tone: 'bg-teal-500/20 text-teal-400 border-teal-500/35' };
    case 'staff':
    case 'manager':
      return { text: tL(lang, '教练职员', 'Staff & Manager'), tone: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/35' };
    case 'press':
      return { text: tL(lang, '媒体发布', 'Press Room'), tone: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35' };
    default:
      return { text: tL(lang, '足坛资讯', 'Football News'), tone: 'bg-violet-500/20 text-violet-400 border-violet-500/35' };
  }
}

interface NewsPushToastProps {
  queue: NewsItem[];
  onOpenNews: (item: NewsItem) => void;
  onDismissCurrent: (id: string) => void;
  onDismissAll: () => void;
}

export const NewsPushToast: React.FC<NewsPushToastProps> = ({
  queue,
  onOpenNews,
  onDismissCurrent,
  onDismissAll
}) => {
  const lang = useLang();
  const current = queue[0];

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => onDismissCurrent(current.id), 6000);
    return () => window.clearTimeout(timer);
  }, [current?.id, onDismissCurrent]);

  if (!current) return null;
  const badge = getPushBadge(current.category, lang);

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[85] w-[calc(100%-24px)] max-w-[440px] pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-200"
      style={{ top: 'calc(max(10px, env(safe-area-inset-top)) + 56px)' }}
    >
      <div className="fm-toast rounded-2xl border border-emerald-500/40 bg-slate-900/95 backdrop-blur-xl shadow-2xl shadow-black/50 p-3 flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => onOpenNews(current)}
          className="flex-1 min-w-0 text-left space-y-1 active:opacity-80"
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="w-5 h-5 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <Bell className="w-3 h-3" />
            </span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${badge.tone}`}>
              {badge.text}
            </span>
            <span className="text-[10px] text-slate-400 truncate">
              {displayText(current.senderName)} · {current.date}
            </span>
            {queue.length > 1 && (
              <span className="ml-auto px-1.5 py-0.5 rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">
                +{queue.length - 1}
              </span>
            )}
          </div>
          <div className="text-[12.5px] font-bold text-white leading-snug line-clamp-1">
            {displayText(current.title)}
          </div>
          <div className="text-[11px] text-slate-300 leading-snug line-clamp-2">
            {displayText(current.subtitle ?? current.body)}
          </div>
          <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-400 pt-0.5">
            <span>{current.actionLabel ? displayText(current.actionLabel) : tL(lang, '点击阅读报道详情', 'Tap to read full story')}</span>
            <ChevronRight className="w-3 h-3" />
          </div>
        </button>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onDismissCurrent(current.id)}
            aria-label={tL(lang, '关闭新闻推送', 'Dismiss notification')}
            className="w-7 h-7 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-center text-slate-300 active:scale-90"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          {queue.length > 1 && (
            <button
              type="button"
              onClick={onDismissAll}
              className="text-[9.5px] font-bold text-slate-400 hover:text-slate-200 px-1 py-0.5"
            >
              {tL(lang, '全清', 'Clear')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
