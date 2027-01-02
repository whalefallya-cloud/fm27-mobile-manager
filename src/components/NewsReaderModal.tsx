import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Briefcase, ChevronDown, ChevronUp, MessageSquare, Quote, ShieldAlert, User, X } from 'lucide-react';
import { pushBackHandler } from '../utils/nativeDisplay';
import { assetUrl } from '../utils/assetUrl';
import type { GameState, NewsItem, Player } from '../types/game';
import { formatCALabel, formatChineseDate, formatMoney, getCADisplay, shouldHideCA } from '../engine/utils';
import { displayClubName, displayClubString, displayPlayerName, displayText, formatDateLocalized, tL, useLang } from '../i18n';
import { ClubBadge } from './ClubBadge';
import { MatchReportVisual } from './MatchReportVisual';
import { buildNewsContextParagraphs } from '../engine/worldMemory';
import { PlayerAvatar } from './PlayerAvatar';

interface NewsReaderModalProps {
  item: NewsItem;
  state: GameState;
  onClose: () => void;
  onAnswerPress: (newsId: string, choiceIdx: number) => void;
  onResolveStaffAction?: (newsId: string, choiceIdx: number) => void;
  onSelectPlayer: (player: Player) => void;
  onSelectClub: (clubId: string) => void;
  onNavigateTab: (tab: 'tactics' | 'competitions' | 'transfers' | 'club', subTab?: string) => void;
  onPrevItem?: () => void;
  onNextUnread?: () => void;
  hasPrev?: boolean;
  hasNextUnread?: boolean;
}

export const NewsReaderModal: React.FC<NewsReaderModalProps> = ({
  item,
  state,
  onClose,
  onAnswerPress,
  onResolveStaffAction,
  onSelectPlayer,
  onSelectClub,
  onNavigateTab,
  onPrevItem,
  onNextUnread,
  hasPrev = false,
  hasNextUnread = false
}) => {
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const lang = useLang();
  const [showAllParas, setShowAllParas] = useState(false);
  useEffect(() => {
    setShowAllParas(false);
  }, [item.id]);
  const caGradeEn = (ca: number) =>
    ca >= 180 ? 'World-Class' : ca >= 165 ? 'Elite' : ca >= 150 ? 'Star' : ca >= 135 ? 'Top-Flight' : ca >= 120 ? 'Squad' : ca >= 100 ? 'Backup' : 'Prospect';
  const bannerImg = assetUrl(
    item.category === 'press'
      ? '/assets/press-room.jpg'
      : item.category === 'award'
        ? '/assets/trophy-cabinet.jpg'
        : '/assets/stadium-hero.jpg'
  );

  const bannerTint =
    item.category === 'injury'
      ? 'from-[#0b111e] via-rose-950/70 to-rose-900/30'
      : item.category === 'finance'
        ? 'from-[#0b111e] via-amber-950/70 to-amber-900/30'
        : item.category === 'transfer' || item.category === 'loan' || item.category === 'contract'
          ? 'from-[#0b111e] via-emerald-950/70 to-emerald-900/30'
          : item.category === 'europe_draw'
            ? 'from-[#0b111e] via-indigo-950/70 to-indigo-900/30'
            : item.category === 'board' || item.category === 'staff' || item.category === 'manager'
              ? 'from-[#0b111e] via-purple-950/70 to-purple-900/30'
              : 'from-[#0b111e] via-slate-950/60 to-transparent';

  const relatedFixture = item.relatedFixtureId
    ? state.fixtures.find((f) => f.id === item.relatedFixtureId)
    : undefined;
  const activeReport = item.matchReport ?? relatedFixture?.statsSummary;
  const reportHome = activeReport ? state.clubs[activeReport.homeClubId] : null;
  const reportAway = activeReport ? state.clubs[activeReport.awayClubId] : null;
  const relatedClubs = (item.relatedClubIds ?? [])
    .map((id) => state.clubs[id])
    .filter(Boolean);
  const relatedPlayers = (item.relatedPlayerIds ?? [])
    .map((id) => state.players[id])
    .filter(Boolean);
  // Title + lede + body structure: subtitle is the lede; stories stored
  // without paragraphs (direct generators, old saves) get ledger-grounded
  // context paragraphs at read time, in the reader's language.
  const contextParagraphs =
    item.paragraphs && item.paragraphs.length > 0
      ? []
      : buildNewsContextParagraphs(state, item, lang);
  const allParagraphs = [
    ...(item.paragraphs ?? []),
    ...contextParagraphs
  ];
  const visibleParagraphs = showAllParas ? allParagraphs : allParagraphs.slice(0, 2);
  const hiddenParaCount = Math.max(0, allParagraphs.length - visibleParagraphs.length);

  // Build grounded structured summary strip when item.richFacts is absent
  const summaryFacts: { label: string; value: string; tone: 'emerald' | 'amber' | 'rose' | 'sky' }[] =
    item.richFacts && item.richFacts.length > 0
      ? item.richFacts.map((f) => ({
          label: displayText(f.label),
          value: displayText(f.value),
          tone: (f.tone === 'emerald' || f.tone === 'amber' || f.tone === 'rose' || f.tone === 'sky' ? f.tone : 'sky')
        }))
      : (() => {
          const out: { label: string; value: string; tone: 'emerald' | 'amber' | 'rose' | 'sky' }[] = [];
          const userClub = state.clubs[state.userClubId];
          if (relatedFixture && relatedFixture.played) {
            out.push({
              label: tL(lang, '全场比分', 'Final Score'),
              value: `${relatedFixture.homeGoals ?? 0} - ${relatedFixture.awayGoals ?? 0}`,
              tone: 'emerald'
            });
          }
          if (relatedPlayers[0] && (item.category === 'transfer' || item.category === 'loan' || item.category === 'contract' || item.category === 'scouting')) {
            const rp = relatedPlayers[0];
            out.push({
              label: tL(lang, '球员估值', 'Market Value'),
              value: formatMoney(rp.marketValue),
              tone: 'sky'
            });
            if (userClub) {
              const withinBudget = rp.marketValue <= userClub.transferBudget;
              out.push({
                label: tL(lang, '我队预算', 'Our Budget'),
                value: formatMoney(userClub.transferBudget),
                tone: withinBudget ? 'emerald' : 'amber'
              });
            }
          } else if (relatedPlayers[0] && item.category === 'injury') {
            const rp = relatedPlayers[0];
            if (rp.injuryDays > 0) {
              out.push({
                label: tL(lang, '预计休战', 'Est. Out'),
                value: tL(lang, `${rp.injuryDays} 天`, `${rp.injuryDays} days`),
                tone: 'rose'
              });
            }
            if (rp.injuryType) {
              out.push({
                label: tL(lang, '伤情类型', 'Injury'),
                value: displayText(rp.injuryType),
                tone: 'amber'
              });
            }
          } else if (item.category === 'finance' && userClub) {
            out.push({
              label: tL(lang, '现金余额', 'Cash Balance'),
              value: formatMoney(userClub.balance),
              tone: userClub.balance >= 0 ? 'emerald' : 'rose'
            });
            out.push({
              label: tL(lang, '转会预算', 'Transfer Budget'),
              value: formatMoney(userClub.transferBudget),
              tone: 'sky'
            });
          }
          return out.slice(0, 3);
        })();

  return (
    <div className="fixed inset-0 z-50 bg-[#0b111e] flex flex-col overflow-hidden">
      {/* Full-screen Atmospheric Banner */}
      <div className="fm-preserve-dark relative h-48 sm:h-52 w-full shrink-0 overflow-hidden bg-slate-950 border-b border-slate-800">
        <img src={bannerImg} alt={displayText(item.title)} className="w-full h-full object-cover opacity-55" />
        <div className={`absolute inset-0 bg-gradient-to-t ${bannerTint}`} />
        <button
          onClick={onClose}
          className="absolute safe-floating-close right-3 z-20 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-950/90 text-slate-100 hover:bg-slate-800 border border-white/15 shadow-lg backdrop-blur"
          aria-label={tL(lang, '关闭新闻', 'Close article')}
        >
          <X className="w-5 h-5" />
        </button>
        <div className="absolute bottom-3 left-4 right-4 max-w-3xl mx-auto">
          <div className="text-[11px] font-bold text-emerald-400">
            {(() => {
              const dateLabel = lang === 'en' ? formatDateLocalized(item.date, lang) : formatChineseDate(item.date);
              const sub = displayText(item.subtitle ?? item.senderRole);
              return sub && !sub.includes(dateLabel) ? `${dateLabel} · ${sub}` : sub || dateLabel;
            })()}
          </div>
          <h3 className="text-lg sm:text-xl font-black text-white leading-snug mt-0.5">
            {displayText(item.title)}
          </h3>
        </div>
      </div>

      {/* Full-screen Scrollable Article Body */}
      <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
        <div className="flex items-center justify-between text-xs border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5 text-slate-300">
            <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center">
              <User className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <div className="font-bold text-white">{displayText(item.senderName)}</div>
              <div className="text-[11px] text-slate-400">{displayText(item.senderRole)}</div>
            </div>
          </div>
          {item.importance === 'breaking' && (
            <span className="px-2.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[11px] font-bold">
              {tL(lang, '重磅头条', 'BREAKING')}
            </span>
          )}
        </div>

        {/* Rich Structured FM Data Snapshot */}
        {summaryFacts.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {summaryFacts.map((fact, idx) => {
              const toneClass =
                fact.tone === 'emerald'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : fact.tone === 'amber'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                    : fact.tone === 'rose'
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                      : 'border-sky-500/35 bg-sky-500/10 text-sky-300';
              return (
                <div key={idx} className={`rounded-xl border px-3 py-2 ${toneClass}`}>
                  <div className="text-[10px] opacity-80">{fact.label}</div>
                  <div className="text-xs sm:text-sm font-black mt-0.5 truncate">{fact.value}</div>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-3 text-sm text-slate-200 leading-relaxed">
          {item.subtitle && (
            <p className="text-[13px] font-bold text-emerald-300 border-l-2 border-emerald-500/60 pl-3">
              {displayText(item.subtitle)}
            </p>
          )}
          <p className="font-semibold text-white">{displayText(item.body)}</p>
          {visibleParagraphs.map((para, i) => (
            <p key={i} className="text-slate-300">
              {displayText(para)}
            </p>
          ))}
          {allParagraphs.length > 2 && (
            <button
              type="button"
              onClick={() => setShowAllParas((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-bold text-sky-400 hover:underline"
            >
              {showAllParas
                ? tL(lang, '收起长文', 'Show less')
                : tL(lang, `展开其余 ${hiddenParaCount} 段细节`, `Read ${hiddenParaCount} more paragraph(s)`)}
              {showAllParas ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Visual Data Analytics Report & Timeline */}
        {activeReport && reportHome && reportAway && (
          <MatchReportVisual
            homeClub={reportHome}
            awayClub={reportAway}
            homeScore={relatedFixture?.homeGoals ?? 0}
            awayScore={relatedFixture?.awayGoals ?? 0}
            report={activeReport}
          />
        )}

        {/* Complete 11-Man Best XI Visual Grid */}
        {item.teamOfPeriod && item.teamOfPeriod.length > 0 && (
          <div className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-amber-300">
              <span>
                {tL(
                  lang,
                  `🏅 官方最佳 ${item.teamOfPeriod.length} 人大名单`,
                  `🏅 Official Team of the Period (${item.teamOfPeriod.length})`
                )}
              </span>
              <span className="text-[10px] text-slate-400 font-normal">
                {tL(lang, '点击球员可查看完整档案', 'Tap a player to view profile')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {item.teamOfPeriod.map((m, idx) => {
                const pl = state.players[m.targetId];
                const club = m.clubId ? state.clubs[m.clubId] : undefined;
                return (
                  <button
                    key={`${m.targetId}_${idx}`}
                    onClick={() => {
                      if (pl) onSelectPlayer(pl);
                    }}
                    className="flex items-start gap-2.5 px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-amber-400/50 text-left text-xs transition"
                  >
                    <span className="w-5 h-5 mt-1 rounded-md bg-amber-500/15 text-amber-300 font-black text-[10px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    {pl && (
                      <div className="shrink-0 mt-0.5">
                        <PlayerAvatar
                          avatar={pl.avatar}
                          primaryColor={club?.primaryColor}
                          secondaryColor={club?.secondaryColor}
                          size="sm"
                          playerKey={pl.englishName ?? pl.name}
                          playerId={pl.id}
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white truncate">
                          {pl ? displayPlayerName(pl, lang) : displayPlayerName({ name: m.name }, lang)}
                        </span>
                        <span className="font-black text-emerald-400 text-[11px] shrink-0">
                          {tL(lang, `${m.score}分`, `${m.score} pts`)}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {m.positionLabel} · {club ? displayClubName(club, false, lang) : displayClubString(m.clubName, lang)}
                      </div>
                      <div className="text-[10px] text-slate-500 leading-snug">
                        {m.statSummary}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {item.quote && (
          <blockquote className="p-3.5 rounded-xl bg-emerald-500/10 border-l-4 border-emerald-400 text-xs sm:text-sm text-emerald-200 italic flex items-start gap-2">
            <Quote className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{displayText(item.quote)}</span>
          </blockquote>
        )}

        {/* Clickable Related Clubs & Players */}
        {(relatedClubs.length > 0 || relatedPlayers.length > 0) && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-slate-400">
              {tL(
                lang,
                '新闻提及俱乐部与球员（点击任意俱乐部可查主队/球探 · 点击球员查档案）',
                'Mentioned Clubs & Players (Tap to inspect or scout)'
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {relatedClubs.map((c) => (
                <button
                  key={c.id}
                  onClick={() => onSelectClub(c.id)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-600/20 border border-slate-700 hover:border-emerald-400 flex items-center gap-1.5 text-xs text-slate-100 font-bold transition"
                >
                  <ClubBadge club={c} size="xs" />
                  <span>{displayClubName(c, false, lang)}</span>
                  <span className="text-[10px] text-emerald-400">{tL(lang, '查看主队 ›', 'Inspect ›')}</span>
                </button>
              ))}
              {relatedPlayers.map((p) => {
                const c = p.clubId ? state.clubs[p.clubId] : null;
                return (
                  <button
                    key={p.id}
                    onClick={() => onSelectPlayer(p)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-sky-600/20 border border-slate-700 hover:border-sky-400 flex items-center gap-1.5 text-xs text-white font-bold transition"
                  >
                    <PlayerAvatar
                      avatar={p.avatar}
                      primaryColor={c?.primaryColor}
                      secondaryColor={c?.secondaryColor}
                      size="sm"
                      playerKey={p.englishName ?? p.name}
                      playerId={p.id}
                    />
                    <span>{displayPlayerName(p, lang)}</span>
                    <span className="text-[10px] text-amber-300">
                      {(() => {
                        const cd = getCADisplay(p, p.clubId === state.userClubId);
                        if (shouldHideCA()) {
                          return cd.unlockedExact
                            ? lang === 'en'
                              ? caGradeEn(p.ca)
                              : formatCALabel(p.ca, { compact: true })
                            : lang === 'en'
                              ? 'Unscouted'
                              : cd.shortLabel;
                        }
                        return cd.unlockedExact ? `CA ${p.ca}` : tL(lang, cd.shortLabel, 'Unscouted');
                      })()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Interactive Staff Delegation Workflow (DoF / Chief Scout / Head Physio / Chief Analyst) */}
        {item.staffAction && (
          <div className="bg-slate-900/85 border border-emerald-500/35 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                <Briefcase className="w-4 h-4" /> {tL(lang, '高层职员事务委派与亲理决策', 'Backroom Delegation & Manager Action')}
              </div>
              {item.staffAction.needsManagerFollowUp && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" /> {tL(lang, '委派遇阻 · 需主帅亲自出面', 'Stalled · Manager Needed')}
                </span>
              )}
            </div>
            <div className="space-y-2">
              {item.staffAction.options.map((opt, idx) => {
                const resolved = item.staffAction!.resolvedIndex !== undefined;
                const picked = item.staffAction!.resolvedIndex === idx;
                return (
                  <button
                    key={opt.id}
                    disabled={resolved || !onResolveStaffAction}
                    onClick={() => onResolveStaffAction?.(item.id, idx)}
                    className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                      picked
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-200'
                        : resolved
                          ? 'bg-slate-950/60 border-slate-800 text-slate-500'
                          : 'bg-slate-800/85 hover:bg-slate-800 border-slate-700 text-white'
                    }`}
                  >
                    <div className="font-bold flex items-center justify-between gap-2">
                      <span>{displayText(opt.label)}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                          opt.kind === 'delegate'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {opt.kind === 'delegate'
                          ? tL(lang, '委派高层', 'Delegate')
                          : tL(lang, '主教练亲理', 'Handle Personally')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">{displayText(opt.summaryHint)}</div>
                  </button>
                );
              })}
            </div>
            {item.staffAction.outcomeNote && (
              <div
                className={`p-3 rounded-xl border text-xs leading-relaxed ${
                  item.staffAction.needsManagerFollowUp
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                    : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                }`}
              >
                {displayText(item.staffAction.outcomeNote)}
                {item.staffAction.needsManagerFollowUp &&
                  item.staffAction.targetPlayerId &&
                  state.players[item.staffAction.targetPlayerId] && (
                    <button
                      onClick={() => {
                        const targetP = state.players[item.staffAction!.targetPlayerId!];
                        onClose();
                        if (targetP) onSelectPlayer(targetP);
                      }}
                      className="mt-2 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] block"
                    >
                      {tL(lang, '主教练立即亲自接手谈判 / 处置 →', 'Take Over Personally →')}
                    </button>
                  )}
              </div>
            )}
          </div>
        )}

        {/* Interactive Press Conference Choices inside news item */}
        {item.pressChoices && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4" /> {tL(lang, '主教练公开回应发言', 'Manager Response')}
            </div>
            {item.pressChoices.map((ch, idx) => {
              const answered = item.pressAnsweredIndex !== undefined;
              const picked = item.pressAnsweredIndex === idx;
              return (
                <button
                  key={idx}
                  disabled={answered}
                  onClick={() => onAnswerPress(item.id, idx)}
                  className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                    picked
                      ? 'bg-emerald-600/25 border-emerald-500 text-emerald-200'
                      : answered
                        ? 'bg-slate-950/60 border-slate-800 text-slate-500'
                        : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <div className="font-semibold">{displayText(ch.label)}</div>
                  <div className="text-[10px] text-emerald-400 mt-1">{displayText(ch.effectText)}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Actions with FM27 Prev / Next Unread rapid reading */}
      <div className="px-4 py-3 bg-slate-950 border-t border-slate-800 shrink-0">
        <div className="max-w-3xl mx-auto flex gap-2 flex-wrap sm:flex-nowrap">
          {onPrevItem && (
            <button
              onClick={onPrevItem}
              disabled={!hasPrev}
              className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-bold flex items-center gap-1 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {tL(lang, '上一篇', 'Prev')}
            </button>
          )}
          {item.actionTab && (
            <button
              onClick={() => {
                onClose();
                onNavigateTab(item.actionTab!, item.actionSubTab);
              }}
              className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 min-w-[140px]"
            >
              <span>{item.actionLabel ? displayText(item.actionLabel) : tL(lang, '前往对应板块处理', 'Go to Section')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {onNextUnread && (
            <button
              onClick={onNextUnread}
              disabled={!hasNextUnread}
              className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 shrink-0"
            >
              {tL(lang, '下一未读', 'Next Unread')} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold shrink-0"
          >
            {tL(lang, '关闭', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
};
