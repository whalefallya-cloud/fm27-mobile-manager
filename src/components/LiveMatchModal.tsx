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
import { PlayerTable } from './PlayerTable';
import { Match3D } from './Match3D';
import { MatchReportVisual } from './MatchReportVisual';
import { Pitch2D } from './Pitch2D';
import {
  EventTimeline,
  MatchCharts,
  MatchScoreboard,
  MatchStatBars,
  ratingColorClass,
  useMatchChartHistory
} from './MatchHud';
import { momentumWindowsOf } from '../engine/matchSim';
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
import { displayClubName, displayPlayerName, displayText, formatDateLocalized, tL, useLang } from '../i18n';
import { displayLeague, MENTALITY_EN, POSITION_EN, ROLE_EN } from '../i18n/gameLabels';
import { playKick, playPost, playSave, playWhistle, unlockSound } from '../utils/sound';
import {
  keyMatchups,
  mediaWarmup,
  postMatchReaction,
  stakesBanner,
  strictnessLabel,
  weatherLabel
} from '../engine/matchday';
import { kitSpecFor, resolveKitClash, type KitSpec } from '../utils/kit';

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
  const [stripTab, setStripTab] = useState<'events' | 'stats'>('events');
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
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('2d');
  const [speed, setSpeed] = useState<0 | 0.5 | 1 | 2 | 4>(() => getUserPreferences().defaultMatchSpeed);
  const [activeTab, setActiveTab] = useState<'brief' | 'commentary' | 'stats' | 'subs' | 'tactics'>(() =>
    initialMatch.phase === 'pre_match' ? 'brief' : 'commentary'
  );
  const [selectedSwap, setSelectedSwap] = useState<{
    group: 'pitch' | 'bench' | 'reserve';
    id: string;
  } | null>(null);
  const matchRef = useRef(match);
  matchRef.current = match;

  // --- Sound: whistle/kick/post/save only, no crowd (REQ-G1) ---
  const lastFlashRef = useRef<number>(0);
  const lastPhaseRef = useRef<string>(initialMatch.phase);
  const lastFlightRef = useRef<string>('');
  useEffect(() => {
    unlockSound();
  }, []);
  useEffect(() => {
    const flash = match.lastEventFlash;
    if (flash && flash.timestamp !== lastFlashRef.current) {
      lastFlashRef.current = flash.timestamp;
      if (flash.type === 'save') playSave();
      else if (flash.type === 'woodwork') playPost();
    }
    if (match.phase !== lastPhaseRef.current) {
      const prevPhase = lastPhaseRef.current;
      lastPhaseRef.current = match.phase;
      if (match.phase === 'first_half' && prevPhase === 'pre_match') playWhistle(1);
      if (match.phase === 'halftime') playWhistle(2);
      if (match.phase === 'fulltime') playWhistle(3);
      if (match.phase === 'second_half') playWhistle(1);
    }
    const flightKey = match.ballFlight
      ? `${match.ballFlight.fromX},${match.ballFlight.fromY}->${match.ballFlight.toX},${match.ballFlight.toY}`
      : '';
    if (flightKey && flightKey !== lastFlightRef.current && match.ballFlight && match.ballFlight.progress < 0.3) {
      lastFlightRef.current = flightKey;
      const dist = Math.hypot(
        match.ballFlight.toX - match.ballFlight.fromX,
        match.ballFlight.toY - match.ballFlight.fromY
      );
      playKick(Math.min(1, dist / 45));
    }
  }, [match]);

  const homeClub = clubs[fixture.homeClubId];
  const awayClub = clubs[fixture.awayClubId];
  const isUserHome = userClubId === homeClub.id;
  const userClub = clubs[userClubId];

  useEffect(() => {
    if (speed === 0) return;
    if (match.phase === 'fulltime' || match.phase === 'halftime' || match.phase === 'pre_match') {
      return;
    }

    // Continuous sim driver: 50 ms wall ticks advancing visual seconds
    // (1x = real-time bodies, 90 match-minutes in ~2 minutes).
    const intervalMs = 50;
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
      const prevFlight = prev.ballFlight;
      const snap = captureMatchSnapshot(prev);
      const next: LiveMatchState = {
        ...prev,
        homePlayers: prev.homePlayers.map((p) => ({ ...p })),
        awayPlayers: prev.awayPlayers.map((p) => ({ ...p })),
        events: prev.events.slice(),
        ballFlight: prev.ballFlight ? { ...prev.ballFlight } : undefined,
        sim: prev.sim
      };
      const substeps = Math.max(1, Math.round(speed));
      for (let s = 0; s < substeps; s++) {
        stepLiveMatch(
          next,
          clubs,
          players,
          fixture,
          userClubId,
          managerAttrs,
          (0.05 * speed) / substeps
        );
        if (next.phase === 'halftime' || next.phase === 'fulltime') break;
      }
      frameRef.current.prev = snap;
      frameRef.current.curr = next;
      frameRef.current.lastTickAt = performance.now();
      frameRef.current.tickMs = intervalMs;
      if (
        next.minute !== prevMinute ||
        next.homeScore !== prevHomeScore ||
        next.awayScore !== prevAwayScore ||
        next.events.length !== prevEventsLen ||
        next.phase !== prevPhase ||
        next.lastEventFlash?.timestamp !== prevFlashTs ||
        next.ballCarrierId !== prevCarrier ||
        Boolean(next.ballFlight) !== Boolean(prevFlight)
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
      kickoffPreMatch(next, clubs, players);
      return next;
    });
    setActiveTab('commentary');
    setSpeed(getUserPreferences().defaultMatchSpeed || 2);
  };

  const handleResumeSecondHalf = () => {
    setMatch((prev) => {
      const next = structuredClone(prev);
      resumeSecondHalf(next, clubs, players);
      return next;
    });
    if (speed === 0) setSpeed(1);
  };

  const handleSkipToFulltime = () => {
    setMatch((prev) => {
      const next = structuredClone(prev);
      if (next.phase === 'pre_match') {
        syncPreMatchLineup(next, clubs, players);
        kickoffPreMatch(next, clubs, players);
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

  const chartSamples = useMatchChartHistory(match);

  // REQ-G2/G4 staged-moment banner text (fresh cues only).
  const cue = match.matchCue;
  const cueFresh = cue && Date.now() - cue.startedAt < 4500;
  const cueName = (id?: string) =>
    id && players[id] ? displayPlayerName(players[id], lang) : '';
  const cueBanner = !cueFresh
    ? null
    : cue.kind === 'sub'
      ? tL(
          lang,
          `⇄ 边线交接：${cueName(cue.inPlayerId)} 登场，换下 ${cueName(cue.outPlayerId)}`,
          `⇄ Touchline handover: ${cueName(cue.inPlayerId)} on for ${cueName(cue.outPlayerId)}`
        )
      : cue.kind === 'injury'
        ? tL(
            lang,
            `🚑 ${cueName(cue.playerId)} 倒地，队医进场治疗`,
            `🚑 ${cueName(cue.playerId)} is down — physios on`
          )
        : cue.kind === 'dispute'
          ? tL(lang, '🗣️ 球员围住裁判讨说法', '🗣️ Players surround the referee')
          : cue.kind === 'celebrate'
            ? tL(
                lang,
                `🎉 ${cueName(cue.playerId)} 的标志性庆祝`,
                `🎉 ${cueName(cue.playerId)}'s trademark celebration`
              )
            : null;

  // REQ-G2 pre-match briefing derived from the real fixture/lineups.
  const matchday = match.matchday;
  const briefing =
    match.phase === 'pre_match' && matchday
      ? {
          banner: stakesBanner(matchday, homeClub, awayClub),
          matchups: keyMatchups(match, players),
          media: mediaWarmup(matchday, homeClub, awayClub, match, players)
        }
      : null;
  const homeKit = kitSpecFor(homeClub);
  const awayKit = resolveKitClash(homeKit, kitSpecFor(awayClub));
  const kitSwatchStyle = (kit: KitSpec): React.CSSProperties => {
    switch (kit.pattern) {
      case 'stripes':
        return {
          background: `repeating-linear-gradient(90deg, ${kit.body} 0 7px, ${kit.accent} 7px 14px)`
        };
      case 'hoops':
        return {
          background: `repeating-linear-gradient(0deg, ${kit.body} 0 7px, ${kit.accent} 7px 14px)`
        };
      case 'halves':
        return { background: `linear-gradient(90deg, ${kit.body} 50%, ${kit.accent} 50%)` };
      case 'sash':
        return {
          background: `linear-gradient(115deg, ${kit.body} 42%, ${kit.accent} 42%, ${kit.accent} 58%, ${kit.body} 58%)`
        };
      case 'band':
        return {
          background: `linear-gradient(90deg, ${kit.body} 38%, ${kit.accent} 38%, ${kit.accent} 62%, ${kit.body} 62%)`
        };
      case 'sleeves':
        return {
          background: `linear-gradient(90deg, ${kit.accent} 18%, ${kit.body} 18%, ${kit.body} 82%, ${kit.accent} 82%)`
        };
      default:
        return { background: kit.body };
    }
  };

  return (
    <div className="fm-lm fixed inset-0 z-50 bg-[#090e1a] flex flex-col overflow-hidden">
      {/* Single-viewport broadcast cockpit (portrait) + two-column rail (landscape) */}
      <style>{`
        .fm-lm-strip { display: none; }
        .fm-lm .fm-lm-canvas-wrap > * {
          display: flex !important;
          flex-direction: column !important;
          height: 100% !important;
          min-height: 0 !important;
          border: 0 !important;
          border-radius: 0 !important;
        }
        .fm-lm .fm-lm-canvas-wrap > * > div:first-child,
        .fm-lm .fm-lm-canvas-wrap > * > canvas:first-child {
          flex: 1 1 0% !important;
          height: auto !important;
          min-height: 0 !important;
          width: 100% !important;
          object-fit: contain;
        }
        .fm-lm .fm-hud-charts svg { height: 42px; }
        @media (orientation: landscape) and (min-width: 700px) {
          .fm-lm {
            display: grid;
            grid-template-columns: 340px minmax(0, 1fr);
            grid-template-rows: auto minmax(0, 1fr);
            grid-template-areas: "head pitch" "side pitch";
            height: 100dvh;
          }
          .fm-lm .fm-lm-head {
            grid-area: head;
            min-width: 0;
            border-bottom: 1px solid rgb(30 41 59);
            border-right: 1px solid rgb(30 41 59);
          }
          .fm-lm .fm-lm-head > div { max-width: none; }
          .fm-lm .fm-lm-charts { display: block; }
          .fm-lm .fm-lm-body { display: contents; }
          .fm-lm .fm-lm-side {
            grid-area: side;
            width: auto;
            max-width: none;
            min-height: 0;
            height: 100%;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            padding: 10px 12px 12px;
            border-right: 1px solid rgb(30 41 59);
          }
          .fm-lm .fm-lm-pitch {
            grid-area: pitch;
            width: auto;
            max-width: none;
            min-width: 0;
            min-height: 0;
            height: 100%;
            margin: 0;
            padding: 12px;
            display: flex;
            flex-direction: column;
            gap: 8px;
          }
          .fm-lm .fm-lm-stage {
            flex: 1 1 auto;
            min-height: 0;
            height: auto !important;
          }
          .fm-lm .fm-lm-strip {
            display: flex;
            flex: none;
            align-items: stretch;
            gap: 8px;
            min-height: 52px;
            max-height: 70px;
          }
          .fm-lm .fm-lm-brief-xi,
          .fm-lm .fm-lm-talk-grid,
          .fm-lm .fm-lm-tactics-grid { grid-template-columns: minmax(0, 1fr); }
          .fm-lm .fm-lm-formation { grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .fm-lm .fm-hud-charts svg { height: 48px; }
          .fm-lm button { min-height: 38px; }
          html[data-theme="light"] .fm-lm .fm-lm-head,
          html[data-theme="light"] .fm-lm .fm-lm-side { border-right-color: #e2e8f0; }
          html[data-theme="light"] .fm-lm .fm-lm-head { border-bottom-color: #e2e8f0; }
        }
      `}</style>

      {/* Top Broadcast Header: competition + scoreboard + momentum/xG strip */}
      <div className="fm-lm-head shrink-0 bg-slate-950/95 border-b border-slate-800 px-3 pb-2 safe-modal-top">
        <div className="max-w-2xl mx-auto flex items-center justify-between text-[11px] mb-1">
          <span className="text-emerald-400 font-semibold flex items-center gap-1.5 min-w-0 truncate">
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {displayLeague({ id: fixture.competitionId, name: match.competitionName }, lang)} ·{' '}
              {lang === 'en' ? formatDateLocalized(fixture.date, lang) : formatChineseDate(fixture.date)}
            </span>
          </span>
          <div className="fm-lm-viewswitch flex gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800 shrink-0 ml-2">
            <button
              onClick={() => setViewMode('2d')}
              className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
                viewMode === '2d' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              <Layers className="w-3 h-3" /> {tL(lang, '2D', '2D')}
            </button>
            <button
              onClick={() => setViewMode('3d')}
              className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
                viewMode === '3d' ? 'bg-sky-600 text-white' : 'text-slate-400'
              }`}
            >
              <Box className="w-3 h-3" /> {tL(lang, '3D', '3D')}
            </button>
          </div>
        </div>

        <div className="max-w-2xl mx-auto">
          <MatchScoreboard
            match={match}
            homeClub={homeClub}
            awayClub={awayClub}
            phaseText={phaseText}
            homeBadge={<ClubBadge club={homeClub} size="sm" />}
            awayBadge={<ClubBadge club={awayClub} size="sm" />}
          />
        </div>
        <div className="fm-lm-charts max-w-2xl mx-auto mt-1">
          <MatchCharts match={match} samples={chartSamples} homeClub={homeClub} awayClub={awayClub} windows={match.sim ? momentumWindowsOf(match.sim) : undefined} />
        </div>
      </div>

      {/* Main Cockpit Body: Portrait = Pitch (fixed) + Controls + Horizontal Tabs + Contained Panel */}
      <div className="fm-lm-body flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Middle Live Pitch Stage */}
        <div className="fm-lm-pitch relative shrink-0 px-3 pt-2 max-w-2xl w-full mx-auto">
          <div className="fm-lm-stage relative w-full h-[228px] sm:h-[296px] rounded-2xl overflow-hidden border border-slate-800/90 shadow-2xl bg-slate-950">
            <div className="fm-lm-canvas-wrap w-full h-full">
              {viewMode === '3d' ? (
                <Match3D
                  match={match}
                  homeClub={homeClub}
                  awayClub={awayClub}
                  speed={speed}
                  frameRef={frameRef}
                />
              ) : (
                <Pitch2D
                  match={match}
                  homeClub={homeClub}
                  awayClub={awayClub}
                  speed={speed}
                  frameRef={frameRef}
                />
              )}
            </div>
            {cueBanner && (
              <div className="absolute bottom-9 inset-x-0 flex justify-center pointer-events-none px-4 z-10">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-slate-950/85 border border-amber-400/50 text-amber-200 text-[10.5px] font-bold shadow-xl backdrop-blur-sm max-w-[88%] truncate">
                  {cueBanner}
                </span>
              </div>
            )}
          </div>

          {/* Landscape-only summary strip under pitch */}
          <div className="fm-lm-strip bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1.5">
            <div className="flex flex-none gap-1" role="tablist" aria-label={tL(lang, '事件 / 统计', 'Events / Stats')}>
              {(
                [
                  ['events', tL(lang, '事件', 'Events')],
                  ['stats', tL(lang, '统计', 'Stats')]
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={stripTab === key}
                  onClick={() => setStripTab(key)}
                  className={`px-2.5 rounded-lg text-[11px] font-bold ${
                    stripTab === key ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {stripTab === 'events' ? (
              <div className="flex-1 min-w-0 overflow-y-auto text-[11px] leading-snug text-slate-300">
                {match.events.length === 0 ? (
                  <span className="text-slate-400">{tL(lang, '暂无事件', 'No events yet')}</span>
                ) : (
                  match.events.slice(-2).map((evt) => (
                    <div key={evt.id} className="truncate">
                      <span className="font-mono font-black text-slate-400">{evt.minute}&apos;</span>{' '}
                      {displayText(evt.text)}
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] text-slate-300">
                <span>
                  {tL(lang, '控球', 'Poss')}{' '}
                  <b className="text-white">
                    {Math.round((match.homePossessionTicks / Math.max(1, match.homePossessionTicks + match.awayPossessionTicks)) * 100)}%-
                    {Math.round((match.awayPossessionTicks / Math.max(1, match.homePossessionTicks + match.awayPossessionTicks)) * 100)}%
                  </b>
                </span>
                <span>{tL(lang, '射门', 'Shots')} <b className="text-white">{match.homeShots}-{match.awayShots}</b></span>
                <span>{tL(lang, '射正', 'OT')} <b className="text-white">{match.homeShotsOnTarget}-{match.awayShotsOnTarget}</b></span>
                <span>xG <b className="text-white">{match.homeXG.toFixed(2)}-{match.awayXG.toFixed(2)}</b></span>
                <span>{tL(lang, '角球', 'Cor')} <b className="text-white">{match.homeCorners}-{match.awayCorners}</b></span>
                <span>{tL(lang, '犯规', 'Fouls')} <b className="text-white">{match.homeFouls}-{match.awayFouls}</b></span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Interactive Cockpit: Controls + Horizontal Tab Bar + Contained Scrollable Tab Panel */}
        <div className="fm-lm-side flex-1 min-h-0 flex flex-col px-3 pt-2 pb-2 max-w-2xl w-full mx-auto gap-2 overflow-hidden">
          {/* Compact Playback / Phase Action Bar */}
          <div className="fm-lm-controls shrink-0 flex items-center justify-between gap-1.5 bg-slate-900/90 border border-slate-800 rounded-xl px-2 py-1.5">
            {match.phase === 'pre_match' ? (
              <button
                onClick={handleKickoff}
                className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow"
              >
                <Play className="w-3.5 h-3.5 fill-white" /> {tL(lang, '确认首发并开球', 'Confirm XI & Kick Off')}
              </button>
            ) : match.phase === 'halftime' ? (
              <button
                onClick={handleResumeSecondHalf}
                className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow"
              >
                <Play className="w-3.5 h-3.5 fill-white" /> {tL(lang, '开始下半场', 'Start Second Half')}
              </button>
            ) : match.phase === 'fulltime' ? (
              <button
                onClick={() => onCompleteMatch(match)}
                className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow"
              >
                {tL(lang, '确认赛果并返回日历', 'Confirm Result & Continue')}
              </button>
            ) : (
              <>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setSpeed(speed === 0 ? 1 : 0)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                      speed === 0
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {speed === 0 ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    {speed === 0 ? tL(lang, '继续', 'Play') : tL(lang, '暂停', 'Pause')}
                  </button>
                  {([0.5, 1, 2, 4] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setSpeed(s)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold ${
                        speed === s
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
                <button
                  onClick={handleSkipToFulltime}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                >
                  <SkipForward className="w-3.5 h-3.5" /> {tL(lang, '跳过', 'Skip')}
                </button>
              </>
            )}
          </div>

          {/* Horizontal Tab Bar */}
          <div className="fm-lm-tabs shrink-0 flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            {(
              [
                ...(match.phase === 'pre_match' && briefing
                  ? ([['brief', tL(lang, '赛前', 'Brief')]] as const)
                  : []),
                ['commentary', tL(lang, '解说', 'Live')],
                ['stats', tL(lang, '数据', 'Stats')],
                ['subs', tL(lang, `换人 ${userSubsUsed}/5`, `Subs ${userSubsUsed}/5`)],
                ['tactics', tL(lang, '战术', 'Tactics')]
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                  activeTab === key
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Scrollable Active Tab Content (contained inside bottom viewport!) */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pb-1">
            {/* Locker-room team talk card shown cleanly at pre-match / halftime */}
            {(match.phase === 'pre_match' || match.phase === 'halftime') &&
              (activeTab === 'brief' || activeTab === 'commentary') && (
                <div className="bg-slate-900/90 border border-amber-500/30 rounded-xl p-2.5 space-y-2">
                  <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 shrink-0" />
                    {match.phase === 'pre_match'
                      ? tL(lang, '赛前更衣室动员', 'Pre-Match Team Talk')
                      : tL(lang, '中场更衣室部署', 'Half-Time Team Talk')}
                  </div>
                  {(match.phase === 'pre_match' && match.userPreMatchShout) ||
                  (match.phase === 'halftime' && match.userHalftimeShout) ? (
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
                        <div className={`p-2 rounded-lg border text-xs ${boxCls}`}>
                          <div className="font-bold">🗣️ {shout.label}</div>
                          <div className="text-[11px] mt-0.5">{shout.effectText}</div>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="fm-lm-talk-grid grid grid-cols-2 gap-1.5">
                      {LOCKER_ROOM_SHOUTS.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => handleDeliverTalk(match.phase as 'pre_match' | 'halftime', s.id)}
                          className="text-left p-2 rounded-lg bg-slate-800/80 hover:bg-amber-500/20 border border-slate-700 hover:border-amber-400 transition"
                        >
                          <div className="text-[11px] font-bold text-white leading-tight">{s.label}</div>
                          <div className="text-[9.5px] text-slate-400 line-clamp-1 mt-0.5">{s.desc}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

            {/* Full-time reaction banner */}
            {match.phase === 'fulltime' && matchday && activeTab === 'commentary' && (
              <div
                className={`rounded-xl border p-2.5 space-y-1 ${
                  matchday.stakesLevel >= 2
                    ? 'bg-gradient-to-br from-amber-950/80 via-slate-900 to-rose-950/70 border-amber-500/40'
                    : 'bg-slate-900/90 border-slate-800'
                }`}
              >
                <div className="text-[11px] font-black text-slate-200">
                  📰 {tL(lang, '赛后反应', 'Post-Match Reaction')}
                </div>
                {postMatchReaction(matchday, homeClub, awayClub, match.homeScore, match.awayScore).map(
                  (line) => (
                    <div key={line} className="text-[11px] text-slate-300 leading-relaxed">
                      {line}
                    </div>
                  )
                )}
              </div>
            )}

            {/* Pre-match briefing tab */}
            {activeTab === 'brief' && briefing && matchday && (
              <div
                className={`rounded-xl border p-3 space-y-2.5 ${
                  matchday.stakesLevel >= 3
                    ? 'bg-gradient-to-br from-rose-950/90 via-slate-900 to-amber-950/80 border-rose-500/50'
                    : matchday.stakesLevel === 2
                      ? 'bg-gradient-to-br from-amber-950/80 via-slate-900 to-slate-900 border-amber-500/40'
                      : 'bg-slate-900/90 border-slate-800'
                }`}
              >
                <div>
                  <div className={`font-black ${matchday.stakesLevel >= 2 ? 'text-base text-amber-200' : 'text-sm text-slate-100'}`}>
                    {briefing.banner.title}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">{briefing.banner.subtitle}</div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                    🧑‍⚖️ {matchday.refereeName} · {strictnessLabel(matchday.refereeStrictness)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                    🌦️ {weatherLabel(matchday.weatherKind)} · {matchday.weatherTempC}°C
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                    🏟️ {match.stadiumName}
                  </span>
                </div>
                <div className="fm-lm-brief-xi grid grid-cols-2 gap-2">
                  {(
                    [
                      [homeClub, homeKit, match.homePlayers],
                      [awayClub, awayKit, match.awayPlayers]
                    ] as const
                  ).map(([club, kit, xi]) => (
                    <div key={club.id} className="bg-slate-950/60 rounded-lg border border-slate-800 p-2">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span
                          className="w-5 h-6 rounded-t-md rounded-b-sm border border-white/30 shrink-0"
                          style={kitSwatchStyle(kit)}
                          aria-label={tL(lang, '球衣', 'Kit')}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-black text-white truncate">
                            {displayClubName(club, true, lang)}
                          </div>
                          <div className="text-[9.5px] text-slate-400">{club.tactics.formation}</div>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        {xi.map((mp) => (
                          <div key={mp.playerId} className="flex items-center gap-1 text-[10px] text-slate-300">
                            <span className="w-4 text-right font-mono text-slate-500">{mp.number}</span>
                            <span className={`px-1 rounded border text-[8.5px] whitespace-nowrap shrink-0 ${positionColor(mp.position)}`}>
                              {lang === 'en' ? POSITION_EN[mp.position] : positionLabel(mp.position)}
                            </span>
                            <span className="truncate">
                              {players[mp.playerId]
                                ? displayPlayerName(players[mp.playerId], lang)
                                : displayPlayerName({ name: mp.name }, lang)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                {briefing.matchups.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-black text-slate-200">
                      ⚔️ {tL(lang, '关键对位', 'Key Matchups')}
                    </div>
                    {briefing.matchups.map((m) => (
                      <div key={m.label} className="text-[10.5px] text-slate-300 flex gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-200 font-bold shrink-0">
                          {m.label}
                        </span>
                        <span>{m.note}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'commentary' && (
              <div className="fm-lm-commentary bg-slate-900/75 border border-slate-800 rounded-xl p-2 space-y-1.5">
                {match.events.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    {tL(lang, '比赛即将开始，等待开球哨响…', 'Waiting for kick-off…')}
                  </div>
                ) : (
                  match.events.map((evt) => {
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
                        className={`text-xs px-2.5 py-1.5 rounded-xl border flex items-start gap-2 transition ${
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
                          className={`font-mono font-black text-[10px] px-1.5 py-0.5 rounded-md shrink-0 min-w-[32px] text-center ${
                            isGoal ? 'bg-emerald-500/30 text-emerald-200' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {evt.minute}&apos;
                        </span>
                        <div className="flex-1 min-w-0 leading-snug flex items-start gap-1.5 flex-wrap">
                          {badge && (
                            <span className={`text-[9px] font-black px-1.5 py-0.5 rounded shrink-0 ${badge.cls}`}>
                              {badge.label}
                            </span>
                          )}
                          <span>{displayText(evt.text)}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === 'stats' && (
              <div className="space-y-2.5">
                <MatchStatBars match={match} homeClub={homeClub} awayClub={awayClub} />
                <EventTimeline match={match} />
                <MatchReportVisual
                  homeClub={homeClub}
                  awayClub={awayClub}
                  homeScore={match.homeScore}
                  awayScore={match.awayScore}
                  report={buildMatchReportData(match, clubs, players)}
                />
              </div>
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
              <PlayerTable
                className="fm-ptable-match"
                columns={[
                  { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
                  { key: 'number', label: tL(lang, '号码', 'No.'), align: 'right' },
                  { key: 'name', label: tL(lang, '姓名', 'Name') },
                  { key: 'goals', label: tL(lang, '进球', 'Goals'), align: 'right' },
                  { key: 'fitness', label: tL(lang, '体力', 'Stamina'), align: 'right' },
                  { key: 'rating', label: tL(lang, '评分', 'Rating'), align: 'right' }
                ]}
              >
                {userPitchPlayers.map((mp) => {
                  const selected = selectedSwap?.group === 'pitch' && selectedSwap.id === mp.playerId;
                  const canSwapTarget = selectedSwap !== null && !selected && !mp.redCard && match.phase !== 'fulltime' && (selectedSwap.group === 'pitch' || match.phase === 'pre_match' || userSubsUsed < 5);
                  const livePlayerObj = players[mp.playerId];
                  const disabled = mp.redCard || match.phase === 'fulltime';
                  return (
                    <tr
                      key={mp.playerId}
                      onClick={() => !disabled && handlePitchPlayerClick(mp.playerId)}
                      className={`fm-pt-row${selected ? ' fm-pt-selected' : canSwapTarget ? ' fm-pt-ready' : ''}${disabled ? ' fm-pt-disabled' : ''}`}
                    >
                      <td className="fm-col-pos fm-pt-badge"><span className={`text-[10px] px-1 rounded border ${positionColor(mp.position)}`}>{lang === 'en' ? (mp.detailedRole ? ROLE_EN[mp.detailedRole] : POSITION_EN[mp.position]) : mp.detailedRole ? getDetailedRoleLabel(mp.detailedRole) : positionLabel(mp.position)}</span></td>
                      <td className="fm-col-number fm-num">#{mp.number}</td>
                      <td className="fm-col-name fm-pt-name" title={livePlayerObj ? displayPlayerName(livePlayerObj, lang) : displayPlayerName({ name: mp.name }, lang)}>
                        <span className="fm-pt-name-inner">
                          <span className="fm-pt-name-text">{livePlayerObj ? displayPlayerName(livePlayerObj, lang) : displayPlayerName({ name: mp.name }, lang)}</span>
                          {livePlayerObj && getDetailedRoleFit(livePlayerObj, mp.detailedRole) < 0.85 && <span className="fm-pt-flag text-rose-400">{tL(lang, '错位', 'OOP')}</span>}
                          {livePlayerObj && <span className={`fm-pt-flag ${getConditionArrowMeta(livePlayerObj.conditionArrow).colorClass}`}>{getConditionArrowMeta(livePlayerObj.conditionArrow).symbol}</span>}
                          {mp.redCard && <span className="fm-pt-flag text-rose-400">{tL(lang, '红牌', 'Red')}</span>}
                        </span>
                      </td>
                      <td className="fm-col-goals fm-num text-emerald-400">{mp.goals > 0 ? `⚽${mp.goals}` : '-'}</td>
                      <td className={`fm-col-fitness fm-num font-semibold ${mp.stamina < 55 ? 'text-rose-400' : mp.stamina < 75 ? 'text-amber-400' : 'text-emerald-400'}`}>{Math.round(mp.stamina)}%</td>
                      <td className="fm-col-rating fm-pt-badge"><span className={`px-1 rounded font-black ${ratingColorClass(mp.rating)}`}>{mp.rating.toFixed(1)}</span></td>
                    </tr>
                  );
                })}
              </PlayerTable>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">
                {tL(lang, '替补席（点击可直接选中或替换场上首发）', 'Bench (Tap to select or sub on)')}
              </div>
              <PlayerTable
                className="fm-ptable-match"
                columns={[
                  { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
                  { key: 'name', label: tL(lang, '姓名', 'Name') },
                  { key: 'fitness', label: tL(lang, '体能', 'Fitness'), align: 'right' },
                  { key: 'ca', label: 'CA', align: 'right' }
                ]}
              >
                {userBenchIds.map((bid) => {
                  const p = players[bid];
                  if (!p) return null;
                  const isBenchSelected = selectedSwap?.group === 'bench' && selectedSwap.id === bid;
                  const isSwapReady = selectedSwap?.group === 'pitch' || (match.phase === 'pre_match' && selectedSwap?.group === 'reserve');
                  const disabledSub = match.phase === 'fulltime' || (match.phase !== 'pre_match' && userSubsUsed >= 5);
                  const cond = getConditionArrowMeta(p.conditionArrow);
                  return (
                    <tr
                      key={bid}
                      onClick={() => !disabledSub && handleBenchPlayerClick(bid)}
                      className={`fm-pt-row${isBenchSelected ? ' fm-pt-selected' : isSwapReady && !disabledSub ? ' fm-pt-ready' : ''}${disabledSub ? ' fm-pt-disabled' : ''}`}
                    >
                      <td className="fm-col-pos fm-pt-badge"><span className={`text-[10px] px-1 rounded border ${positionColor(p.position)}`}>{lang === 'en' ? (p.primaryRole ? ROLE_EN[p.primaryRole] : POSITION_EN[p.position]) : p.primaryRole ? getDetailedRoleLabel(p.primaryRole) : positionLabel(p.position)}</span></td>
                      <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>
                        <span className="fm-pt-name-inner"><span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span><span className={`fm-pt-flag ${cond.colorClass}`}>{cond.symbol}</span>{(isSwapReady || isBenchSelected) && <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}</span>
                      </td>
                      <td className={`fm-col-fitness fm-num font-bold ${p.fitness < 60 ? 'text-rose-400' : p.fitness < 80 ? 'text-amber-400' : 'text-emerald-400'}`}>{Math.round(p.fitness)}%</td>
                      <td className="fm-col-ca fm-num text-emerald-400 font-bold">{shouldHideCA() ? (lang === 'en' ? caGradeEn(p.ca) : formatCALabel(p.ca, { compact: true })) : p.ca}</td>
                    </tr>
                  );
                })}
              </PlayerTable>
            </div>

            {match.phase === 'pre_match' && preMatchReserves.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                <div className="text-[11px] font-bold text-sky-300">
                  {tL(lang, '大名单外其他一线队可用球员（开球前可点击换入替补席或首发）', 'Reserves (Tap to add to matchday squad)')}
                </div>
                <div className="max-h-44 overflow-y-auto">
                  <PlayerTable
                    className="fm-ptable-match"
                    columns={[
                      { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
                      { key: 'name', label: tL(lang, '姓名', 'Name') },
                      { key: 'fitness', label: tL(lang, '体能', 'Fitness'), align: 'right' },
                      { key: 'ca', label: 'CA', align: 'right' }
                    ]}
                  >
                    {preMatchReserves.map((p) => {
                      const isResSelected = selectedSwap?.group === 'reserve' && selectedSwap.id === p.id;
                      const isSwapReady = selectedSwap?.group === 'pitch' || selectedSwap?.group === 'bench';
                      const cond = getConditionArrowMeta(p.conditionArrow);
                      return (
                        <tr
                          key={p.id}
                          onClick={() => handleReservePlayerClick(p.id)}
                          className={`fm-pt-row${isResSelected ? ' fm-pt-selected' : isSwapReady ? ' fm-pt-ready' : ''}`}
                        >
                          <td className="fm-col-pos fm-pt-badge"><span className={`text-[10px] px-1 rounded border ${positionColor(p.position)}`}>{lang === 'en' ? (p.primaryRole ? ROLE_EN[p.primaryRole] : POSITION_EN[p.position]) : p.primaryRole ? getDetailedRoleLabel(p.primaryRole) : positionLabel(p.position)}</span></td>
                          <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>
                            <span className="fm-pt-name-inner"><span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span><span className={`fm-pt-flag ${cond.colorClass}`}>{cond.symbol}</span>{(isSwapReady || isResSelected) && <ArrowLeftRight className="w-3.5 h-3.5 text-sky-300 shrink-0" />}</span>
                          </td>
                          <td className={`fm-col-fitness fm-num font-bold ${p.fitness < 60 ? 'text-rose-400' : p.fitness < 80 ? 'text-amber-400' : 'text-emerald-400'}`}>{Math.round(p.fitness)}%</td>
                          <td className="fm-col-ca fm-num text-sky-300 font-bold">{shouldHideCA() ? (lang === 'en' ? caGradeEn(p.ca) : formatCALabel(p.ca, { compact: true })) : p.ca}</td>
                        </tr>
                      );
                    })}
                  </PlayerTable>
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
              <div className="fm-lm-formation grid grid-cols-6 gap-1">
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
            <div className="fm-lm-tactics-grid grid grid-cols-2 gap-3">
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
      </div>
    </div>
  );
};
