import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  FastForward,
  Layers,
  Megaphone,
  Pause,
  Play,
  SkipForward,
  Sliders,
  Trophy
} from 'lucide-react';
import type {
  Club,
  Fixture,
  FormationId,
  LiveMatchState,
  Mentality,
  Player,
  Tactics
} from '../types/game';
import {
  applyLiveSubstitution,
  buildMatchReportData,
  deliverTeamTalk,
  kickoffPreMatch,
  LOCKER_ROOM_SHOUTS,
  quickSimulateMatch,
  resumeSecondHalf,
  stepLiveMatch,
  swapLivePitchPlayers,
  syncPreMatchLineup
} from '../engine/matchEngine';
import { FORMATIONS } from '../data/formations';
import { ClubBadge } from './ClubBadge';
import { Match3D } from './Match3D';
import { MatchReportVisual } from './MatchReportVisual';
import { Pitch2D } from './Pitch2D';
import { captureMatchSnapshot, type MatchFrameBuffer } from '../utils/ballInterpolation';
import {
  formatCALabel,
  formatChineseDate,
  getConditionArrowMeta,
  getDetailedRoleFit,
  getDetailedRoleLabel,
  positionColor,
  positionLabel,
  shouldHideCA
} from '../engine/utils';
import { getUserPreferences } from '../utils/userPreferences';
import { displayClubName, displayPlayerName, formatDateLocalized, tL, useLang } from '../i18n';
import { displayLeague, MENTALITY_EN, POSITION_EN, ROLE_EN } from '../i18n/gameLabels';

interface LiveMatchModalProps {
  fixture: Fixture;
  initialMatch: LiveMatchState;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  userClubId: string;
  managerManMgmt: number;
  managerAttrs?: { tactical?: number; fitnessCoaching?: number };
  onUpdateUserTactics: (patch: Partial<Tactics>) => void;
  onCompleteMatch: (finalMatch: LiveMatchState) => void;
}

export const LiveMatchModal: React.FC<LiveMatchModalProps> = ({
  fixture,
  initialMatch,
  clubs,
  players,
  userClubId,
  managerManMgmt,
  managerAttrs,
  onUpdateUserTactics,
  onCompleteMatch
}) => {
  const lang = useLang();
  const caGradeEn = (ca: number) =>
    ca >= 180 ? 'World-Class' : ca >= 165 ? 'Elite' : ca >= 150 ? 'Star' : ca >= 135 ? 'Top-Flight' : ca >= 120 ? 'Squad' : ca >= 100 ? 'Backup' : 'Prospect';
  const [match, setMatch] = useState<LiveMatchState>(() => structuredClone(initialMatch));
  const frameRef = useRef<MatchFrameBuffer>({
    prev: null,
    curr: structuredClone(initialMatch),
    lastTickAt: performance.now(),
    tickMs: 420
  });
  // Sync frameRef whenever user-driven match actions replace `match` (kickoff/subs/halftime/skip)
  useEffect(() => {
    if (frameRef.current.curr !== match) {
      frameRef.current.prev = captureMatchSnapshot(frameRef.current.curr);
      frameRef.current.curr = match;
      frameRef.current.lastTickAt = performance.now();
    }
  }, [match]);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [speed, setSpeed] = useState<0 | 0.5 | 1 | 2 | 4>(() => getUserPreferences().defaultMatchSpeed);
  const [activeTab, setActiveTab] = useState<'commentary' | 'stats' | 'subs' | 'tactics'>('commentary');
  const [selectedSwap, setSelectedSwap] = useState<{
    group: 'pitch' | 'bench' | 'reserve';
    id: string;
  } | null>(null);

  const homeClub = clubs[fixture.homeClubId];
  const awayClub = clubs[fixture.awayClubId];
  const isUserHome = userClubId === homeClub.id;
  const userClub = clubs[userClubId];

  useEffect(() => {
    if (speed === 0) return;
    if (match.phase === 'fulltime' || match.phase === 'halftime' || match.phase === 'pre_match') {
      return;
    }

    // Crisp broadcast match pacing (~2.6x faster than previous 1100ms):
    // 1x = 420ms/tick (~1m 53s full match)
    // 0.5x = 750ms/tick, 2x = 210ms/tick (~56s), 4x = 95ms/tick (~25s)
    const recentHighlight =
      match.lastEventFlash && Date.now() - match.lastEventFlash.timestamp < 2000;
    const baseMs = speed === 0.5 ? 750 : speed === 1 ? 420 : speed === 2 ? 210 : 95;
    const intervalMs = recentHighlight && speed <= 2 ? Math.round(baseMs * 1.2) : baseMs;
    frameRef.current.tickMs = intervalMs;
    const timer = window.setInterval(() => {
      const prev = frameRef.current.curr;
      if (prev.phase === 'fulltime' || prev.phase === 'halftime') return;

      const prevMinute = prev.minute;
      const prevHomeScore = prev.homeScore;
      const prevAwayScore = prev.awayScore;
      const prevEventsLen = prev.events.length;
      const prevPhase = prev.phase;
      const prevFlashTs = prev.lastEventFlash?.timestamp;
      const prevCarrier = prev.ballCarrierId;

      const snap = captureMatchSnapshot(prev);
      const next: LiveMatchState = {
        ...prev,
        homePlayers: prev.homePlayers.map((p) => ({ ...p })),
        awayPlayers: prev.awayPlayers.map((p) => ({ ...p })),
        events: prev.events.slice(),
        ballFlight: prev.ballFlight ? { ...prev.ballFlight } : undefined
      };
      stepLiveMatch(next, clubs, players, fixture, userClubId, managerAttrs);

      frameRef.current.prev = snap;
      frameRef.current.curr = next;
      frameRef.current.lastTickAt = performance.now();
      frameRef.current.tickMs = intervalMs;

      // Only trigger React re-render when visible HUD state meaningfully changes!
      if (
        next.minute !== prevMinute ||
        next.homeScore !== prevHomeScore ||
        next.awayScore !== prevAwayScore ||
        next.events.length !== prevEventsLen ||
        next.phase !== prevPhase ||
        next.lastEventFlash?.timestamp !== prevFlashTs ||
        next.ballCarrierId !== prevCarrier
      ) {
        setMatch(next);
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [speed, match.phase, match.lastEventFlash?.timestamp, clubs, players, fixture, userClubId]);

  const performPreMatchBenchSwap = (pitchId: string, benchId: string) => {
    const newLineup = [...userClub.tactics.lineup];
    const newBench = [...userClub.tactics.bench];
    const lIdx = newLineup.indexOf(pitchId);
    const bIdx = newBench.indexOf(benchId);
    if (lIdx !== -1 && bIdx !== -1) {
      newLineup[lIdx] = benchId;
      newBench[bIdx] = pitchId;
      onUpdateUserTactics({ lineup: newLineup, bench: newBench });
      setMatch((prev) => {
        const next = structuredClone(prev);
        const updatedClubs = {
          ...clubs,
          [userClubId]: {
            ...userClub,
            tactics: { ...userClub.tactics, lineup: newLineup, bench: newBench }
          }
        };
        syncPreMatchLineup(next, updatedClubs, players);
        return next;
      });
    }
    setSelectedSwap(null);
  };

  const performPreMatchPitchSwap = (playerAId: string, playerBId: string) => {
    const newLineup = [...userClub.tactics.lineup];
    const idxA = newLineup.indexOf(playerAId);
    const idxB = newLineup.indexOf(playerBId);
    if (idxA !== -1 && idxB !== -1) {
      const tmp = newLineup[idxA];
      newLineup[idxA] = newLineup[idxB];
      newLineup[idxB] = tmp;
      onUpdateUserTactics({ lineup: newLineup });
      setMatch((prev) => {
        const next = structuredClone(prev);
        const updatedClubs = {
          ...clubs,
          [userClubId]: {
            ...userClub,
            tactics: { ...userClub.tactics, lineup: newLineup }
          }
        };
        syncPreMatchLineup(next, updatedClubs, players);
        return next;
      });
    }
    setSelectedSwap(null);
  };

  const handleDeliverTalk = (period: 'pre_match' | 'halftime', shoutId: string) => {
    setMatch((prev) => {
      const next = structuredClone(prev);
      deliverTeamTalk(next, clubs, userClubId, period, shoutId, managerManMgmt);
      return next;
    });
  };

  const handleKickoff = () => {
    setMatch((prev) => {
      const next = structuredClone(prev);
      syncPreMatchLineup(next, clubs, players);
      kickoffPreMatch(next, clubs);
      return next;
    });
    setSpeed(1);
  };

  const handleResumeSecondHalf = () => {
    setMatch((prev) => {
      const next = structuredClone(prev);
      resumeSecondHalf(next, clubs);
      return next;
    });
    if (speed === 0) setSpeed(1);
  };

  const handleSkipToFulltime = () => {
    setMatch((prev) => {
      const next = structuredClone(prev);
      if (next.phase === 'pre_match') {
        syncPreMatchLineup(next, clubs, players);
        kickoffPreMatch(next, clubs);
      }
      return quickSimulateMatch(fixture, clubs, players, next);
    });
  };

  const performPreMatchReserveSwap = (targetGroup: 'pitch' | 'bench', targetId: string, reserveId: string) => {
    const newLineup = [...userClub.tactics.lineup];
    const newBench = [...userClub.tactics.bench];
    if (targetGroup === 'pitch') {
      const idx = newLineup.indexOf(targetId);
      if (idx !== -1) newLineup[idx] = reserveId;
    } else {
      const idx = newBench.indexOf(targetId);
      if (idx !== -1) newBench[idx] = reserveId;
    }
    onUpdateUserTactics({ lineup: newLineup, bench: newBench });
    setMatch((prev) => {
      const next = structuredClone(prev);
      const updatedClubs = {
        ...clubs,
        [userClubId]: {
          ...userClub,
          tactics: { ...userClub.tactics, lineup: newLineup, bench: newBench }
        }
      };
      syncPreMatchLineup(next, updatedClubs, players);
      return next;
    });
    setSelectedSwap(null);
  };

  const handlePitchPlayerClick = (pitchPlayerId: string) => {
    if (match.phase === 'fulltime') return;
    if (!selectedSwap) {
      setSelectedSwap({ group: 'pitch', id: pitchPlayerId });
      return;
    }
    if (selectedSwap.group === 'pitch') {
      if (selectedSwap.id === pitchPlayerId) {
        setSelectedSwap(null);
        return;
      }
      if (match.phase === 'pre_match') {
        performPreMatchPitchSwap(selectedSwap.id, pitchPlayerId);
      } else {
        setMatch((prev) => {
          const next = structuredClone(prev);
          swapLivePitchPlayers(next, userClubId, selectedSwap.id, pitchPlayerId);
          return next;
        });
        setSelectedSwap(null);
      }
      return;
    }
    if (selectedSwap.group === 'reserve') {
      if (match.phase === 'pre_match') {
        performPreMatchReserveSwap('pitch', pitchPlayerId, selectedSwap.id);
      }
      return;
    }
    // selectedSwap.group === 'bench' -> instant sub into pitchPlayerId slot!
    if (match.phase === 'pre_match') {
      performPreMatchBenchSwap(pitchPlayerId, selectedSwap.id);
    } else if (userSubsUsed < 5) {
      setMatch((prev) => {
        const next = structuredClone(prev);
        applyLiveSubstitution(next, userClubId, pitchPlayerId, selectedSwap.id, players);
        return next;
      });
      setSelectedSwap(null);
    }
  };

  const handleBenchPlayerClick = (benchPlayerId: string) => {
    if (match.phase === 'fulltime') return;
    if (!selectedSwap) {
      setSelectedSwap({ group: 'bench', id: benchPlayerId });
      return;
    }
    if (selectedSwap.group === 'bench') {
      setSelectedSwap(selectedSwap.id === benchPlayerId ? null : { group: 'bench', id: benchPlayerId });
      return;
    }
    if (selectedSwap.group === 'reserve') {
      if (match.phase === 'pre_match') {
        performPreMatchReserveSwap('bench', benchPlayerId, selectedSwap.id);
      }
      return;
    }
    // selectedSwap.group === 'pitch' -> sub benchPlayerId in for selectedSwap.id
    if (match.phase === 'pre_match') {
      performPreMatchBenchSwap(selectedSwap.id, benchPlayerId);
    } else if (userSubsUsed < 5) {
      setMatch((prev) => {
        const next = structuredClone(prev);
        applyLiveSubstitution(next, userClubId, selectedSwap.id, benchPlayerId, players);
        return next;
      });
      setSelectedSwap(null);
    }
  };

  const handleReservePlayerClick = (reservePlayerId: string) => {
    if (match.phase !== 'pre_match') return;
    if (!selectedSwap) {
      setSelectedSwap({ group: 'reserve', id: reservePlayerId });
      return;
    }
    if (selectedSwap.group === 'reserve') {
      setSelectedSwap(selectedSwap.id === reservePlayerId ? null : { group: 'reserve', id: reservePlayerId });
      return;
    }
    performPreMatchReserveSwap(selectedSwap.group, selectedSwap.id, reservePlayerId);
  };

  const userPitchPlayers = (isUserHome ? match.homePlayers : match.awayPlayers).filter(
    (p) => !p.subbedOut
  );
  const userBenchIds = isUserHome ? match.homeBenchIds : match.awayBenchIds;
  const userSubsUsed = isUserHome ? match.homeSubsUsed : match.awaySubsUsed;
  const preMatchReserves =
    match.phase === 'pre_match'
      ? Object.values(players)
          .filter(
            (p) =>
              p.clubId === userClubId &&
              !p.isYouth &&
              p.injuryDays === 0 &&
              p.suspendedMatches === 0 &&
              !userClub.tactics.lineup.includes(p.id) &&
              !userBenchIds.includes(p.id)
          )
          .sort((a, b) => b.ca - a.ca)
      : [];

  const phaseText =
    match.phase === 'pre_match'
      ? tL(lang, '赛前更衣室备战', 'Pre-Match Dressing Room')
      : match.phase === 'halftime'
        ? tL(lang, '中场休息', 'Half-Time')
        : match.phase === 'fulltime'
          ? tL(lang, '全场比赛结束', 'Full-Time')
          : match.phase === 'extra_time'
            ? tL(
                lang,
                `加时 ${match.minute > 120 ? `120+${match.minute - 120}` : match.minute}'`,
                `ET ${match.minute > 120 ? `120+${match.minute - 120}` : match.minute}'`
              )
            : match.phase === 'first_half' && match.minute > 45
              ? `45+${match.minute - 45}'`
              : match.phase === 'second_half' && match.minute > 90
                ? `90+${match.minute - 90}'`
                : `${match.minute}'`;

  const momentumPct = Math.max(5, Math.min(95, 50 + (match.momentum ?? 0) * 0.45));
  const homeShort = displayClubName(homeClub, true, lang);
  const awayShort = displayClubName(awayClub, true, lang);

  return (
    <div className="fixed inset-0 z-50 bg-[#090e1a] flex flex-col overflow-hidden">
      <div className="bg-slate-950/95 border-b border-slate-800 px-3 pb-2.5 safe-modal-top">
        <div className="max-w-2xl mx-auto flex items-center justify-between text-[11px] mb-1.5">
          <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            {displayLeague({ id: fixture.competitionId, name: match.competitionName }, lang)} ·{' '}
            {lang === 'en' ? formatDateLocalized(fixture.date, lang) : formatChineseDate(fixture.date)}
          </span>
          <div className="flex gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
            <button
              onClick={() => setViewMode('3d')}
              className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
                viewMode === '3d' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              <Box className="w-3 h-3" /> {tL(lang, '3D实况', '3D Live')}
            </button>
            <button
              onClick={() => setViewMode('2d')}
              className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
                viewMode === '2d' ? 'bg-sky-600 text-white' : 'text-slate-400'
              }`}
            >
              <Layers className="w-3 h-3" /> {tL(lang, '2D战术', '2D Pitch')}
            </button>
          </div>
        </div>

        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <ClubBadge club={homeClub} size="sm" />
            <span className="font-bold text-sm text-white truncate">{homeShort}</span>
          </div>

          <div className="flex flex-col items-center shrink-0 px-3">
            <div className="text-2xl font-black tracking-wider text-white bg-slate-900 px-3.5 py-0.5 rounded-xl border border-slate-700/80">
              {match.homeScore} <span className="text-slate-500">:</span> {match.awayScore}
            </div>
            <span className="text-[11px] font-bold text-amber-400 mt-0.5">
              {phaseText}
              {match.penaltiesResult
                ? tL(
                    lang,
                    ` (点球 ${match.penaltiesResult.home}-${match.penaltiesResult.away})`,
                    ` (Pens ${match.penaltiesResult.home}-${match.penaltiesResult.away})`
                  )
                : ''}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
            <span className="font-bold text-sm text-white truncate text-right">
              {awayShort}
            </span>
            <ClubBadge club={awayClub} size="sm" />
          </div>
        </div>
        {/* Real-time Match Momentum HUD */}
        <div className="max-w-2xl mx-auto mt-1.5 flex items-center gap-2 text-[9.5px] text-slate-400">
          <span className="shrink-0">{tL(lang, '势能', 'Momentum')}</span>
          <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${momentumPct}%`,
                backgroundColor: homeClub.primaryColor || '#10b981'
              }}
            />
            <div
              className="h-full flex-1 transition-all duration-300"
              style={{
                backgroundColor: awayClub.primaryColor || '#0ea5e9'
              }}
            />
          </div>
          <span className="shrink-0 font-bold text-slate-300">
            {Math.abs(match.momentum ?? 0) < 8
              ? tL(lang, '均势', 'Even')
              : (match.momentum ?? 0) > 0
                ? tL(lang, `${homeShort}占优`, `${homeShort} on top`)
                : tL(lang, `${awayShort}占优`, `${awayShort} on top`)}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 max-w-2xl w-full mx-auto space-y-3">
        {viewMode === '3d' ? (
          <Match3D match={match} homeClub={homeClub} awayClub={awayClub} speed={speed} frameRef={frameRef} />
        ) : (
          <Pitch2D match={match} homeClub={homeClub} awayClub={awayClub} speed={speed} frameRef={frameRef} />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl p-2">
          {match.phase === 'pre_match' ? (
            <button
              onClick={handleKickoff}
              className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5"
            >
              <Play className="w-4 h-4" /> {tL(lang, '确认首发并开球（3D直播）', 'Confirm XI & Kick Off')}
            </button>
          ) : match.phase === 'halftime' ? (
            <button
              onClick={handleResumeSecondHalf}
              className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Play className="w-4 h-4" /> {tL(lang, '开始下半场', 'Start Second Half')}
            </button>
          ) : match.phase === 'fulltime' ? (
            <button
              onClick={() => onCompleteMatch(match)}
              className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
            >
              {tL(lang, '确认赛果并返回日历', 'Confirm Result & Continue')}
            </button>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setSpeed(speed === 0 ? 1 : 0)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                    speed === 0
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {speed === 0 ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {speed === 0 ? tL(lang, '继续', 'Resume') : tL(lang, '暂停', 'Pause')}
                </button>
                {([0.5, 1, 2, 4] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                      speed === s
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
              <button
                onClick={handleSkipToFulltime}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1"
              >
                <SkipForward className="w-3.5 h-3.5" /> {tL(lang, '跳过剩余', 'Skip to FT')}
              </button>
            </>
          )}
        </div>

        {/* Locker Room Shout Banner (Pre-Match or Halftime!) */}
        {(match.phase === 'pre_match' || match.phase === 'halftime') && (
          <div className="bg-slate-900/90 border border-amber-500/30 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-300 flex items-center gap-1.5">
                <Megaphone className="w-4 h-4" />
                {match.phase === 'pre_match'
                  ? tL(lang, '赛前更衣室动员（鼓舞士气，直面即将打响的对决）', 'Pre-Match Team Talk')
                  : tL(lang, '中场更衣室部署（针对上半场表现激励或敲打全队）', 'Half-Time Team Talk')}
              </span>
            </div>

            {((match.phase === 'pre_match' && match.userPreMatchShout) ||
              (match.phase === 'halftime' && match.userHalftimeShout)) ? (
              (() => {
                const shout =
                  match.phase === 'pre_match' ? match.userPreMatchShout! : match.userHalftimeShout!;
                const boxCls =
                  shout.sentiment === 'positive'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : shout.sentiment === 'negative'
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300';
                return (
                  <div className={`p-2.5 rounded-lg border text-xs ${boxCls}`}>
                    <div className="font-bold">🗣️ {shout.label}</div>
                    <div className="text-[11px] mt-0.5">{shout.effectText}</div>
                  </div>
                );
              })()
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {LOCKER_ROOM_SHOUTS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => handleDeliverTalk(match.phase as 'pre_match' | 'halftime', s.id)}
                    className="text-left p-2 rounded-lg bg-slate-800/80 hover:bg-amber-500/20 border border-slate-700 hover:border-amber-400 transition"
                  >
                    <div className="text-xs font-bold text-white">{s.label}</div>
                    <div className="text-[10px] text-slate-400">{s.desc}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
          {(
            [
              ['commentary', tL(lang, '实况解说', 'Commentary')],
              ['stats', tL(lang, '技术统计', 'Stats')],
              ['subs', tL(lang, `换人 (${userSubsUsed}/5)`, `Subs (${userSubsUsed}/5)`)],
              ['tactics', tL(lang, '临场战术', 'Tactics')]
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === key
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'commentary' && (
          <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-2.5 space-y-2 max-h-60 overflow-y-auto">
            {match.events.map((evt) => {
              const isGoal = evt.type === 'goal' || evt.type === 'penalty_scored';
              const isCard = evt.type === 'yellow' || evt.type === 'red';
              const badge =
                isGoal
                  ? { label: 'GOAL', cls: 'bg-emerald-500 text-slate-950' }
                  : evt.type === 'red'
                    ? { label: tL(lang, '红牌', 'RED'), cls: 'bg-rose-500 text-white' }
                    : evt.type === 'yellow'
                      ? { label: tL(lang, '黄牌', 'YEL'), cls: 'bg-amber-400 text-slate-950' }
                      : evt.type === 'woodwork'
                        ? { label: tL(lang, '中框', 'POST'), cls: 'bg-orange-500 text-white' }
                        : evt.type === 'offside'
                          ? { label: 'VAR', cls: 'bg-sky-500 text-slate-950' }
                          : evt.type === 'shot_saved'
                            ? { label: tL(lang, '扑救', 'SAVE'), cls: 'bg-indigo-500/80 text-white' }
                            : null;
              return (
                <div
                  key={evt.id}
                  className={`text-xs px-2.5 py-2 rounded-xl border flex items-start gap-2.5 transition ${
                    isGoal
                      ? 'bg-gradient-to-r from-emerald-500/20 via-emerald-500/10 to-transparent border-emerald-500/50 text-emerald-100 font-semibold shadow-sm'
                      : isCard
                        ? evt.type === 'red'
                          ? 'bg-rose-500/15 border-rose-500/45 text-rose-200'
                          : 'bg-amber-500/10 border-amber-500/35 text-amber-100'
                        : evt.isHighlight
                          ? 'bg-slate-800/95 border-slate-600/70 text-slate-100'
                          : 'bg-slate-900/60 border-slate-800/80 text-slate-300'
                  }`}
                >
                  <span
                    className={`font-mono font-black text-[10px] px-1.5 py-0.5 rounded-md shrink-0 min-w-[34px] text-center ${
                      isGoal
                        ? 'bg-emerald-500/30 text-emerald-200'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {evt.minute}&apos;
                  </span>
                  <div className="flex-1 min-w-0 leading-relaxed flex items-start gap-1.5 flex-wrap">
                    {badge && (
                      <span className={`text-[9px] font-black px-1.5 py-0.5 rounded shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    )}
                    <span>{evt.text}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'stats' && (
          <MatchReportVisual
            homeClub={homeClub}
            awayClub={awayClub}
            homeScore={match.homeScore}
            awayScore={match.awayScore}
            report={buildMatchReportData(match, clubs, players)}
          />
        )}

        {activeTab === 'subs' && (
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>
                {selectedSwap?.group === 'pitch'
                  ? tL(lang, '已选中场上球员：点击另一名首发直接互换位置，或点击替补/大名单球员换人', 'Starter selected: tap another starter to swap, or a sub/reserve to replace')
                  : selectedSwap?.group === 'bench'
                    ? tL(lang, '已选中替补球员：点击场上首发直接换人，或点击大名单外球员调整替补席', 'Sub selected: tap a starter to substitute, or a reserve to swap bench')
                    : selectedSwap?.group === 'reserve'
                      ? tL(lang, '已选中大名单外球员：点击首发或替补席任意人选即可加入本场阵容', 'Reserve selected: tap any starter or sub to call up')
                      : tL(lang, `支持首发直接互换位置 / 先选替补或大名单外球员再换入（已换 ${userSubsUsed}/5）`, `Tap players to swap positions or make subs (${userSubsUsed}/5 used)`)}
              </span>
              {selectedSwap && (
                <button
                  onClick={() => setSelectedSwap(null)}
                  className="text-amber-400 font-semibold shrink-0 ml-2"
                >
                  {tL(lang, '取消选择', 'Cancel')}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">
                {tL(lang, '场上阵容（点击可选中/互换/换下）', 'On Pitch (Tap to select / swap / sub off)')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {userPitchPlayers.map((mp) => {
                  const selected = selectedSwap?.group === 'pitch' && selectedSwap.id === mp.playerId;
                  const canSwapTarget =
                    selectedSwap !== null &&
                    !selected &&
                    !mp.redCard &&
                    match.phase !== 'fulltime' &&
                    (selectedSwap.group === 'pitch' || match.phase === 'pre_match' || userSubsUsed < 5);
                  const livePlayerObj = players[mp.playerId];
                  return (
                    <button
                      key={mp.playerId}
                      disabled={mp.redCard || match.phase === 'fulltime'}
                      onClick={() => handlePitchPlayerClick(mp.playerId)}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs text-left transition ${
                        selected
                          ? 'bg-amber-500/25 border-amber-400 text-white ring-1 ring-amber-400/50'
                          : canSwapTarget
                            ? 'bg-emerald-500/15 border-emerald-500/45 text-white hover:bg-emerald-500/25'
                            : 'bg-slate-800/70 border-slate-700/70 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${positionColor(
                            mp.position
                          )}`}
                        >
                          {lang === 'en'
                            ? mp.detailedRole
                              ? ROLE_EN[mp.detailedRole]
                              : POSITION_EN[mp.position]
                            : mp.detailedRole
                              ? getDetailedRoleLabel(mp.detailedRole)
                              : positionLabel(mp.position)}
                        </span>
                        <span className="truncate font-medium">
                          #{mp.number} {livePlayerObj ? displayPlayerName(livePlayerObj, lang) : displayPlayerName({ name: mp.name }, lang)}
                        </span>
                        {livePlayerObj && getDetailedRoleFit(livePlayerObj, mp.detailedRole) < 0.85 && (
                          <span className="text-[9px] text-rose-400 font-bold">{tL(lang, '错位', 'OOP')}</span>
                        )}
                        {livePlayerObj && (
                          <span className={`text-[10px] font-black ${getConditionArrowMeta(livePlayerObj.conditionArrow).colorClass}`}>
                            {getConditionArrowMeta(livePlayerObj.conditionArrow).symbol}
                          </span>
                        )}
                        {mp.goals > 0 && <span className="text-emerald-400">⚽{mp.goals}</span>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-semibold ${
                            mp.stamina < 55
                              ? 'text-rose-400'
                              : mp.stamina < 75
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          }`}
                        >
                          {Math.round(mp.stamina)}%
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 text-sky-300 font-bold">
                          {mp.rating.toFixed(1)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">
                {tL(lang, '替补席（点击可直接选中或替换场上首发）', 'Bench (Tap to select or sub on)')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {userBenchIds.map((bid) => {
                  const p = players[bid];
                  if (!p) return null;
                  const isBenchSelected = selectedSwap?.group === 'bench' && selectedSwap.id === bid;
                  const isSwapReady =
                    selectedSwap?.group === 'pitch' ||
                    (match.phase === 'pre_match' && selectedSwap?.group === 'reserve');
                  const disabledSub = match.phase === 'fulltime' || (match.phase !== 'pre_match' && userSubsUsed >= 5);
                  const cond = getConditionArrowMeta(p.conditionArrow);
                  return (
                    <button
                      key={bid}
                      disabled={disabledSub}
                      onClick={() => handleBenchPlayerClick(bid)}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs text-left transition ${
                        isBenchSelected
                          ? 'bg-amber-500/25 border-amber-400 text-white ring-1 ring-amber-400/50'
                          : isSwapReady && !disabledSub
                            ? 'bg-emerald-600/20 border-emerald-500/50 text-white hover:bg-emerald-600/30'
                            : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${positionColor(
                            p.position
                          )}`}
                        >
                          {lang === 'en'
                            ? p.primaryRole
                              ? ROLE_EN[p.primaryRole]
                              : POSITION_EN[p.position]
                            : p.primaryRole
                              ? getDetailedRoleLabel(p.primaryRole)
                              : positionLabel(p.position)}
                        </span>
                        <span className="truncate font-medium">{displayPlayerName(p, lang)}</span>
                        <span className={`text-[10px] font-black shrink-0 ${cond.colorClass}`}>
                          {cond.symbol}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-10 text-right">
                          <div
                            className={`text-[10px] font-bold leading-none ${
                              p.fitness < 60
                                ? 'text-rose-400'
                                : p.fitness < 80
                                  ? 'text-amber-400'
                                  : 'text-emerald-400'
                            }`}
                          >
                            {Math.round(p.fitness)}%
                          </div>
                          <div className="h-1 bg-slate-800 rounded-full overflow-hidden mt-0.5">
                            <div
                              className={`h-full ${
                                p.fitness < 60
                                  ? 'bg-rose-500'
                                  : p.fitness < 80
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-400'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(5, Math.round(p.fitness)))}%` }}
                            />
                          </div>
                        </div>
                        <span className="text-emerald-400 font-bold">
                          {shouldHideCA()
                            ? lang === 'en'
                              ? caGradeEn(p.ca)
                              : formatCALabel(p.ca, { compact: true })
                            : `CA ${p.ca}`}
                        </span>
                        {(isSwapReady || isBenchSelected) && <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-300" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {match.phase === 'pre_match' && preMatchReserves.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                <div className="text-[11px] font-bold text-sky-300">
                  {tL(lang, '大名单外其他一线队可用球员（开球前可点击换入替补席或首发）', 'Reserves (Tap to add to matchday squad)')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                  {preMatchReserves.map((p) => {
                    const isResSelected = selectedSwap?.group === 'reserve' && selectedSwap.id === p.id;
                    const isSwapReady = selectedSwap?.group === 'pitch' || selectedSwap?.group === 'bench';
                    const cond = getConditionArrowMeta(p.conditionArrow);
                    return (
                      <button
                        key={p.id}
                        onClick={() => handleReservePlayerClick(p.id)}
                        className={`flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs text-left transition ${
                          isResSelected
                            ? 'bg-amber-500/25 border-amber-400 text-white ring-1 ring-amber-400/50'
                            : isSwapReady
                              ? 'bg-sky-600/20 border-sky-500/50 text-white hover:bg-sky-600/30'
                              : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${positionColor(
                              p.position
                            )}`}
                          >
                            {lang === 'en'
                              ? p.primaryRole
                                ? ROLE_EN[p.primaryRole]
                                : POSITION_EN[p.position]
                              : p.primaryRole
                                ? getDetailedRoleLabel(p.primaryRole)
                                : positionLabel(p.position)}
                          </span>
                          <span className="truncate font-medium">{displayPlayerName(p, lang)}</span>
                          <span className={`text-[10px] font-black shrink-0 ${cond.colorClass}`}>
                            {cond.symbol}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="w-10 text-right">
                            <div
                              className={`text-[10px] font-bold leading-none ${
                                p.fitness < 60
                                  ? 'text-rose-400'
                                  : p.fitness < 80
                                    ? 'text-amber-400'
                                    : 'text-emerald-400'
                              }`}
                            >
                              {Math.round(p.fitness)}%
                            </div>
                            <div className="h-1 bg-slate-800 rounded-full overflow-hidden mt-0.5">
                              <div
                                className={`h-full ${
                                  p.fitness < 60
                                    ? 'bg-rose-500'
                                    : p.fitness < 80
                                      ? 'bg-amber-400'
                                      : 'bg-emerald-400'
                                }`}
                                style={{ width: `${Math.min(100, Math.max(5, Math.round(p.fitness)))}%` }}
                              />
                            </div>
                          </div>
                          <span className="text-sky-300 font-bold">
                            {shouldHideCA()
                              ? lang === 'en'
                                ? caGradeEn(p.ca)
                                : formatCALabel(p.ca, { compact: true })
                              : `CA ${p.ca}`}
                          </span>
                          {(isSwapReady || isResSelected) && <ArrowLeftRight className="w-3.5 h-3.5 text-sky-300" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'tactics' && (
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-3 text-xs">
            <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
              <Sliders className="w-4 h-4 text-emerald-400" />
              {match.phase === 'pre_match'
                ? tL(lang, '赛前阵型与战术调整', 'Pre-Match Shape & Tactics')
                : tL(lang, '临场指挥（即时生效）', 'Touchline Instructions (Live)')}
            </div>
            <div>
              <div className="text-slate-400 mb-1.5">{tL(lang, '阵型选择', 'Formation')}</div>
              <div className="grid grid-cols-6 gap-1">
                {(Object.keys(FORMATIONS) as FormationId[]).map((fid) => (
                  <button
                    key={fid}
                    onClick={() => {
                      onUpdateUserTactics({ formation: fid });
                      if (match.phase === 'pre_match') {
                        setMatch((prev) => {
                          const next = structuredClone(prev);
                          const updatedClubs = {
                            ...clubs,
                            [userClubId]: { ...userClub, tactics: { ...userClub.tactics, formation: fid } }
                          };
                          syncPreMatchLineup(next, updatedClubs, players);
                          return next;
                        });
                      }
                    }}
                    className={`py-1.5 rounded-lg font-bold border text-[11px] ${
                      userClub.tactics.formation === fid
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {fid}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-slate-400 mb-1.5">{tL(lang, '球队心态', 'Mentality')}</div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['defensive', tL(lang, '稳守反击', MENTALITY_EN.defensive)],
                    ['balanced', tL(lang, '攻守平衡', MENTALITY_EN.balanced)],
                    ['attacking', tL(lang, '全力进攻', MENTALITY_EN.attacking)],
                    ['gegenpress', tL(lang, '高位逼抢', MENTALITY_EN.gegenpress)]
                  ] as [Mentality, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    onClick={() => onUpdateUserTactics({ mentality: m })}
                    className={`py-2 rounded-lg font-semibold border ${
                      userClub.tactics.mentality === m
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-slate-400 mb-1.5">{tL(lang, '传球风格', 'Passing')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['short', tL(lang, '短传', 'Short')],
                      ['mixed', tL(lang, '混合', 'Mixed')],
                      ['direct', tL(lang, '长传', 'Direct')]
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => onUpdateUserTactics({ passing: val })}
                      className={`py-1.5 rounded-lg border font-medium ${
                        userClub.tactics.passing === val
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-slate-400 mb-1.5">{tL(lang, '比赛节奏', 'Tempo')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['slow', tL(lang, '慢速', 'Slow')],
                      ['normal', tL(lang, '正常', 'Normal')],
                      ['fast', tL(lang, '高速', 'Fast')]
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => onUpdateUserTactics({ tempo: val })}
                      className={`py-1.5 rounded-lg border font-medium flex items-center justify-center gap-0.5 ${
                        userClub.tactics.tempo === val
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {val === 'fast' && <FastForward className="w-3 h-3" />}
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
