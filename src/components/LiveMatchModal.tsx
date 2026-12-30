import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  FastForward,
  Layers,
  Megaphone,
  Pause,
  Play,
  Rewind,
  SkipForward,
  Sliders,
  Trophy,
  X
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
import {
  buildReplayState,
  captureReplayFrame,
  replayAngleAt,
  ReplayBuffer,
  sampleReplay,
  type Highlight
} from '../utils/replay';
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
  const [dataPanelOpen, setDataPanelOpen] = useState(false);
  // Landscape (>=700px) bottom strip under the pitch: events / stats.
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
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [speed, setSpeed] = useState<0 | 0.5 | 1 | 2 | 4>(() => getUserPreferences().defaultMatchSpeed);
  const [activeTab, setActiveTab] = useState<'commentary' | 'stats' | 'subs' | 'tactics'>('commentary');
  const [selectedSwap, setSelectedSwap] = useState<{
    group: 'pitch' | 'bench' | 'reserve';
    id: string;
  } | null>(null);

  // ---- REQ-G3 replay & highlights: recorded sim-state snapshots ----
  const replayBufferRef = useRef(new ReplayBuffer(20));
  const seenEventIdsRef = useRef<Set<string>>(new Set(initialMatch.events.map((e) => e.id)));
  const pendingHighlightRef = useRef<{
    kind: Highlight['kind'];
    label: string;
    minute: number;
    eventT: number;
    captureAtT: number;
    auto: boolean;
  } | null>(null);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [autoReplay, setAutoReplay] = useState(true);
  const autoReplayRef = useRef(true);
  autoReplayRef.current = autoReplay;
  const [replay, setReplay] = useState<{
    highlight: Highlight;
    startedAt: number;
    durationMs: number;
  } | null>(null);
  const replayRef = useRef<typeof replay>(null);
  replayRef.current = replay;
  const [replayMatch, setReplayMatch] = useState<LiveMatchState | null>(null);
  const [replayProgress, setReplayProgress] = useState(0);
  const replayFrameRef = useRef<MatchFrameBuffer>({
    prev: null,
    curr: structuredClone(initialMatch),
    lastTickAt: performance.now(),
    tickMs: 50
  });
  const matchRef = useRef(match);
  matchRef.current = match;

  const startReplay = (highlight: Highlight) => {
    if (highlight.frames.length < 2) return;
    const span = highlight.frames[highlight.frames.length - 1].t - highlight.frames[0].t;
    // Slow motion: recorded seconds play back at ~0.38x.
    const durationMs = Math.max(2600, (span / 0.38) * 1000);
    setReplay({ highlight, startedAt: performance.now(), durationMs });
    setReplayProgress(0);
  };
  const startReplayRef = useRef(startReplay);
  startReplayRef.current = startReplay;

  // Replay playback clock: sample recorded frames, never re-simulate.
  useEffect(() => {
    if (!replay) {
      setReplayMatch(null);
      return;
    }
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - replay.startedAt;
      const progress = Math.min(1, elapsed / replay.durationMs);
      setReplayProgress(progress);
      const frames = replay.highlight.frames;
      const t = frames[0].t + progress * (frames[frames.length - 1].t - frames[0].t);
      const frame = sampleReplay(frames, t);
      if (frame) {
        const state = buildReplayState(matchRef.current, frame);
        replayFrameRef.current.prev = captureMatchSnapshot(replayFrameRef.current.curr);
        replayFrameRef.current.curr = state;
        replayFrameRef.current.lastTickAt = performance.now();
        replayFrameRef.current.tickMs = 50;
        setReplayMatch(state);
      }
      if (progress >= 1) setReplay(null);
    }, 50);
    return () => window.clearInterval(timer);
  }, [replay]);

  const manualReplay = () => {
    const last = highlights[highlights.length - 1];
    if (last) {
      startReplay(last);
      return;
    }
    const frames = replayBufferRef.current.lastSeconds(9);
    if (frames.length >= 2) {
      startReplay({
        id: `manual-${Date.now()}`,
        minute: matchRef.current.minute,
        kind: 'manual',
        label: tL(lang, '手动回放', 'Manual replay'),
        frames
      });
    }
  };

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
      if (replayRef.current) return; // live sim pauses during replay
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
      // REQ-G3: advance in <=0.05 visual-second substeps and record a
      // snapshot after each, so replay frames are one sim tick apart
      // at any playback speed (no teleporting bodies or ball).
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
        replayBufferRef.current.push(
          captureReplayFrame(next, next.sim?.time ?? 0)
        );
        if (next.phase === 'halftime' || next.phase === 'fulltime') break;
      }
      frameRef.current.prev = snap;
      frameRef.current.curr = next;
      frameRef.current.lastTickAt = performance.now();
      frameRef.current.tickMs = intervalMs;
      const simT = next.sim?.time ?? 0;
      for (const evt of next.events) {
        if (seenEventIdsRef.current.has(evt.id)) continue;
        seenEventIdsRef.current.add(evt.id);
        const isPenaltyAward =
          evt.type === 'tackle' && /点球|Penalty!/.test(evt.text);
        const kind: Highlight['kind'] | null =
          evt.type === 'goal' || evt.type === 'penalty_scored'
            ? 'goal'
            : isPenaltyAward || evt.type === 'penalty_missed'
              ? 'penalty'
              : evt.type === 'red'
                ? 'red'
                : evt.type === 'offside'
                  ? 'var'
                  : evt.type === 'woodwork'
                    ? 'woodwork'
                    : evt.type === 'shot_saved'
                      ? 'save'
                      : null;
        if (kind && !pendingHighlightRef.current) {
          pendingHighlightRef.current = {
            kind,
            label: evt.text.replace(/^[⚽🚑🔥🏆⭐⚠️📰📺🎙️📊⏱️\s]+/u, '').slice(0, 64),
            minute: evt.minute,
            eventT: simT,
            captureAtT: simT + 1.5,
            // Goals and controversial calls auto-replay; the rest join
            // the highlights list for manual playback.
            auto: kind === 'goal' || kind === 'penalty' || kind === 'red' || kind === 'var'
          };
        }
      }
      const pending = pendingHighlightRef.current;
      if (pending && simT >= pending.captureAtT) {
        pendingHighlightRef.current = null;
        const frames = replayBufferRef.current.slice(
          pending.eventT - 8.5,
          pending.captureAtT
        );
        if (frames.length >= 2) {
          const highlight: Highlight = {
            id: `hl-${pending.minute}-${pending.kind}-${Math.round(pending.eventT * 10)}`,
            minute: pending.minute,
            kind: pending.kind,
            label: pending.label,
            frames
          };
          setHighlights((prevHl) =>
            prevHl.some((h) => h.id === highlight.id) ? prevHl : [...prevHl, highlight]
          );
          if (
            pending.auto &&
            autoReplayRef.current &&
            !replayRef.current &&
            next.phase !== 'fulltime'
          ) {
            startReplayRef.current(highlight);
          }
        }
      }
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
    setSpeed(1);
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
      {/* Landscape two-column layout (orientation:landscape + min-width:700px):
          left ~320px function rail (scoreboard, momentum/xG, 2D/3D switch,
          speed/pause, subs/tactics tabs, replay), right pitch maximised with
          an events/stats strip underneath. Portrait rules are untouched:
          every rule below lives inside the landscape media query, and the
          fm-lm-* classes are inert hooks outside it. Camera buttons live
          inside Match3D (overlay on the pitch); they get 44px targets here. */}
      <style>{`
        .fm-lm-strip { display: none; }
        @media (orientation: landscape) and (min-width: 700px) {
          .fm-lm {
            display: grid;
            grid-template-columns: 320px minmax(0, 1fr);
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
          /* Momentum/xG charts move into the left rail (were landscape:hidden). */
          .fm-lm .fm-lm-charts { display: block; }
          .fm-lm .fm-lm-body { display: contents; }
          .fm-lm .fm-lm-side {
            grid-area: side;
            width: auto;
            max-width: none;
            min-height: 0;
            height: auto;
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: 12px;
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
          /* 3D/2D surface takes every pixel the strip does not. */
          .fm-lm .fm-lm-pitch > :first-child {
            flex: 1 1 auto;
            min-height: 0;
            height: auto;
          }
          .fm-lm .fm-lm-pitch > :first-child > * { min-height: 0; }
          .fm-lm .fm-lm-strip {
            display: flex;
            flex: none;
            align-items: stretch;
            gap: 8px;
            min-height: 56px;
            max-height: 76px;
          }
          /* Narrow rail: stack grids that assume a wide column. */
          .fm-lm .fm-lm-brief-xi,
          .fm-lm .fm-lm-player-grid,
          .fm-lm .fm-lm-talk-grid,
          .fm-lm .fm-lm-tactics-grid { grid-template-columns: minmax(0, 1fr); }
          .fm-lm .fm-lm-formation { grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .fm-lm .fm-lm-commentary { max-height: none; overflow: visible; }
          .fm-lm .fm-lm-replay { flex-wrap: wrap; }
          .fm-lm .fm-hud-charts svg { height: 48px; }
          /* Touch targets >= 44px across the whole match page. */
          .fm-lm button { min-height: 44px; }
          .fm-lm .fm-lm-viewswitch button,
          .fm-lm .fm-lm-controls button,
          .fm-lm .fm-hud-chart-tab,
          .fm-lm .fm-hud-chart-collapse,
          .fm-lm .fm-lm-pitch button { min-width: 44px; }
          .fm-lm .fm-lm-replay label { min-height: 44px; }
          .fm-lm .fm-lm-replay input[type="checkbox"] { width: 20px; height: 20px; flex: none; }
          .fm-lm .fm-lm-data summary {
            min-height: 44px;
            display: flex;
            align-items: center;
          }
          html[data-theme="light"] .fm-lm .fm-lm-head,
          html[data-theme="light"] .fm-lm .fm-lm-side { border-right-color: #e2e8f0; }
          html[data-theme="light"] .fm-lm .fm-lm-head { border-bottom-color: #e2e8f0; }
        }
      `}</style>

      <div className="fm-lm-head bg-slate-950/95 border-b border-slate-800 px-3 pb-2.5 safe-modal-top">
        <div className="max-w-2xl mx-auto flex items-center justify-between text-[11px] mb-1.5">
          <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            {displayLeague({ id: fixture.competitionId, name: match.competitionName }, lang)} ·{' '}
            {lang === 'en' ? formatDateLocalized(fixture.date, lang) : formatChineseDate(fixture.date)}
          </span>
          <div className="fm-lm-viewswitch flex gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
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
        <div className="fm-lm-charts max-w-2xl mx-auto mt-1.5 landscape:hidden">
          <MatchCharts match={match} samples={chartSamples} homeClub={homeClub} awayClub={awayClub} windows={match.sim ? momentumWindowsOf(match.sim) : undefined} />
        </div>
      </div>

      {/* REQ-E5 landscape: pitch takes the full height, controls dock
          into a side rail. Portrait keeps the single scrolling column. */}
      <div className="fm-lm-body flex-1 min-h-0 overflow-y-auto landscape:overflow-hidden landscape:flex">
        <div className="fm-lm-pitch relative px-3 pt-3 max-w-2xl w-full mx-auto landscape:max-w-none landscape:flex-1 landscape:min-w-0 landscape:py-3 landscape:h-full">
          {viewMode === '3d' ? (
            <Match3D
              match={replayMatch ?? match}
              homeClub={homeClub}
              awayClub={awayClub}
              speed={replay ? 0.4 : speed}
              frameRef={replay ? replayFrameRef : frameRef}
              forcedCameraMode={replay ? replayAngleAt(replayProgress) : null}
            />
          ) : (
            <Pitch2D
              match={replayMatch ?? match}
              homeClub={homeClub}
              awayClub={awayClub}
              speed={replay ? 0.4 : speed}
              frameRef={replay ? replayFrameRef : frameRef}
            />
          )}
          {/* REQ-G3 replay banner + skip */}
          {replay && (
            <div className="absolute top-5 left-5 right-5 flex items-center justify-between gap-2 pointer-events-none">
              <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-black tracking-wide shadow-lg">
                ▶ {tL(lang, '回放', 'REPLAY')} · {replay.highlight.minute}&apos;{' '}
                {viewMode === '3d'
                  ? replayAngleAt(replayProgress) === 'broadcast'
                    ? tL(lang, '转播机位', 'TV angle')
                    : replayAngleAt(replayProgress) === 'goal'
                      ? tL(lang, '球门机位', 'Goal angle')
                      : tL(lang, '边线机位', 'Sideline angle')
                  : tL(lang, '慢动作', 'Slow motion')}
              </span>
              <button
                onClick={() => setReplay(null)}
                className="pointer-events-auto px-2.5 py-1 rounded-lg bg-slate-950/85 border border-white/25 text-white text-[11px] font-bold flex items-center gap-1"
              >
                <X className="w-3 h-3" /> {tL(lang, '跳过回放', 'Skip replay')}
              </button>
            </div>
          )}
          {/* REQ-G2/G4 staged-moment banner (sub handover, physios...) */}
          {!replay && cueBanner && (
            <div className="absolute bottom-12 inset-x-0 flex justify-center pointer-events-none px-4">
              <span className="px-3.5 py-1.5 rounded-full bg-slate-950/85 border border-amber-400/50 text-amber-200 text-[11px] font-bold shadow-xl text-center">
                {cueBanner}
              </span>
            </div>
          )}

          {/* Landscape-only strip: latest events / key stats, switchable.
              Hidden in portrait and narrow landscape (see fm-lm <style>). */}
          <div className="fm-lm-strip bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1.5">
            <div className="flex flex-none gap-1" role="tablist" aria-label={tL(lang, '事件 / 统计', 'Events / Stats')}>
              {(
                [
                  ['events', tL(lang, '事件流', 'Events')],
                  ['stats', tL(lang, '统计', 'Stats')]
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={stripTab === key}
                  onClick={() => setStripTab(key)}
                  className={`px-3 rounded-lg text-xs font-bold ${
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
                  {tL(lang, '控球', 'Possession')}{' '}
                  <b className="text-white">
                    {Math.round((match.homePossessionTicks / Math.max(1, match.homePossessionTicks + match.awayPossessionTicks)) * 100)}%-
                    {Math.round((match.awayPossessionTicks / Math.max(1, match.homePossessionTicks + match.awayPossessionTicks)) * 100)}%
                  </b>
                </span>
                <span>{tL(lang, '射门', 'Shots')} <b className="text-white">{match.homeShots}-{match.awayShots}</b></span>
                <span>{tL(lang, '射正', 'On target')} <b className="text-white">{match.homeShotsOnTarget}-{match.awayShotsOnTarget}</b></span>
                <span>xG <b className="text-white">{match.homeXG.toFixed(2)}-{match.awayXG.toFixed(2)}</b></span>
                <span>{tL(lang, '角球', 'Corners')} <b className="text-white">{match.homeCorners}-{match.awayCorners}</b></span>
                <span>{tL(lang, '犯规', 'Fouls')} <b className="text-white">{match.homeFouls}-{match.awayFouls}</b></span>
              </div>
            )}
          </div>
        </div>
        <div className="fm-lm-side px-3 py-3 max-w-2xl w-full mx-auto space-y-3 landscape:w-[384px] landscape:flex-none landscape:max-w-[384px] landscape:overflow-y-auto landscape:h-full">

        {/* REQ-G2 matchday ceremony: stakes banner, officials, weather,
            announced lineups, key duels, media build-up. */}
        {briefing && matchday && (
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
              <div
                className={`font-black ${
                  matchday.stakesLevel >= 2 ? 'text-lg text-amber-200' : 'text-sm text-slate-100'
                }`}
              >
                {briefing.banner.title}
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">{briefing.banner.subtitle}</div>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
              <span className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                🧑‍⚖️ {tL(lang, '主裁判', 'Referee')}: {matchday.refereeName} ·{' '}
                {strictnessLabel(matchday.refereeStrictness)}
              </span>
              <span className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                🌦️ {weatherLabel(matchday.weatherKind)} · {matchday.weatherTempC}°C ·{' '}
                {tL(lang, '风速', 'Wind')} {matchday.windKph}km/h
              </span>
              <span className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                🏟️ {match.stadiumName}
              </span>
            </div>
            {/* Kits + announced XIs */}
            <div className="fm-lm-brief-xi grid grid-cols-2 gap-2">
              {(
                [
                  [homeClub, homeKit, match.homePlayers],
                  [awayClub, awayKit, match.awayPlayers]
                ] as const
              ).map(([club, kit, xi]) => (
                <div key={club.id} className="bg-slate-950/60 rounded-lg border border-slate-800 p-2">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="w-6 h-7 rounded-t-md rounded-b-sm border border-white/30 shrink-0"
                      style={kitSwatchStyle(kit)}
                      aria-label={tL(lang, '球衣', 'Kit')}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-black text-white truncate">
                        {displayClubName(club, true, lang)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {club.tactics.formation} · {tL(lang, '首发公布', 'Starting XI')}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    {xi.map((mp) => (
                      <div key={mp.playerId} className="flex items-center gap-1.5 text-[10px] text-slate-300">
                        <span className="w-5 text-right font-mono text-slate-500">{mp.number}</span>
                        <span
                          className={`px-1 rounded border text-[9px] whitespace-nowrap shrink-0 ${positionColor(mp.position)}`}
                        >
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
                  <div key={m.label} className="text-[11px] text-slate-300 flex gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-200 font-bold shrink-0">
                      {m.label}
                    </span>
                    <span>{m.note}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-1 border-t border-slate-800 pt-2">
              {briefing.media.map((line) => (
                <div key={line} className="text-[11px] text-slate-400 leading-relaxed">
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* REQ-G3 replay controls + highlights list (no video export) */}
        {match.phase !== 'pre_match' && (
          <div className="fm-lm-replay flex items-center gap-2 bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-2">
            <button
              onClick={manualReplay}
              disabled={Boolean(replay)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Rewind className="w-3.5 h-3.5" />
              {highlights.length
                ? tL(lang, '回放上一集锦', 'Replay last highlight')
                : tL(lang, '回放最近9秒', 'Replay last 9s')}
            </button>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoReplay}
                onChange={(e) => setAutoReplay(e.target.checked)}
                className="accent-rose-500"
              />
              {tL(lang, '进球/争议自动回放', 'Auto-replay goals & controversy')}
            </label>
            <span className="ml-auto text-[10px] text-slate-500">
              {tL(lang, `集锦 ${highlights.length}`, `${highlights.length} highlights`)}
            </span>
          </div>
        )}
        {highlights.length > 0 && (
          <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
            <div className="text-[11px] font-black text-slate-200">
              🎞️ {tL(lang, '本场集锦（点击回放）', 'Match Highlights (tap to replay)')}
            </div>
            {highlights.map((h) => (
              <button
                key={h.id}
                onClick={() => startReplay(h)}
                disabled={Boolean(replay)}
                className="w-full flex items-center gap-2 text-left px-2.5 py-1.5 rounded-lg bg-slate-800/70 hover:bg-rose-500/20 border border-slate-700/70 disabled:opacity-50 transition"
              >
                <span className="font-mono font-black text-[10px] px-1.5 py-0.5 rounded bg-rose-600 text-white shrink-0">
                  {h.minute}&apos;
                </span>
                <span className="text-[11px] text-slate-200 truncate flex-1">{displayText(h.label)}</span>
                <Play className="w-3.5 h-3.5 text-rose-300 shrink-0" />
              </button>
            ))}
          </div>
        )}

        {/* REQ-G2 post-match reaction, upgraded with the stakes */}
        {match.phase === 'fulltime' && matchday && (
          <div
            className={`rounded-xl border p-3 space-y-1.5 ${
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

        <details
          className="fm-lm-data group"
          open={dataPanelOpen || match.phase === 'halftime' || match.phase === 'fulltime'}
          onToggle={(e) => setDataPanelOpen((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer text-[11px] font-bold text-slate-400 py-0.5 select-none">
            {tL(lang, '数据面板（控球 / 射门 / xG / 关键事件）', 'Data Panel (Possession / Shots / xG / Events)')}
          </summary>
          <div className="space-y-2 mt-1.5">
            <MatchStatBars match={match} homeClub={homeClub} awayClub={awayClub} />
            <EventTimeline match={match} />
          </div>
        </details>

        <div className="fm-lm-controls flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl p-2">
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
              <div className="fm-lm-talk-grid grid grid-cols-1 sm:grid-cols-2 gap-1.5">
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

        <div className="fm-lm-tabs grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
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
          <div className="fm-lm-commentary bg-slate-900/75 border border-slate-800 rounded-xl p-2.5 space-y-2 max-h-60 overflow-y-auto">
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
                    <span>{displayText(evt.text)}</span>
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
  );
};
