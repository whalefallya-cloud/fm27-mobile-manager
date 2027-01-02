import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bell,
  Briefcase,
  Calendar,
  ChevronRight,
  FastForward,
  Play,
  Sparkles,
  StepForward,
  TrendingUp,
  Trophy,
  Wallet
} from 'lucide-react';
import type { Fixture, GameState, NewsItem, Player, TrainingFocus, TrainingIntensity } from '../types/game';
import { sortStandings } from '../engine/scheduler';
import { newsTier } from '../engine/worldMemory';
import { isCupDrawBannerVisible } from '../engine/boardAndCupDrawEngine';
import { tacticalFamiliarityLabel } from '../engine/tacticsFeedback';
import { daysBetween, formatChineseDate, formatMoney, getWeekdayLabel } from '../engine/utils';
import { ClubBadge, LeagueBadge } from './ClubBadge';
import { NewsReaderModal } from './NewsReaderModal';
import { useLang, tL, displayClubName, displayPlayerName, displayText, formatDateLocalized } from '../i18n';
import { displayLeague } from '../i18n/gameLabels';

interface DashboardTabProps {
  state: GameState;
  todayUserFixture: Fixture | null;
  upcomingUserFixture: Fixture | null;
  onPlayMatch: (fixture: Fixture) => void;
  onQuickSimulateMatch: (fixture: Fixture) => void;
  onAdvanceOneDay: () => void;
  onContinueToNextEvent: () => void;
  onRunDailyTraining: (focus: TrainingFocus, intensity: TrainingIntensity) => void;
  onStartNextSeason: () => void;
  onMarkAllNewsRead: () => void;
  onMarkNewsRead: (newsId: string) => void;
  onAnswerPress: (newsId: string, choiceIdx: number) => void;
  onResolveStaffAction?: (newsId: string, choiceIdx: number) => void;
  onSelectPlayer: (player: Player) => void;
  onSelectClub: (clubId: string) => void;
  onOpenPressSession?: (sessionId: string) => void;
  onDelegatePressSession?: (sessionId: string) => void;
  onOpenCeremony?: (ceremonyId: string) => void;
  onDismissCeremony?: (ceremonyId: string) => void;
  onOpenDrawModal?: (compId: 'ucl' | 'uel' | 'uecl') => void;
  onOpenCupDraw?: (cupId: string) => void;
  onOpenBoardMeeting?: () => void;
  onDecideDeadlineDay?: (participate: boolean) => void;
  onAdvanceDeadlineHour?: () => void;
  onOpenLoanDecision?: () => void;
  externalOpenNews?: { id: string; nonce: number } | null;
  onGoToTab: (tab: 'tactics' | 'competitions' | 'transfers' | 'club', subTab?: string) => void;
  controlledNewsChannel?: 'all' | 'inbox' | 'portal';
  controlledNewsFilter?: string;
  onNewsChannelChange?: (ch: 'all' | 'inbox' | 'portal') => void;
  onNewsFilterChange?: (f: string) => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  state,
  todayUserFixture,
  upcomingUserFixture,
  onPlayMatch,
  onQuickSimulateMatch,
  onAdvanceOneDay,
  onContinueToNextEvent,
  onStartNextSeason,
  onMarkAllNewsRead,
  onMarkNewsRead,
  onAnswerPress,
  onResolveStaffAction,
  onSelectPlayer,
  onSelectClub,
  onOpenPressSession,
  onDelegatePressSession,
  onOpenCeremony,
  onDismissCeremony,
  onOpenDrawModal,
  onOpenCupDraw,
  onOpenBoardMeeting,
  onDecideDeadlineDay,
  onAdvanceDeadlineHour,
  onOpenLoanDecision,
  externalOpenNews,
  onGoToTab,
  controlledNewsChannel,
  controlledNewsFilter,
  onNewsChannelChange,
  onNewsFilterChange
}) => {
  const lang = useLang();
  const [newsChannelState, setNewsChannelState] = useState<'all' | 'inbox' | 'portal'>('all');
  const newsChannel = controlledNewsChannel ?? newsChannelState;
  const setNewsChannel = (v: 'all' | 'inbox' | 'portal') => { setNewsChannelState(v); onNewsChannelChange?.(v); };
  const [newsFilterState, setNewsFilterState] = useState<
    | 'all'
    | 'unread'
    | 'match'
    | 'transfer'
    | 'scouting'
    | 'staff'
    | 'analytics'
    | 'finance'
    | 'award'
    | 'europe_draw'
    | 'press'
    | 'manager'
  >('all');
  const newsFilter = (controlledNewsFilter as typeof newsFilterState | undefined) ?? newsFilterState;
  const setNewsFilter = (v: typeof newsFilterState) => { setNewsFilterState(v); onNewsFilterChange?.(v); };
  const [readingItemId, setReadingItemId] = useState<string | null>(null);
  const [showBackground, setShowBackground] = useState(false);
  // v3.0 REQ-B1: badges count must/notable only; background is a folded digest.
  const unreadCount = state.news.filter((n) => !n.read && newsTier(n, state.userClubId) !== 'background').length;

  useEffect(() => {
    if (externalOpenNews?.id) {
      setReadingItemId(externalOpenNews.id);
      onMarkNewsRead(externalOpenNews.id);
    }
  }, [externalOpenNews?.nonce]);

  const club = state.clubs[state.userClubId];
  const league = state.leagues[club.leagueId];
  const sortedTable = league
    ? sortStandings(Object.values(state.standings[league.id] ?? {}))
    : [];
  const rank = sortedTable.findIndex((r) => r.clubId === club.id) + 1;
  const userRow = sortedTable[rank - 1];

  const pendingIncomingOffers = state.transferOffers.filter(
    (o) => o.isIncomingToUser && (o.status === 'pending' || o.status === 'countered')
  );
  const pendingJobOffers = state.jobOffers.filter((j) => j.status === 'pending');
  const pendingDraws = (['ucl', 'uel', 'uecl'] as const).filter(
    (id) => Boolean(state.european[id]?.pendingDrawPairs)
  );
  // Cup-draw banner: only after the draw event has actually happened and
  // within 14 days of the match (never at a July/August season start).
  const pendingCupDraws = Object.values(state.domesticCupDraws ?? {}).filter((d) =>
    isCupDrawBannerVisible(d, state.currentDate, state.season)
  );
  const pendingCeremonies = (state.pendingCeremonies ?? []).filter((c) => !c.congratulated);
  const pendingPressSessions = (state.pendingPressConferences ?? []).filter((s) => !s.completed);

  const displayFixture = todayUserFixture ?? upcomingUserFixture;
  const oppClub = displayFixture
    ? state.clubs[
        displayFixture.homeClubId === club.id
          ? displayFixture.awayClubId
          : displayFixture.homeClubId
      ]
    : null;
  const isHome = displayFixture?.homeClubId === club.id;
  const daysUntilNext = displayFixture ? daysBetween(state.currentDate, displayFixture.date) : null;

  const isItemActionRequired = (n: NewsItem) => {
    if (n.pressChoices && n.pressAnsweredIndex === undefined) return true;
    if (n.staffAction && n.staffAction.resolvedIndex === undefined) {
      // Only contract renewals and injury decisions are urgent red "待处理" tasks;
      // scouting tips, DoF target ideas and tactical notes are optional suggestions.
      const tt = n.staffAction.taskType;
      return tt === 'dof_contract_renewal' || tt === 'physio_injury_risk';
    }
    return false;
  };
  const isItemOptionalSuggestion = (n: NewsItem) =>
    Boolean(n.staffAction && n.staffAction.resolvedIndex === undefined && !isItemActionRequired(n));
  // The inbox IS the visible layer: every must/notable story (transfer
  // rumours and done deals included) lands here, and the badge count is
  // exactly this layer's unread count. Only repetitive low-value
  // templating (training notes, scout-track tips, analyst duplicates)
  // folds into the background digest channel.
  const unreadInboxCount = unreadCount;
  const unreadPortalCount = state.news.filter(
    (n) => !n.read && newsTier(n, state.userClubId) === 'background'
  ).length;

  const filteredNews = state.news
    .filter((n) => {
      if (newsChannel === 'inbox' && newsTier(n, state.userClubId) === 'background') {
        return false;
      }
      if (newsChannel === 'portal' && newsTier(n, state.userClubId) !== 'background') {
        return false;
      }
      if (newsFilter === 'all') return true;
      if (newsFilter === 'unread') return !n.read;
      if (newsFilter === 'staff') {
        return n.category === 'staff' || n.category === 'injury' || Boolean(n.staffAction);
      }
      if (newsFilter === 'manager')
        return (
          n.category === 'manager' ||
          n.category === 'staff' ||
          n.category === 'board' ||
          n.category === 'youth' ||
          n.category === 'injury' ||
          n.category === 'contract'
        );
      if (newsFilter === 'transfer')
        return (
          n.category === 'transfer' ||
          n.category === 'loan' ||
          n.category === 'rumour' ||
          n.category === 'deadline'
        );
      if (newsFilter === 'scouting')
        return (
          n.category === 'scouting' ||
          n.category === 'training' ||
          n.category === 'record'
        );
      return n.category === newsFilter;
    })
    .sort((a, b) => {
      // Float actionable Must-Respond items to the top in Inbox mode (FM27 style!)
      const aAct = isItemActionRequired(a) ? 1 : 0;
      const bAct = isItemActionRequired(b) ? 1 : 0;
      if (newsChannel === 'inbox' && aAct !== bAct) return bAct - aAct;
      return 0;
    });

  // Background items fold into a digest group in the All channel unless the
  // user explicitly opened the digest channel or a background category.
  const backgroundExplicit =
    newsChannel === 'portal' || newsFilter === 'scouting' || newsFilter === 'analytics';
  const mainNews = backgroundExplicit
    ? filteredNews
    : filteredNews.filter((n) => newsTier(n, state.userClubId) !== 'background');
  const backgroundNews = backgroundExplicit
    ? []
    : filteredNews.filter((n) => newsTier(n, state.userClubId) === 'background');
  const visibleNews = showBackground ? [...mainNews, ...backgroundNews] : mainNews;

  const readingItem = readingItemId ? state.news.find((n) => n.id === readingItemId) ?? null : null;

  const newsTag = (cat: NewsItem['category']) => {
    const map: Record<NewsItem['category'], { label: string; cls: string }> = {
      match: { label: tL(lang, '战报', 'Report'), cls: 'bg-emerald-500/20 text-emerald-300' },
      europe_draw: { label: tL(lang, '欧战抽签', 'Euro Draw'), cls: 'bg-indigo-500/20 text-indigo-300' },
      transfer: { label: tL(lang, '转会', 'Transfer'), cls: 'bg-sky-500/20 text-sky-300' },
      loan: { label: tL(lang, '租借', 'Loan'), cls: 'bg-cyan-500/20 text-cyan-300' },
      rumour: { label: tL(lang, '转会流言', 'Rumour'), cls: 'bg-violet-500/20 text-violet-300' },
      deadline: { label: tL(lang, '截止日', 'Deadline'), cls: 'bg-rose-500/25 text-rose-300' },
      contract: { label: tL(lang, '合约条款', 'Contract'), cls: 'bg-amber-500/20 text-amber-300' },
      scouting: { label: tL(lang, '球探情报', 'Scouting'), cls: 'bg-lime-500/20 text-lime-300' },
      training: { label: tL(lang, '训练动态', 'Training'), cls: 'bg-teal-500/20 text-teal-300' },
      record: { label: tL(lang, '纪录里程碑', 'Record'), cls: 'bg-yellow-500/20 text-yellow-300' },
      injury: { label: tL(lang, '伤病', 'Injury'), cls: 'bg-rose-500/20 text-rose-300' },
      youth: { label: tL(lang, '青训', 'Youth'), cls: 'bg-purple-500/20 text-purple-300' },
      staff: { label: tL(lang, '职员', 'Staff'), cls: 'bg-teal-500/20 text-teal-300' },
      manager: { label: tL(lang, '主帅', 'Manager'), cls: 'bg-amber-500/20 text-amber-300' },
      board: { label: tL(lang, '董事会', 'Board'), cls: 'bg-slate-700 text-slate-200' },
      award: { label: tL(lang, '荣誉', 'Award'), cls: 'bg-yellow-500/20 text-yellow-300' },
      press: { label: tL(lang, '发布会', 'Press'), cls: 'bg-purple-500/20 text-purple-300' },
      analytics: { label: tL(lang, '分析报告', 'Analytics'), cls: 'bg-indigo-500/20 text-indigo-300' },
      finance: { label: tL(lang, '财务商务', 'Finance'), cls: 'bg-lime-500/20 text-lime-300' }
    };
    const m = map[cat] ?? { label: tL(lang, '动态', 'Update'), cls: 'bg-slate-700 text-slate-200' };
    return <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${m.cls}`}>{m.label}</span>;
  };

  const deadlineWindowLabel = (label: string) => {
    if (lang !== 'en') return label;
    return label
      .replace('夏窗截止日', 'Summer Deadline Day')
      .replace('冬窗截止日', 'Winter Deadline Day')
      .replace('夏季转会窗截止日', 'Summer Deadline Day')
      .replace('冬季转会窗截止日', 'Winter Deadline Day')
      .replace('转会截止日', 'Deadline Day');
  };

  const pendingBoardMeeting =
    state.pendingBoardMeeting && !state.pendingBoardMeeting.attended ? state.pendingBoardMeeting : null;

  return (
    <div className="fm-dash space-y-4">
      {pendingBoardMeeting && (
        <button
          onClick={() => onOpenBoardMeeting?.()}
          className="w-full bg-rose-500/20 border border-rose-400/70 rounded-xl p-3.5 flex items-center justify-between text-left animate-pulse"
        >
          <div className="text-xs text-rose-100 font-black flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
            <span>
              {tL(
                lang,
                `必席董事会：${pendingBoardMeeting.title}（未完成出席前无法推进日程）`,
                `Mandatory Board Meeting: ${pendingBoardMeeting.title} (Attend before advancing)`
              )}
            </span>
          </div>
          <span className="text-xs font-black text-rose-200 shrink-0">{tL(lang, '立即参会 →', 'Attend →')}</span>
        </button>
      )}
      {/* Real Daily Calendar & Matchday / Non-Matchday Card */}
      {state.seasonEnded ? (
        <div className="bg-gradient-to-br from-amber-600/20 via-slate-900 to-slate-900 border border-amber-500/40 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
            <Trophy className="w-5 h-5" />{' '}
            {tL(
              lang,
              `${state.season}/${String(state.season + 1).slice(-2)} 赛季圆满收官！`,
              `${state.season}/${String(state.season + 1).slice(-2)} Season Complete!`
            )}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {lang === 'en' ? (
              <>
                All domestic and European competitions have concluded. You finished{' '}
                <span className="font-bold text-white">
                  #{rank || '-'} in {league ? displayLeague(league, lang) : 'the League'}
                </span>{' '}
                ({userRow?.points ?? 0} pts). Start the next campaign with promotion, relegation, youth development, and archived records!
              </>
            ) : (
              <>
                本赛季所有国内与欧战赛事已结束，球队最终位列{' '}
                <span className="font-bold text-white">
                  {league?.name ?? '联赛'} 第 {rank || '-'} 名
                </span>
                （{userRow?.points ?? 0} 分）。立即开启新赛季，体验跨赛季升降级、青训成长与历史归档！
              </>
            )}
          </p>
          <button
            onClick={onStartNextSeason}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg"
          >
            <Sparkles className="w-4 h-4" />{' '}
            {tL(
              lang,
              `开启 ${state.season + 1}/${String(state.season + 2).slice(-2)} 新赛季`,
              `Start ${state.season + 1}/${String(state.season + 2).slice(-2)} Season`
            )}
          </button>
        </div>
      ) : (
        <div
          className="fm-dash-hero fm-preserve-dark relative overflow-hidden border border-white/15 rounded-2xl p-4 space-y-3.5 shadow-xl"
          style={{
            background: `linear-gradient(135deg, ${club.primaryColor}cc 0%, #0f172a 52%, ${oppClub?.primaryColor ? `${oppClub.primaryColor}88` : '#064e3b'} 100%)`
          }}
        >
          {/* Decorative stadium light gloss */}
          <div className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full bg-white/10 blur-2xl" />
          {/* Date Strip */}
          <div className="relative flex items-center justify-between text-xs">
            <span className="text-emerald-200 font-bold flex items-center gap-1.5 bg-black/45 backdrop-blur-sm rounded-full px-2.5 py-0.5 border border-white/10">
              <Calendar className="w-3.5 h-3.5" />
              {lang === 'en'
                ? formatDateLocalized(state.currentDate, 'en')
                : `${formatChineseDate(state.currentDate)} · ${getWeekdayLabel(state.currentDate)}`}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] backdrop-blur-sm ${
                todayUserFixture
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'bg-black/35 text-slate-100 border border-white/15'
              }`}
            >
              {todayUserFixture
                ? tL(lang, '今天是比赛日！', 'Matchday!')
                : daysUntilNext !== null
                  ? tL(lang, `距下场还有 ${daysUntilNext} 天`, `Next match in ${daysUntilNext}d`)
                  : tL(lang, '休赛期训练日', 'Off-season')}
            </span>
          </div>

          {displayFixture && oppClub && (
            <div className="relative flex items-center justify-between gap-2 py-3 bg-black/35 backdrop-blur-sm rounded-xl px-3 border border-white/15 shadow-inner">
              <button
                type="button"
                onClick={() => onSelectClub((isHome ? club : oppClub).id)}
                className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 flex-1 min-w-0 text-center sm:text-left hover:opacity-90 transition"
              >
                <ClubBadge club={isHome ? club : oppClub} size="md" />
                <div className="min-w-0">
                  <div className="font-black text-xs sm:text-sm text-white leading-tight break-words drop-shadow">
                    {displayClubName(isHome ? club : oppClub, false, lang)}
                  </div>
                  <div className="text-[9px] text-slate-300 hidden sm:block">{tL(lang, '主场', 'Home')}</div>
                </div>
              </button>

              <div className="text-center shrink-0 px-2 flex flex-col items-center gap-1">
                <div className="text-[10px] text-amber-300 font-bold flex items-center justify-center gap-1 bg-black/40 px-2 py-0.5 rounded-full border border-white/10">
                  {displayFixture.competitionType !== 'friendly' && (
                    <LeagueBadge
                      leagueId={displayFixture.competitionId}
                      name={displayLeague({ id: displayFixture.competitionId, name: displayFixture.competitionName }, lang)}
                      size="xs"
                    />
                  )}
                  <span>
                    {displayLeague({ id: displayFixture.competitionId, name: displayFixture.competitionName }, lang)}
                    {displayFixture.round > 0 && displayFixture.competitionType !== 'friendly'
                      ? tL(lang, ` · 第${displayFixture.round}轮`, ` · R${displayFixture.round}`)
                      : ''}
                  </span>
                </div>
                <div className="text-base font-black text-white tracking-widest drop-shadow">VS</div>
                <div className="text-[10px] text-slate-300 font-medium">{displayFixture.date}</div>
              </div>

              <button
                type="button"
                onClick={() => onSelectClub((isHome ? oppClub : club).id)}
                className="flex flex-col-reverse sm:flex-row items-center justify-end gap-1.5 sm:gap-2.5 flex-1 min-w-0 text-center sm:text-right hover:opacity-90 transition"
              >
                <div className="min-w-0 sm:text-right">
                  <div className="font-black text-xs sm:text-sm text-white leading-tight break-words drop-shadow">
                    {displayClubName(isHome ? oppClub : club, false, lang)}
                  </div>
                  <div className="text-[9px] text-slate-300 hidden sm:block">{tL(lang, '客场', 'Away')}</div>
                </div>
                <ClubBadge club={isHome ? oppClub : club} size="md" />
              </button>
            </div>
          )}

          {todayUserFixture ? (
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => onPlayMatch(todayUserFixture)}
                className="col-span-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20"
              >
                <Play className="w-4 h-4 fill-white" /> {tL(lang, '进入 3D 比赛日', 'Play 3D Match')}
              </button>
              <button
                onClick={() => onQuickSimulateMatch(todayUserFixture)}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1 border border-slate-700"
              >
                <FastForward className="w-3.5 h-3.5" /> {tL(lang, '速算本场', 'Quick Sim')}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] px-2 py-1 rounded-lg bg-black/35 backdrop-blur-sm text-slate-200">
                <span className="truncate">
                  {state.dailyTraining.autoTraining !== false
                    ? tL(lang, '✅ 自动训练托管中', '✅ Auto-Training Active')
                    : tL(lang, '训练日手动配置', 'Manual Training')}{' '}
                  · {tL(lang, '战术熟练度', 'Familiarity')}{' '}
                  {tacticalFamiliarityLabel(club.tacticalFamiliarity, lang)}
                </span>
                <button
                  onClick={() => onGoToTab('tactics', 'training')}
                  className="text-emerald-300 hover:underline font-bold shrink-0 ml-2"
                >
                  {tL(lang, '配置训练 →', 'Training →')}
                </button>
              </div>

              {/* Transfer Deadline Day Interactive Hourly Mode OR Normal Continue */}
              {state.deadlineDay?.promptPending ? (
                <div className="bg-gradient-to-r from-rose-600/25 via-amber-600/20 to-slate-900 border border-amber-400/60 rounded-xl p-3 space-y-2.5">
                  <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    {tL(
                      lang,
                      `今日为 ${state.deadlineDay.windowLabel}！是否参与压哨按小时推进谈判？`,
                      `Today is ${deadlineWindowLabel(state.deadlineDay.windowLabel)}! Join live hour-by-hour negotiations?`
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300 leading-relaxed">
                    {tL(
                      lang,
                      '加入截止日大厅后，时间将从 09:00 按小时实时流转至 23:00 关窗，所有报价 1 小时内获批，并推送实时转会流与压哨求购传真。',
                      'Step into the Deadline Day Hub: time advances hourly from 09:00 to 23:00, bids resolve within an hour, and live rumours & last-minute offers roll in.'
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => onDecideDeadlineDay?.(true)}
                      className="py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs"
                    >
                      {tL(lang, '加入截止日大厅 (按小时)', 'Join Deadline Hub (Hourly)')}
                    </button>
                    <button
                      onClick={() => onDecideDeadlineDay?.(false)}
                      className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700"
                    >
                      {tL(lang, '跳过截止日 (委托总监)', 'Skip (Delegate to DoF)')}
                    </button>
                  </div>
                </div>
              ) : state.deadlineDay?.participating && !state.deadlineDay.completed ? (
                <div className="bg-gradient-to-r from-rose-950/60 via-slate-900 to-amber-950/40 border border-rose-500/50 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-rose-300">
                      ⏰ {deadlineWindowLabel(state.deadlineDay.windowLabel)} · {tL(lang, '当前', 'Time')}{' '}
                      {String(state.deadlineDay.currentHour).padStart(2, '0')}:00
                    </span>
                    <span className="text-[11px] font-bold text-amber-300">
                      {tL(
                        lang,
                        `距关窗剩余 ${Math.max(0, 23 - state.deadlineDay.currentHour)} 小时`,
                        `${Math.max(0, 23 - state.deadlineDay.currentHour)}h left until close`
                      )}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all"
                      style={{
                        width: `${Math.min(100, Math.round(((state.deadlineDay.currentHour - 9) / 14) * 100))}%`
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => onAdvanceDeadlineHour?.()}
                      className="col-span-2 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs shadow-lg"
                    >
                      {tL(
                        lang,
                        `⚡ 推进 1 小时（至 ${String(Math.min(23, state.deadlineDay.currentHour + 1)).padStart(2, '0')}:00）`,
                        `⚡ Advance 1h (to ${String(Math.min(23, state.deadlineDay.currentHour + 1)).padStart(2, '0')}:00)`
                      )}
                    </button>
                    <button
                      onClick={() => onGoToTab('transfers')}
                      className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs border border-amber-500/40"
                    >
                      {tL(lang, '压哨谈判室 →', 'Deal Room →')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="fm-dup-actions grid grid-cols-3 gap-2">
                  <button
                    onClick={onContinueToNextEvent}
                    className="col-span-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg"
                  >
                    <FastForward className="w-4 h-4" /> {tL(lang, '继续（推进至下一比赛/事件）', 'Continue to Next Event')}
                  </button>
                  <button
                    onClick={onAdvanceOneDay}
                    className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1 border border-slate-700"
                  >
                    <StepForward className="w-3.5 h-3.5" /> {tL(lang, '推进1天', '+1 Day')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Alerts */}
      {state.manager.sacked && (
        <button
          onClick={() => onGoToTab('club')}
          className="w-full bg-rose-600/20 border border-rose-500/60 rounded-xl p-3 flex items-center justify-between text-left"
        >
          <div className="text-xs text-rose-200 font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            {tL(
              lang,
              '您已被董事会解除主教练职务！请立即前往「俱乐部 → 执教跳槽」应聘空缺帅位！',
              'You have been sacked by the board! Head to Club → Jobs to apply for vacant roles.'
            )}
          </div>
          <span className="text-xs font-bold text-rose-300 shrink-0">{tL(lang, '求职 →', 'Jobs →')}</span>
        </button>
      )}

      {!state.manager.sacked && (club.boardWarningLevel ?? 0) > 0 && (
        <button
          onClick={() => onGoToTab('tactics')}
          className={`w-full rounded-xl p-3 flex items-center justify-between text-left border ${
            (club.boardWarningLevel ?? 0) >= 2
              ? 'bg-rose-500/20 border-rose-500/60'
              : 'bg-amber-500/15 border-amber-500/50'
          }`}
        >
          <div className="text-xs text-amber-100 font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            {(club.boardWarningLevel ?? 0) >= 2
              ? tL(
                  lang,
                  '董事会最后通牒：若近期战绩持续低迷将触发解雇，请立刻调整战术抢分。',
                  '[Board Ultimatum] Results must improve immediately or you face the sack!'
                )
              : tL(
                  lang,
                  `执教信心预警：董事会信心滑落至 ${club.boardConfidence}%，请尽快回升战绩。`,
                  `[Job Security Warning] Board confidence has dropped to ${club.boardConfidence}%. Turn form around soon.`
                )}
          </div>
          <span className="text-xs font-bold text-amber-300 shrink-0">{tL(lang, '查看 →', 'View →')}</span>
        </button>
      )}

      {pendingCeremonies.length > 0 && (
        <div className="w-full bg-gradient-to-r from-amber-500/25 via-yellow-500/15 to-amber-500/25 border border-amber-400/60 rounded-xl p-3 flex items-center justify-between gap-2 shadow-lg">
          <button
            onClick={() => onOpenCeremony?.(pendingCeremonies[0].id)}
            className="text-xs text-amber-200 font-bold flex items-center gap-2 text-left flex-1 min-w-0"
          >
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              {tL(
                lang,
                `年度足坛荣誉颁奖盛典：${pendingCeremonies[0].awardName}！点击领奖`,
                `Annual Awards Ceremony: ${pendingCeremonies[0].awardName}! Tap to claim`
              )}
            </span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => onOpenCeremony?.(pendingCeremonies[0].id)}
              className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-black"
            >
              {tL(lang, '领奖', 'Claim')}
            </button>
            <button
              onClick={() => onDismissCeremony?.(pendingCeremonies[0].id)}
              className="px-2 py-1 rounded-lg bg-slate-800/80 text-slate-300 text-xs font-bold border border-slate-700"
            >
              {tL(lang, '关闭', 'Close')}
            </button>
          </div>
        </div>
      )}

      {pendingPressSessions.length > 0 && (
        <div className="bg-purple-500/15 border border-purple-400/50 rounded-xl p-3 space-y-2">
          <div className="text-xs text-purple-200 font-bold flex items-center gap-2">
            <Award className="w-4 h-4 text-purple-300 shrink-0" />
            <span>
              {pendingPressSessions[0].phase === 'pre_match'
                ? tL(lang, '赛前新闻发布会', 'Pre-Match Press Conference')
                : tL(lang, '赛后新闻发布会', 'Post-Match Press Conference')}
              ：{pendingPressSessions[0].title}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onOpenPressSession?.(pendingPressSessions[0].id)}
              className="py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-black"
            >
              {tL(lang, '亲自出席 (5题)', 'Attend (5 Qs)')}
            </button>
            <button
              onClick={() => onDelegatePressSession?.(pendingPressSessions[0].id)}
              className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold"
            >
              {tL(lang, '委托助教出席', 'Send Assistant')}
            </button>
          </div>
        </div>
      )}

      {pendingDraws.length > 0 && (
        <button
          onClick={() =>
            onOpenDrawModal ? onOpenDrawModal(pendingDraws[0]) : onGoToTab('competitions')
          }
          className="w-full bg-indigo-500/15 border border-indigo-400/50 rounded-xl p-3 flex items-center justify-between text-left"
        >
          <div className="text-xs text-indigo-200 font-bold flex items-center gap-2">
            <Award className="w-4 h-4 text-indigo-400 shrink-0" />
            {tL(
              lang,
              '欧战淘汰赛抽签仪式已就绪！点击直接主持现场抽签与上下半区落位',
              'European knockout draw is ready! Tap to host the live draw and bracket placement'
            )}
          </div>
          <span className="text-xs font-bold text-indigo-300 shrink-0">{tL(lang, '主持抽签 →', 'Host Draw →')}</span>
        </button>
      )}

      {pendingCupDraws.length > 0 && (
        <button
          onClick={() =>
            onOpenCupDraw ? onOpenCupDraw(pendingCupDraws[0].cupId) : onGoToTab('competitions', 'cup')
          }
          className="w-full bg-amber-500/15 border border-amber-400/50 rounded-xl p-3 flex items-center justify-between text-left"
        >
          <div className="text-xs text-amber-200 font-bold flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            {tL(
              lang,
              `${pendingCupDraws[0].cupName} ${pendingCupDraws[0].roundName} 现场抽签已开启！决定上下半区淘汰对阵`,
              `${displayLeague({ id: pendingCupDraws[0].cupId, name: pendingCupDraws[0].cupName }, 'en')} ${pendingCupDraws[0].roundName} live draw is open!`
            )}
          </div>
          <span className="text-xs font-bold text-amber-300 shrink-0">{tL(lang, '主持杯赛抽签 →', 'Host Cup Draw →')}</span>
        </button>
      )}

      {(state.pendingLoanDecisions?.length ?? 0) > 0 && (
        <button
          onClick={() => onOpenLoanDecision?.()}
          className="w-full bg-amber-500/18 border border-amber-400/60 rounded-xl p-3 flex items-center justify-between text-left"
        >
          <div className="text-xs text-amber-200 font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            {tL(
              lang,
              `租借期满买断条款待裁决（共 ${state.pendingLoanDecisions?.length} 名球员）：激活买断或退回原队`,
              `${state.pendingLoanDecisions?.length} loan buyout option(s) pending: trigger or return`
            )}
          </div>
          <span className="text-xs font-bold text-amber-300 shrink-0">{tL(lang, '立即裁决 →', 'Decide →')}</span>
        </button>
      )}

      {(() => {
        const unhappy = Object.values(state.players).filter(
          (p) => p.clubId === club.id && Boolean(p.unhappiness)
        );
        if (unhappy.length === 0) return null;
        const unhappyNames = unhappy
          .map((u) => displayPlayerName(u, lang))
          .slice(0, 2)
          .join(lang === 'en' ? ', ' : '、');
        return (
          <button
            onClick={() => onSelectPlayer(unhappy[0])}
            className="w-full bg-rose-500/15 border border-rose-400/50 rounded-xl p-3 flex items-center justify-between text-left"
          >
            <div className="text-xs text-rose-200 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              {tL(
                lang,
                `更衣室情绪警告：${unhappyNames} 对上场时间不满`,
                `Dressing-room alert: ${unhappyNames} unhappy with playing time`
              )}
            </div>
            <span className="text-xs font-bold text-rose-300 shrink-0">{tL(lang, '沟通处理 →', 'Discuss →')}</span>
          </button>
        );
      })()}

      {pendingJobOffers.length > 0 && (
        <button
          onClick={() => onGoToTab('club')}
          className="w-full bg-amber-500/15 border border-amber-400/50 rounded-xl p-3 flex items-center justify-between text-left"
        >
          <div className="text-xs text-amber-200 font-bold flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-amber-400" />
            {tL(
              lang,
              `收到 ${pendingJobOffers.length} 份俱乐部高薪执教邀请！点击查看跳槽机会`,
              `${pendingJobOffers.length} managerial job offer(s) waiting! Tap to review`
            )}
          </div>
          <span className="text-xs font-bold text-amber-300 shrink-0">{tL(lang, '查看 →', 'View →')}</span>
        </button>
      )}

      {pendingIncomingOffers.length > 0 && (
        <button
          onClick={() => onGoToTab('transfers', 'offers')}
          className="w-full bg-emerald-500/15 border border-emerald-500/40 rounded-xl p-3 flex items-center justify-between text-left"
        >
          <div className="text-xs text-emerald-200 font-semibold">
            {tL(
              lang,
              `您有 ${pendingIncomingOffers.length} 份待处理的转会/租借报价！`,
              `You have ${pendingIncomingOffers.length} pending transfer/loan offer(s)!`
            )}
          </div>
          <span className="text-xs font-bold text-emerald-400">{tL(lang, '处理 →', 'Review →')}</span>
        </button>
      )}

      {/* Compact 2-Column Core KPI Strip (Req #5) */}
      <div className="fm-dash-kpi grid grid-cols-2 gap-2">
        <button
          onClick={() => onGoToTab('competitions')}
          className="bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2 text-left hover:border-slate-700 transition flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
              <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />{' '}
              {league ? displayLeague(league, lang) : tL(lang, '联赛排名', 'League Table')}
            </div>
            <div className="text-sm font-black text-white mt-0.5">
              {(userRow?.played ?? 0) === 0 ? (
                <span className="text-[11px] font-semibold text-slate-400">
                  {tL(lang, '赛季未开始', 'Season not started')}
                </span>
              ) : (
                <>
                  {tL(lang, `第 ${rank || '-'} 名`, `#${rank || '-'}`)}{' '}
                  <span className="text-[11px] font-semibold text-slate-400">
                    {tL(lang, `(${userRow?.points ?? 0}分)`, `(${userRow?.points ?? 0} pts)`)}
                  </span>
                </>
              )}
            </div>
          </div>
          <span className="text-[10px] text-slate-400 shrink-0">
            {tL(
              lang,
              `${userRow?.won ?? 0}胜${userRow?.drawn ?? 0}平${userRow?.lost ?? 0}负`,
              `${userRow?.won ?? 0}W ${userRow?.drawn ?? 0}D ${userRow?.lost ?? 0}L`
            )}
          </span>
        </button>

        <button
          onClick={() => onGoToTab('tactics', 'finance')}
          className="bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2 text-left hover:border-slate-700 transition flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <Wallet className="w-3 h-3 text-sky-400 shrink-0" /> {tL(lang, '资金与预算', 'Club Finances')}
            </div>
            <div className="text-sm font-black text-white mt-0.5">{formatMoney(club.balance)}</div>
          </div>
          <span className="text-[10px] text-emerald-400 font-bold shrink-0">
            {tL(lang, '预算', 'Budget')} {formatMoney(club.transferBudget)}
          </span>
        </button>
      </div>

      {/* Clickable News & Media Inbox */}
      <div className="fm-news-box bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="fm-news-head px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-white flex items-center gap-1.5 min-w-0">
            <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">{tL(lang, '新闻与媒体中心', 'Inbox & Media Hub')}</span>
          </div>
          <button
            onClick={onMarkAllNewsRead}
            className="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-bold text-emerald-300"
          >
            {tL(lang, '一键全部已读', 'Mark All Read')}
            {unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </div>

        {/* Compact Channel Switcher: All FIRST, no misleading "(0)" count */}
        <div className="fm-subnav px-3 pt-2 pb-1.5 bg-slate-950/55 border-b border-slate-800/70 grid grid-cols-3 gap-1">
          {(
            [
              ['all', `${tL(lang, '全部', 'All')}${unreadCount > 0 ? ` (${unreadCount})` : ''}`],
              ['inbox', `${tL(lang, '收件箱', 'Inbox')}${unreadInboxCount > 0 ? ` (${unreadInboxCount})` : ''}`],
              ['portal', `${tL(lang, '日报', 'Digest')}${unreadPortalCount > 0 ? ` (${unreadPortalCount})` : ''}`]
            ] as const
          ).map(([ch, lbl]) => (
            <button
              key={ch}
              onClick={() => {
                setNewsChannel(ch);
                setNewsFilter('all');
              }}
              className={`py-1.5 rounded-lg text-xs font-bold transition ${
                newsChannel === ch
                  ? 'bg-emerald-600 text-white shadow'
                  : 'bg-slate-800/70 text-slate-400 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Single-row horizontal scrollable category strip (compact mobile height) */}
        <div className="fm-subnav px-3 py-1.5 border-b border-slate-800/70 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-slate-950/40">
          {(
            [
              ['all', tL(lang, '全部', 'All')],
              ['unread', unreadCount > 0 ? `${tL(lang, '未读', 'Unread')} ${unreadCount}` : tL(lang, '未读', 'Unread')],
              ['match', tL(lang, '战报', 'Matches')],
              ['transfer', tL(lang, '转会', 'Transfers')],
              ['staff', tL(lang, '职员医疗', 'Staff/Med')],
              ['scouting', tL(lang, '球探训练', 'Scouting')],
              ['analytics', tL(lang, '分析', 'Analytics')],
              ['finance', tL(lang, '财务', 'Finance')],
              ['award', tL(lang, '荣誉', 'Awards')],
              ['europe_draw', tL(lang, '抽签', 'Draws')],
              ['press', tL(lang, '发布会', 'Press')],
              ['manager', tL(lang, '管理', 'Admin')]
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setNewsFilter(k)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition ${
                newsFilter === k
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-800/70 text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="fm-news-list divide-y divide-slate-800/80 max-h-[400px] overflow-y-auto">
          {visibleNews.length === 0 && backgroundNews.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              {tL(lang, '该分类暂无新闻动态', 'No items in this category')}
            </div>
          ) : (
            visibleNews.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  onMarkNewsRead(item.id);
                  setReadingItemId(item.id);
                }}
                className={`fm-news-row w-full text-left p-3.5 flex items-center justify-between gap-3 hover:bg-slate-800/50 transition ${
                  item.importance === 'breaking' && !item.read
                    ? 'bg-amber-500/10'
                    : item.read
                      ? ''
                      : 'bg-emerald-500/5'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {!item.read && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block shrink-0" />
                    )}
                    {isItemActionRequired(item) ? (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-500 text-white shrink-0">
                        {tL(lang, '待处理', 'Action')}
                      </span>
                    ) : isItemOptionalSuggestion(item) ? (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 shrink-0">
                        {tL(lang, '建议', 'Tip')}
                      </span>
                    ) : null}
                    {newsTag(item.category)}
                    <span className="font-bold text-xs text-white truncate">{displayText(item.title)}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {displayText(item.senderName)} · {displayText(item.subtitle ?? item.body)}
                  </p>
                </div>
                <div className="text-right shrink-0 flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-500">{item.date.slice(5)}</span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </div>
              </button>
            ))
          )}
          {backgroundNews.length > 0 && (
            <button
              onClick={() => setShowBackground((v) => !v)}
              className="w-full text-left px-3.5 py-2.5 text-[11px] font-bold text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition flex items-center justify-between"
            >
              <span>
                {tL(
                  lang,
                  `背景资讯日报（球探/队医/训练等 ${backgroundNews.length} 条）`,
                  `Background digest (${backgroundNews.length} scouting/medical/training notes)`
                )}
              </span>
              <span>{showBackground ? tL(lang, '收起', 'Collapse') : tL(lang, '展开', 'Expand')}</span>
            </button>
          )}
        </div>
      </div>

      {readingItem && (
        <NewsReaderModal
          item={readingItem}
          state={state}
          onClose={() => setReadingItemId(null)}
          hasPrev={state.news.findIndex((n) => n.id === readingItem.id) > 0}
          hasNextUnread={state.news.some((n) => !n.read && n.id !== readingItem.id)}
          onPrevItem={() => {
            const idx = state.news.findIndex((n) => n.id === readingItem.id);
            if (idx > 0) {
              const prev = state.news[idx - 1];
              onMarkNewsRead(prev.id);
              setReadingItemId(prev.id);
            }
          }}
          onNextUnread={() => {
            const nextUnread = state.news.find((n) => !n.read && n.id !== readingItem.id);
            if (nextUnread) {
              onMarkNewsRead(nextUnread.id);
              setReadingItemId(nextUnread.id);
            }
          }}
          onAnswerPress={onAnswerPress}
          onResolveStaffAction={onResolveStaffAction}
          onSelectPlayer={onSelectPlayer}
          onSelectClub={onSelectClub}
          onNavigateTab={onGoToTab}
        />
      )}
    </div>
  );
};
