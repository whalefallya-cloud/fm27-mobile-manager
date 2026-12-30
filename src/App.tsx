import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  Clapperboard,
  FastForward,
  Newspaper,
  Play,
  Save,
  Settings,
  Shield,
  Shirt,
  Trophy
} from 'lucide-react';
import { autoPickLineup, createNewGameWorld } from './data/worldGenerator';
import { createLiveMatch, quickSimulateMatch } from './engine/matchEngine';
import {
  flushPendingGameSave,
  getActiveSlotId,
  listSaveSlots,
  loadGameFromSlot,
  onSaveStorageWarning,
  rebuildSaveMetaIndex,
  requestPersistentStorage,
  saveGameToSlot,
  scheduleGameSave
} from './engine/saveStorage';
import {
  advanceDay,
  advanceDeadlineHour,
  applyMatchResult,
  assignMentoringPair,
  assignScout,
  attendBoardMeeting,
  autoRegisterClubSquad,
  continueCalendar,
  decideDeadlineDay,
  demotePlayerToTier,
  drawNextDomesticCupTeam,
  drawNextDomesticCupTie,
  executeDomesticCupDraw,
  fillReserveTeamWithAI,
  holdPlayerTalk,
  promoteYouthPlayer,
  renewPlayerContract,
  respondToIncomingOffer,
  runDailyTrainingAction,
  runInteractiveEuropeanDraw,
  runInteractiveEuropeanDrawSingleStep,
  runInteractiveEuropeanDrawTeamStep,
  scoutYouthRegion,
  signFreeAgent,
  signRecruitedYouth,
  signYouthCandidate,
  startNextSeason,
  togglePlayerRegistration,
  upgradeFacility
} from './engine/seasonEngine';
import { actionableUnreadCount } from './engine/worldMemory';
import { resolveBoardSaleDemand } from './engine/managerReputationEngine';
import { beginRngFromState, commitRngToState, resetRngSync } from './engine/rng';
import { isCupDrawBannerVisible } from './engine/boardAndCupDrawEngine';
import { acceptOutgoingLoanOffer, exerciseLoanBuyOption, resolvePendingLoanDecision } from './engine/transferEngine';
import {
  answerPressConference,
  investManagerSkillPoint,
  purchaseManagerPerk,
  rejectJobOffer,
  requestClubPayRaise,
  switchClubJob,
  upgradeManagerLicense
} from './engine/managerEngine';
import { congratulateAwardCeremony, dismissAwardCeremony } from './engine/awardsEngine';
import {
  allocateBudgetFund,
  launchCommercialCampaign,
  setClubCommercialPricing,
  signClubSponsorDeal,
  startStadiumExpansion,
  updateClubTransferSharePct,
  upgradeMerchandiseEmpire
} from './engine/financeEngine';
import { setTicketPricing } from './engine/ticketEngine';
import {
  answerPressConferenceQuestion,
  delegatePressConferenceToAssistant
} from './engine/pressAndReportsEngine';
import { fireStaffMember, hireStaffMember } from './engine/staffEngine';
import {
  applyMedicalTreatment,
  resolveStaffDelegationAction,
  toggleMedicalLightLoad
} from './engine/staffBriefingsEngine';
import { formatChineseDate, formatMoney } from './engine/utils';
import { displayClubName, formatDateLocalized, displayText, registerFictionalEntities, tL, useLang } from './i18n';
import type {
  ClubFacilities,
  Fixture,
  GameState,
  LiveMatchState,
  ManagerAttributes,
  ManagerCreationConfig,
  Player,
  PressConferenceSession,
  SandboxConfig,
  Tactics,
  TrainingFocus,
  TrainingIntensity
} from './types/game';
import { AwardCeremonyModal } from './components/AwardCeremonyModal';
import { BoardMeetingModal } from './components/BoardMeetingModal';
import { ClubBadge } from './components/ClubBadge';
import { ClubInspectorModal } from './components/ClubInspectorModal';
import { ClubTab } from './components/ClubTab';
import { CompetitionsTab } from './components/CompetitionsTab';
import { DashboardTab } from './components/DashboardTab';
import { DocumentaryModal } from './components/DocumentaryModal';
import { DomesticCupDrawModal } from './components/DomesticCupDrawModal';
import { EuropeanDrawModal } from './components/EuropeanDrawModal';
import { GameSettingsModal } from './components/GameSettingsModal';
import { JobInterviewModal } from './components/JobInterviewModal';
import { LiveMatchModal } from './components/LiveMatchModal';
import { LoanDecisionModal } from './components/LoanDecisionModal';
import { NewGameScreen, type EntryScreenStage } from './components/NewGameScreen';
import {
  applyPreferencesToDocument,
  loadUserPreferences,
  type UserPreferences
} from './utils/userPreferences';
import {
  applyDisplaySettings,
  loadDisplaySettings,
  registerBackNavigationHandler,
  saveDisplaySettings,
  syncNativeInsetsOnce,
  type DisplaySettings
} from './utils/nativeDisplay';
import { playError, playNotify, playUiClick, unlockSound } from './utils/sound';
import { OnboardingGuideModal } from './components/OnboardingGuideModal';
import { PlayerComparisonModal } from './components/PlayerComparisonModal';
import { PlayerModal } from './components/PlayerModal';
import { PressConferenceModal } from './components/PressConferenceModal';
import { TacticsTab } from './components/TacticsTab';
import { TransferNegotiationModal } from './components/TransferNegotiationModal';
import { TransfersTab } from './components/TransfersTab';

type MainTab = 'home' | 'tactics' | 'competitions' | 'transfers' | 'club';

export function App() {
  const lang = useLang();
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [entryStage, setEntryStage] = useState<EntryScreenStage>('cover');
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>(() => loadDisplaySettings());
  const [userPrefs, setUserPrefs] = useState<UserPreferences>(() => loadUserPreferences());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [documentaryOpen, setDocumentaryOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState<string>(() => getActiveSlotId());
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  // Landscape rail: per-tab sub-page selection + accordion expansion.
  // Lifted here so the rail's second-level menu and each tab's own
  // (portrait) sub-nav always agree.
  const [subTabs, setSubTabs] = useState<Record<MainTab, string>>({
    home: 'all',
    tactics: 'squad',
    competitions: 'leagues',
    transfers: 'market',
    club: 'dossier'
  });
  const [newsChannel, setNewsChannel] = useState<'all' | 'inbox' | 'portal'>('inbox');
  const [expandedTab, setExpandedTab] = useState<MainTab | null>('home');
  const goToTab = (tab: MainTab, sub?: string) => {
    setActiveTab(tab);
    setExpandedTab(tab);
    if (sub) setSubTabs((prev) => ({ ...prev, [tab]: sub }));
  };
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [deepLinkRoute, setDeepLinkRoute] = useState<{
    tab: MainTab;
    subTab?: string;
    nonce: number;
  } | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [comparisonPlayerAId, setComparisonPlayerAId] = useState<string | null>(null);
  const [inspectClubId, setInspectClubId] = useState<string | null>(null);
  const [directNegTarget, setDirectNegTarget] = useState<{
    playerId: string;
    mode: 'transfer' | 'loan';
  } | null>(null);
  const [activePressSession, setActivePressSession] = useState<PressConferenceSession | null>(null);
  const [activeCeremonyId, setActiveCeremonyId] = useState<string | null>(null);
  const [activeDrawCompId, setActiveDrawCompId] = useState<'ucl' | 'uel' | 'uecl' | null>(null);
  const [activeCupDrawId, setActiveCupDrawId] = useState<string | null>(null);
  const [interviewTarget, setInterviewTarget] = useState<{ clubId: string; offerId?: string } | null>(
    null
  );
  const [activeMatch, setActiveMatch] = useState<{
    fixture: Fixture;
    initialMatch: LiveMatchState;
  } | null>(null);
  const [toast, setToast] = useState<{ message: string; ok: boolean } | null>(null);

  useEffect(() => {
    void applyDisplaySettings(displaySettings);
    void syncNativeInsetsOnce(displaySettings);
    saveDisplaySettings(displaySettings);
  }, [displaySettings]);

  const activeUserClubColors = useMemo(() => {
    if (!gameState) return undefined;
    const c = gameState.clubs[gameState.userClubId];
    return c ? { primary: c.primaryColor, secondary: c.secondaryColor } : undefined;
  }, [gameState?.userClubId, gameState?.clubs]);

  // Register fictional text mappings synchronously during render so
  // already-generated news text fictionalizes in the same paint.
  if (gameState && (userPrefs.nameMode ?? 'real') === 'fictional') {
    registerFictionalEntities(gameState.clubs, gameState.players, gameState.staff);
  }

  useEffect(() => {
    applyPreferencesToDocument(userPrefs, activeUserClubColors);
    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: light)')
        : null;
    const listener = () => applyPreferencesToDocument(userPrefs, activeUserClubColors);
    mq?.addEventListener?.('change', listener);
    return () => mq?.removeEventListener?.('change', listener);
  }, [userPrefs, activeUserClubColors]);

  useEffect(() => {
    const offWarn = onSaveStorageWarning((msg) => showToast(msg, false));
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingGameSave();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      offWarn();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Preload slot metadata on launch, request persistent storage, and self-heal IDB index
  useEffect(() => {
    let mounted = true;
    void requestPersistentStorage();
    void rebuildSaveMetaIndex()
      .then(() => loadGameFromSlot(activeSlot))
      .finally(() => {
        if (mounted) {
          setInitializing(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(
    () =>
      registerBackNavigationHandler(() => {
        if (activeMatch) return true;
        if (!gameState) {
          if (entryStage === 'club') {
            setEntryStage('coach');
            return true;
          }
          if (entryStage === 'coach') {
            setEntryStage('menu');
            return true;
          }
          if (entryStage === 'menu') {
            setEntryStage('cover');
            return true;
          }
          return false;
        }
        if (activeTab !== 'home') {
          setActiveTab('home');
          return true;
        }
        return false;
      }, displaySettings.swipeBackEnabled),
    [activeMatch, gameState, entryStage, activeTab, displaySettings.swipeBackEnabled]
  );

  const showToast = (message: string, ok = true) => {
    if (!message || !message.trim()) return;
    setToast({ message, ok });
    if (ok) playNotify();
    else playError();
  };

  // Sound: unlock AudioContext on first gesture; subtle UI click feedback.
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      unlockSound();
      if ((e.target as HTMLElement)?.closest?.('button')) playUiClick();
    };
    window.addEventListener('pointerdown', onPointer, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 1000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const enqueuePushNews = (_draft: GameState) => {
    // News push banner disabled: all dispatches stay cleanly inside the inbox tab.
  };

  const applyAutoPressDelegation = (draft: GameState) => {
    if (!userPrefs.autoDelegatePrePress) return;
    const pendingPre = (draft.pendingPressConferences ?? []).filter(
      (s) => s.phase === 'pre_match' && !s.completed
    );
    for (const s of pendingPre) {
      delegatePressConferenceToAssistant(draft, s.id);
    }
  };

  const mutateGame = (mutator: (draft: GameState) => void, autoSave = true, immediateSave = false) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const draft = structuredClone(prev);
      beginRngFromState(draft);
      try {
        mutator(draft);
        applyAutoPressDelegation(draft);
      } finally {
        commitRngToState(draft);
      }
      enqueuePushNews(draft);
      if (autoSave) {
        if (immediateSave) void saveGameToSlot(activeSlot, draft);
        else scheduleGameSave(activeSlot, draft);
      }
      return draft;
    });
  };

  const commitDraftSync = (mutator: (draft: GameState) => void, autoSave = true, immediateSave = false) => {
    if (!gameState) return;
    const draft = structuredClone(gameState);
    beginRngFromState(draft);
    try {
      mutator(draft);
      applyAutoPressDelegation(draft);
    } finally {
      commitRngToState(draft);
    }
    enqueuePushNews(draft);
    setGameState(draft);
    if (autoSave) {
      if (immediateSave) void saveGameToSlot(activeSlot, draft);
      else scheduleGameSave(activeSlot, draft);
    }
  };

  const handleStartNewGame = (
    clubId: string,
    managerConfig: string | ManagerCreationConfig,
    sandboxConfig?: SandboxConfig
  ) => {
    resetRngSync();
    const world = createNewGameWorld(clubId, managerConfig, sandboxConfig);
    void saveGameToSlot(activeSlot, world);
    setGameState(world);
    setActiveTab('home');
    try {
      if (!localStorage.getItem('fm27_onboarding_seen_v1')) {
        setShowOnboarding(true);
      }
    } catch {
      setShowOnboarding(true);
    }
    showToast(`欢迎上任 ${world.clubs[clubId].name} 主教练！`);
  };

  const navigateWithDeepLink = (tab: 'tactics' | 'competitions' | 'transfers' | 'club', subTab?: string) => {
    setActiveTab(tab);
    setExpandedTab(tab);
    if (subTab) {
      // Normalise aliases the tabs accept so the rail highlight matches.
      const normalised =
        subTab === 'youth_intake' ? 'youth' : subTab === 'career' ? 'jobs' : subTab;
      setSubTabs((prev) => ({ ...prev, [tab]: normalised }));
      setDeepLinkRoute({ tab, subTab, nonce: Date.now() });
    }
  };

  const handleLoadSlot = async (slotId: string) => {
    const loaded = await loadGameFromSlot(slotId);
    if (!loaded) {
      showToast('读取存档失败', false);
      return;
    }
    resetRngSync();
    setActiveSlot(slotId);
    setGameState(loaded);
    setActiveTab('home');
    showToast(`已载入 ${loaded.clubs[loaded.userClubId].name} 存档`);
  };

  const todayUserFixture = useMemo(() => {
    if (!gameState || gameState.seasonEnded) return null;
    return (
      gameState.fixtures.find(
        (f) =>
          f.date === gameState.currentDate &&
          !f.played &&
          (f.homeClubId === gameState.userClubId || f.awayClubId === gameState.userClubId)
      ) ?? null
    );
  }, [gameState]);

  const upcomingUserFixture = useMemo(() => {
    if (!gameState || gameState.seasonEnded) return null;
    return (
      gameState.fixtures
        .filter(
          (f) =>
            !f.played &&
            f.date >= gameState.currentDate &&
            (f.homeClubId === gameState.userClubId || f.awayClubId === gameState.userClubId)
        )
        .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
    );
  }, [gameState]);

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#0b111e] text-slate-300 flex items-center justify-center text-sm font-bold">
        正在载入数据库与存档...
      </div>
    );
  }

  if (!gameState) {
    return (
      <>
        <NewGameScreen
          saves={listSaveSlots()}
          stage={entryStage}
          onChangeStage={setEntryStage}
          onStartNewGame={handleStartNewGame}
          onLoadSlot={handleLoadSlot}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        {settingsOpen && (
          <GameSettingsModal
            settings={displaySettings}
            onUpdateSettings={setDisplaySettings}
            onPreferencesChange={setUserPrefs}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </>
    );
  }

  const userClub = gameState.clubs[gameState.userClubId];
  const unreadNewsCount = actionableUnreadCount(gameState);
  const pendingOffersCount = gameState.transferOffers.filter(
    (o) => o.isIncomingToUser && (o.status === 'pending' || o.status === 'countered')
  ).length;
  const pendingJobsCount = gameState.jobOffers.filter((j) => j.status === 'pending').length;
  const pendingDrawCount =
    (['ucl', 'uel', 'uecl'] as const).filter(
      (id) => Boolean(gameState.european[id]?.pendingDrawPairs)
    ).length +
    // Badge follows the banner rule: a seeded-but-not-yet-held cup draw
    // (e.g. round 1 at an August season start) must not nag.
    Object.values(gameState.domesticCupDraws ?? {}).filter((d) =>
      isCupDrawBannerVisible(d, gameState.currentDate, gameState.season)
    ).length;

  const selectedPlayer = selectedPlayerId ? gameState.players[selectedPlayerId] ?? null : null;
  const inspectedClub = inspectClubId ? gameState.clubs[inspectClubId] ?? null : null;
  const activeCeremony = activeCeremonyId
    ? (gameState.pendingCeremonies ?? []).find((c) => c.id === activeCeremonyId) ?? null
    : null;
  const interviewClub = interviewTarget ? gameState.clubs[interviewTarget.clubId] ?? null : null;

  const openClubInspector = (clubId: string) => {
    if (!gameState.clubs[clubId]) return;
    setSelectedPlayerId(null);
    setInspectClubId(clubId);
  };

  const handleToggleFollowClub = (clubId: string) => {
    let added = false;
    const cName = gameState.clubs[clubId]?.shortName ?? '俱乐部';
    commitDraftSync((draft) => {
      draft.followedClubIds ??= [];
      if (draft.followedClubIds.includes(clubId)) {
        draft.followedClubIds = draft.followedClubIds.filter((id) => id !== clubId);
        added = false;
      } else {
        draft.followedClubIds.push(clubId);
        added = true;
      }
    });
    showToast(
      added ? `已关注 ${cName}（将在新闻与俱乐部顶部栏同步追踪）` : `已取消关注 ${cName}`
    );
  };

  const handleToggleShortlist = (playerId: string) => {
    let added = false;
    const pName = gameState.players[playerId]?.name ?? '球员';
    commitDraftSync((draft) => {
      draft.shortlistedPlayerIds ??= [];
      if (draft.shortlistedPlayerIds.includes(playerId)) {
        draft.shortlistedPlayerIds = draft.shortlistedPlayerIds.filter((id) => id !== playerId);
        added = false;
      } else {
        draft.shortlistedPlayerIds.push(playerId);
        added = true;
      }
    });
    showToast(added ? `已将 ${pName} 加入转会关注列表` : `已将 ${pName} 移出关注列表`);
  };

  const handleToggleFollowPlayer = (playerId: string) => {
    let added = false;
    const pName = gameState.players[playerId]?.name ?? '球员';
    commitDraftSync((draft) => {
      draft.followedPlayerIds ??= [];
      if (draft.followedPlayerIds.includes(playerId)) {
        draft.followedPlayerIds = draft.followedPlayerIds.filter((id) => id !== playerId);
        added = false;
      } else {
        draft.followedPlayerIds.push(playerId);
        added = true;
      }
    });
    showToast(added ? `已重点关注 ${pName}（动态将推送至新闻中心）` : `已取消关注 ${pName}`);
  };

  const handlePlayMatch = (fixture: Fixture) => {
    // REQ-G2: real table context so derby/final/relegation stakes are
    // classified from the actual standings, not guessed.
    beginRngFromState(gameState);
    const initialMatch = createLiveMatch(
      fixture,
      gameState.clubs,
      gameState.players,
      true,
      gameState.fixtures,
      {
        standings: gameState.standings[fixture.competitionId],
        relegationSpots: gameState.leagues[fixture.competitionId]?.relegationSpots
      }
    );
    setActiveMatch({ fixture, initialMatch });
  };

  const finalizeMatchAndAdvanceDay = (
    draft: GameState,
    fixId: string,
    finalMatch: LiveMatchState
  ) => {
    const fix = draft.fixtures.find((f) => f.id === fixId);
    if (fix) {
      applyMatchResult(draft, fix, finalMatch);
    }
    const moreToday = draft.fixtures.some(
      (f) =>
        f.date === draft.currentDate &&
        !f.played &&
        (f.homeClubId === draft.userClubId || f.awayClubId === draft.userClubId)
    );
    if (!moreToday) {
      advanceDay(draft);
    }
    // v3.0 REQ-B2: routine next-day dispatches must not bury the match
    // report + reaction; float them back to the top of the inbox.
    const matchNews = draft.news.filter((n) => n.relatedFixtureId === fixId);
    if (matchNews.length > 0) {
      draft.news = [
        ...matchNews,
        ...draft.news.filter((n) => n.relatedFixtureId !== fixId)
      ];
    }
  };

  const handleCompleteLiveMatch = (finalMatch: LiveMatchState) => {
    if (!activeMatch) return;
    const fixId = activeMatch.fixture.id;
    mutateGame((draft) => {
      finalizeMatchAndAdvanceDay(draft, fixId, finalMatch);
    }, true, true);
    setActiveMatch(null);
  };

  const handleQuickSimulateMatch = (fixture: Fixture) => {
    mutateGame((draft) => {
      const fix = draft.fixtures.find((f) => f.id === fixture.id);
      if (fix && !fix.played) {
        const res = quickSimulateMatch(fix, draft.clubs, draft.players);
        finalizeMatchAndAdvanceDay(draft, fix.id, res);
      }
    }, true, true);
    showToast('本场比赛已速算完毕，进入下一个工作日');
  };

  // Shallow-path immutable update (zero full-tree clone latency on tactical drags/swaps!)
  const handleUpdateTactics = (patch: Partial<Tactics>) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const curClub = prev.clubs[prev.userClubId];
      if (!curClub) return prev;
      const mergedTactics: Tactics = { ...curClub.tactics, ...patch };
      const lineupIds = new Set(mergedTactics.lineup.filter(Boolean));
      mergedTactics.bench = Array.from(new Set(mergedTactics.bench))
        .filter((id) => {
          const pl = id ? prev.players[id] : undefined;
          return Boolean(pl && pl.clubId === curClub.id && !lineupIds.has(id));
        })
        .slice(0, 9);
      const next: GameState = {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...curClub,
            tactics: mergedTactics
          }
        }
      };
      scheduleGameSave(activeSlot, next);
      return next;
    });
  };

  const handleAutoPick = () => {
    mutateGame((draft) => {
      const club = draft.clubs[draft.userClubId];
      const clubPlayers = Object.values(draft.players).filter((p) => p.clubId === club.id);
      const picked = autoPickLineup(club.tactics.formation, clubPlayers);
      club.tactics.lineup = picked.lineup;
      club.tactics.bench = picked.bench;
      club.tactics.captainId = picked.captainId;
    });
    showToast(tL(lang, '已按当前阵型与球员状态智能排定最佳阵容', 'Best XI auto-picked by formation & form'));
  };


  // Shared by Dashboard (portrait) and the landscape rail so both entry
  // points run identical continue/advance logic.
  const handleAdvanceOneDay = () => {
    if (gameState.pendingBoardMeeting && !gameState.pendingBoardMeeting.attended) {
      showToast(tL(lang, '请先出席本次俱乐部董事会会议并签署决议！', 'Please attend the board meeting first!'), false);
      return;
    }
    if (
      gameState.deadlineDay &&
      (gameState.deadlineDay.promptPending ||
        (gameState.deadlineDay.participating && !gameState.deadlineDay.completed))
    ) {
      showToast(tL(lang, '当前为转会截止日，请先选择加入按小时大厅或跳过截止日！', 'Deadline Day active — join the lobby or skip!'), false);
      return;
    }
    commitDraftSync((draft) => advanceDay(draft), true, true);
    showToast(tL(lang, '日程已推进 1 天', 'Advanced 1 day'));
  };

  const handleContinueToNextEvent = () => {
    if (gameState.pendingBoardMeeting && !gameState.pendingBoardMeeting.attended) {
      showToast(tL(lang, '请先出席本次俱乐部董事会会议并签署决议！', 'Please attend the board meeting first!'), false);
      return;
    }
    let res = { daysAdvanced: 0, stopReason: '' };
    commitDraftSync((draft) => {
      res = continueCalendar(draft, 7);
    }, true, true);
    if (res.stopReason === 'matchday') {
      showToast(tL(lang, `已推进 ${res.daysAdvanced} 天，今天迎来比赛日！`, `Advanced ${res.daysAdvanced}d — Matchday!`));
    } else if (res.stopReason === 'deadline_day') {
      showToast(tL(lang, '⏰ 今日迎来转会截止日！请选择按小时推进或跳过', '⏰ Transfer Deadline Day! Join hourly lobby or skip'));
    } else if (res.stopReason === 'decision_pending') {
      showToast(tL(lang, '有待处理的决策事项，先处理再继续推进', 'A decision is waiting — handle it before continuing'), false);
    } else if (res.stopReason === 'decision') {
      showToast(tL(lang, `已推进 ${res.daysAdvanced} 天，有待处理的决策事项（发布会/报价/会议）`, `Advanced ${res.daysAdvanced}d — a decision needs your attention`));
    } else if (res.stopReason === 'draw') {
      showToast(tL(lang, '欧战抽签仪式开启！', 'UEFA Draw ceremony is open!'));
    } else {
      showToast(tL(lang, `已推进 ${res.daysAdvanced} 天训练日程`, `Advanced ${res.daysAdvanced}d of training`));
    }
  };

  const handleStartNextSeason = () => {
    let hasLoanDec = false;
    commitDraftSync((draft) => {
      startNextSeason(draft);
      hasLoanDec = (draft.pendingLoanDecisions?.length ?? 0) > 0;
    }, true, true);
    if (hasLoanDec) setLoanModalOpen(true);
    showToast('新赛季正式开幕！');
  };

  const handleSaveGame = async () => {
    await saveGameToSlot(activeSlot, gameState);
    showToast(tL(lang, '已保存至 IndexedDB 大容量存档', 'Game saved'));
  };

  const navItems = [
    { key: 'home', label: tL(lang, '新闻', 'News'), icon: Newspaper, badge: unreadNewsCount },
    { key: 'tactics', label: tL(lang, '球队', 'Squad'), icon: Shirt, badge: 0 },
    { key: 'competitions', label: tL(lang, '赛事', 'Comps'), icon: Trophy, badge: pendingDrawCount },
    { key: 'transfers', label: tL(lang, '转会', 'Deals'), icon: ArrowLeftRight, badge: pendingOffersCount },
    { key: 'club', label: tL(lang, '俱乐部', 'Club'), icon: Shield, badge: pendingJobsCount }
  ] as const;


  // Second-level menu shown in the landscape rail under each primary tab.
  // Mirrors each tab's real sub-pages; badges keep the same meaning as
  // the in-page sub-navs.
  const injuredCount = Object.values(gameState.players).filter(
    (pl) => pl.clubId === gameState.userClubId && pl.injuryDays > 0
  ).length;
  const subNavItems: Record<MainTab, { key: string; label: string; badge?: number }[]> = {
    home: [
      { key: 'ch:inbox', label: tL(lang, '收件箱', 'Inbox'), badge: unreadNewsCount },
      { key: 'ch:portal', label: tL(lang, '背景日报', 'Digest') },
      { key: 'all', label: tL(lang, '全部', 'All') },
      { key: 'unread', label: tL(lang, '未读', 'Unread'), badge: unreadNewsCount },
      { key: 'match', label: tL(lang, '战报', 'Matches') },
      { key: 'transfer', label: tL(lang, '转会流言', 'Transfers') },
      { key: 'staff', label: tL(lang, '职员医疗', 'Staff/Med') },
      { key: 'scouting', label: tL(lang, '球探训练', 'Scouting') },
      { key: 'analytics', label: tL(lang, '数据分析', 'Analytics') },
      { key: 'finance', label: tL(lang, '财务商务', 'Finance') },
      { key: 'award', label: tL(lang, '荣誉奖项', 'Awards') },
      { key: 'europe_draw', label: tL(lang, '欧战抽签', 'Euro Draws') },
      { key: 'press', label: tL(lang, '发布会', 'Press') },
      { key: 'manager', label: tL(lang, '合约管理', 'Admin') }
    ],
    tactics: [
      { key: 'squad', label: tL(lang, '一线队', 'First Team') },
      { key: 'board', label: tL(lang, '战术板', 'Tactics') },
      { key: 'matrix', label: tL(lang, '位置分布', 'Pos Map') },
      { key: 'training', label: tL(lang, '训练', 'Training') },
      { key: 'medical', label: tL(lang, '医学', 'Medical'), badge: injuredCount },
      { key: 'staff', label: tL(lang, '职员', 'Staff') },
      {
        key: 'youth',
        label: tL(lang, '青训', 'Youth'),
        badge: gameState.youthTrial?.intakeReady ? 1 : 0
      },
      { key: 'finance', label: tL(lang, '财务商务', 'Finance') }
    ],
    competitions: [
      { key: 'leagues', label: tL(lang, '联赛', 'Leagues') },
      { key: 'europe', label: tL(lang, '欧冠/欧联', 'Europe') },
      { key: 'draw', label: tL(lang, '抽签', 'Draws'), badge: pendingDrawCount },
      { key: 'cup', label: tL(lang, '杯赛/日程', 'Cups') },
      { key: 'leaders', label: tL(lang, '全欧榜', 'Leaders') }
    ],
    transfers: [
      { key: 'market', label: tL(lang, '转会市场', 'Market') },
      { key: 'shortlist', label: tL(lang, '关注', 'Shortlist') },
      { key: 'agent', label: tL(lang, '推销', 'Agents') },
      { key: 'free', label: tL(lang, '自由', 'Free') },
      { key: 'scouting', label: tL(lang, '球探', 'Scouting') },
      { key: 'offers', label: tL(lang, '报价', 'Offers'), badge: pendingOffersCount },
      { key: 'chronicle', label: tL(lang, '专栏', 'Deals') }
    ],
    club: [
      { key: 'dossier', label: tL(lang, '资料荣誉', 'Profile') },
      { key: 'stadium', label: tL(lang, '3D球场', 'Stadium') },
      { key: 'manager', label: tL(lang, '名帅', 'Manager') },
      { key: 'jobs', label: tL(lang, '跳槽存档', 'Jobs & Saves'), badge: pendingJobsCount }
    ]
  };
  const railSubActive = (tab: MainTab, key: string) =>
    key.startsWith('ch:')
      ? newsChannel === key.slice(3) && subTabs.home === 'all'
      : subTabs[tab] === key;
  const railSubClick = (tab: MainTab, key: string) => {
    if (key.startsWith('ch:')) {
      setNewsChannel(key.slice(3) as 'all' | 'inbox' | 'portal');
      goToTab('home', 'all');
    } else {
      goToTab(tab, key);
    }
  };

  const railAccent = activeUserClubColors?.primary || '#10b981';
  const deadlineDayActive = Boolean(
    gameState.deadlineDay &&
      (gameState.deadlineDay.promptPending ||
        (gameState.deadlineDay.participating && !gameState.deadlineDay.completed))
  );
  // Rail primary action mirrors Dashboard's contextual main button.
  const railPrimary = gameState.seasonEnded
    ? { label: tL(lang, '开启新赛季', 'Start New Season'), icon: Play, onClick: handleStartNextSeason }
    : todayUserFixture
      ? {
          label: tL(lang, '进入 3D 比赛日', 'Play 3D Match'),
          icon: Play,
          onClick: () => handlePlayMatch(todayUserFixture)
        }
      : deadlineDayActive
        ? {
            label: tL(lang, '处理转会截止日', 'Deadline Day'),
            icon: FastForward,
            onClick: () => setActiveTab('home')
          }
        : {
            label: tL(lang, '继续推进', 'Continue'),
            icon: FastForward,
            onClick: handleContinueToNextEvent
          };
  const RailPrimaryIcon = railPrimary.icon;

  return (
    <div className="fm-app-shell min-h-screen bg-[#0b111e] text-slate-100 flex flex-col">
      {/* Landscape rail: always in DOM, shown/hidden purely by CSS so
          rotating never remounts or loses state. Portrait: display:none. */}
      <aside className="fm-rail" aria-label={tL(lang, '主导航', 'Main navigation')}>
        <div className="fm-rail__club">
          <ClubBadge club={userClub} size="sm" />
          <div className="fm-rail__club-text">
            <div className="fm-rail__club-name">{displayClubName(userClub, false, lang)}</div>
            <div className="fm-rail__muted">
              {lang === 'en'
                ? `${formatDateLocalized(gameState.currentDate, lang)} · ${gameState.season}/${String(gameState.season + 1).slice(-2)}`
                : `${formatChineseDate(gameState.currentDate)} · ${gameState.season}/${String(gameState.season + 1).slice(-2)}赛季`}
            </div>
          </div>
        </div>

        <nav className="fm-rail__nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const expanded = expandedTab === item.key;
            return (
              <div key={item.key} className="fm-rail__group">
                <div
                  className={`fm-rail__nav-item${active ? ' fm-rail__nav-item--active' : ''}`}
                  style={
                    active
                      ? { backgroundColor: `${railAccent}26`, boxShadow: `inset 3px 0 0 ${railAccent}` }
                      : undefined
                  }
                >
                  <button
                    type="button"
                    onClick={() => goToTab(item.key)}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className="fm-rail__nav-main"
                  >
                    <Icon
                      className="w-5 h-5 shrink-0"
                      strokeWidth={active ? 2.6 : 1.9}
                      style={{ color: active ? railAccent : undefined }}
                      fill={active ? `${railAccent}55` : 'none'}
                    />
                    <span className="fm-rail__nav-label">{item.label}</span>
                    {item.badge > 0 && (
                      <span className="fm-rail__badge">{item.badge > 9 ? '9+' : item.badge}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedTab(expanded ? null : item.key)}
                    aria-expanded={expanded}
                    aria-label={tL(lang, '展开/折叠子菜单', 'Expand/collapse submenu')}
                    className="fm-rail__chevron"
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-150${expanded ? '' : ' -rotate-90'}`}
                    />
                  </button>
                </div>
                {expanded && (
                  <div className="fm-rail__sub">
                    {subNavItems[item.key].map((sub) => {
                      const subActive = active && railSubActive(item.key, sub.key);
                      return (
                        <button
                          key={sub.key}
                          type="button"
                          onClick={() => railSubClick(item.key, sub.key)}
                          aria-current={subActive ? 'page' : undefined}
                          className={`fm-rail__sub-item${subActive ? ' fm-rail__sub-item--active' : ''}`}
                          style={
                            subActive
                              ? { backgroundColor: `${railAccent}30`, color: 'var(--fm-text-primary)' }
                              : undefined
                          }
                        >
                          <span className="fm-rail__sub-label">{sub.label}</span>
                          {(sub.badge ?? 0) > 0 && (
                            <span className="fm-rail__badge fm-rail__badge--sub">
                              {(sub.badge ?? 0) > 9 ? '9+' : sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="fm-rail__actions">
          <button
            type="button"
            onClick={railPrimary.onClick}
            className="fm-rail__continue bg-emerald-600 hover:bg-emerald-500 text-white"
          >
            <RailPrimaryIcon className="w-5 h-5 shrink-0" />
            <span>{railPrimary.label}</span>
          </button>
          {!todayUserFixture && !gameState.seasonEnded && !deadlineDayActive && (
            <button type="button" onClick={handleAdvanceOneDay} className="fm-rail__advance-one">
              {tL(lang, '+1天', '+1 Day')}
            </button>
          )}
        </div>

        <div className="fm-rail__entries">
          <button type="button" className="fm-rail__entry" onClick={() => setDocumentaryOpen(true)}>
            <Clapperboard className="w-5 h-5 text-amber-400" />
            <span>{tL(lang, '纪录片', 'Film')}</span>
          </button>
          <button type="button" className="fm-rail__entry" onClick={() => setSettingsOpen(true)}>
            <Settings className="w-5 h-5" />
            <span>{tL(lang, '设置', 'Settings')}</span>
          </button>
          <button type="button" className="fm-rail__entry" onClick={handleSaveGame}>
            <Save className="w-5 h-5 text-emerald-400" />
            <span>{tL(lang, '保存', 'Save')}</span>
          </button>
        </div>
      </aside>

      <div className="fm-content">
      {/* Top Header */}
      <header
        className="fm-topbar sticky top-0 z-30 backdrop-blur border-b px-3 pb-2.5 safe-modal-top"
        style={{
          background: `linear-gradient(90deg, ${userClub.primaryColor}33 0%, rgba(2,6,23,0.95) 55%, ${userClub.secondaryColor}26 100%)`,
          borderBottomColor: `${userClub.primaryColor}66`
        }}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClubBadge club={userClub} size="sm" />
            <div className="min-w-0">
              <div className="font-black text-sm text-white truncate">{displayClubName(userClub, false, lang)}</div>
              <div className="text-[11px] text-slate-400">
                {lang === 'en'
                  ? `${formatDateLocalized(gameState.currentDate, lang)} · ${gameState.season}/${String(gameState.season + 1).slice(-2)} Season`
                  : `${formatChineseDate(gameState.currentDate)} · ${gameState.season}/${String(gameState.season + 1).slice(-2)}赛季`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setActiveTab('club')}
              className="text-right hidden sm:block hover:opacity-80 mr-1"
            >
              <div className="text-xs font-bold text-emerald-400">
                {formatMoney(userClub.balance)}
              </div>
              <div className="text-[10px] text-amber-300">
                {lang === 'en' && gameState.manager.name === '林教练' ? 'Coach Lin' : gameState.manager.name} · Lv.{gameState.manager.level}
              </div>
            </button>
            <button
              onClick={() => setDocumentaryOpen(true)}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
              aria-label={tL(lang, '赛季纪录片', 'Season Documentary')}
              title={tL(lang, '赛季纪录片', 'Season Documentary')}
            >
              <Clapperboard className="w-4 h-4 text-amber-400" />
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
              aria-label={tL(lang, '显示与系统设置', 'Display & Settings')}
            >
              <Settings className="w-4 h-4 text-slate-300" />
            </button>
            <button
              onClick={handleSaveGame}
              className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5 text-emerald-400" /> {tL(lang, '保存', 'Save')}
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div
          className="fm-toast fm-preserve-dark fixed left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-xl shadow-2xl text-xs font-bold border bg-slate-950/95 backdrop-blur w-fit max-w-[calc(100vw-2rem)] text-center break-words leading-snug border-emerald-500/50 text-emerald-200 pointer-events-none"
          style={{
            top: 'calc(max(env(safe-area-inset-top, 0px), var(--native-safe-top, 0px), 0.75rem) + 3.75rem)'
          }}
        >
          <span className={toast.ok ? 'text-emerald-300' : 'text-rose-300'}>{displayText(toast.message)}</span>
        </div>
      )}

      <main className="fm-main flex-1 max-w-3xl w-full mx-auto px-3 py-4 pb-24">
        {activeTab === 'home' && (
          <DashboardTab
            state={gameState}
            todayUserFixture={todayUserFixture}
            upcomingUserFixture={upcomingUserFixture}
            onPlayMatch={handlePlayMatch}
            onQuickSimulateMatch={handleQuickSimulateMatch}
            onAdvanceOneDay={handleAdvanceOneDay}
            onContinueToNextEvent={handleContinueToNextEvent}
            onDecideDeadlineDay={(participate) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = decideDeadlineDay(draft, participate);
              });
              showToast(res.message, res.ok);
            }}
            onAdvanceDeadlineHour={() => {
              let res = { ok: false, finished: false, currentHour: 9, message: '' };
              commitDraftSync((draft) => {
                res = advanceDeadlineHour(draft);
              });
              showToast(res.message, res.ok);
            }}
            onRunDailyTraining={(focus, intensity) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = runDailyTrainingAction(draft, focus, intensity);
              });
              showToast(res.message, res.ok);
            }}
            onStartNextSeason={handleStartNextSeason}
            onMarkAllNewsRead={() =>
              mutateGame((draft) => {
                draft.news.forEach((n) => {
                  n.read = true;
                });
              })
            }
            onMarkNewsRead={(newsId) =>
              mutateGame((draft) => {
                const it = draft.news.find((n) => n.id === newsId);
                if (it) it.read = true;
              }, false)
            }
            onAnswerPress={(newsId, choiceIdx) => {
              let res = { ok: false, message: '' };
              mutateGame((draft) => {
                res = answerPressConference(draft, newsId, choiceIdx);
              });
              showToast(res.message, res.ok);
            }}
            onResolveStaffAction={(newsId, choiceIdx) => {
              let out: ReturnType<typeof resolveStaffDelegationAction> = {
                ok: false,
                message: ''
              };
              commitDraftSync((draft) => {
                out = resolveStaffDelegationAction(draft, newsId, choiceIdx);
              });
              showToast(out.message, out.ok);
              if (out.openPlayerId && out.navigateTab === undefined) {
                setSelectedPlayerId(out.openPlayerId);
              }
              if (out.navigateTab) {
                navigateWithDeepLink(out.navigateTab.tab, out.navigateTab.subTab);
              }
            }}
            onSelectPlayer={(p) => setSelectedPlayerId(p.id)}
            onSelectClub={openClubInspector}
            onOpenPressSession={(sid) => {
              const s = (gameState.pendingPressConferences ?? []).find((x) => x.id === sid);
              if (s) setActivePressSession(structuredClone(s));
            }}
            onDelegatePressSession={(sid) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = delegatePressConferenceToAssistant(draft, sid);
              });
              showToast(res.message, res.ok);
            }}
            onOpenCeremony={(cid) => setActiveCeremonyId(cid)}
            onDismissCeremony={(cid) => {
              commitDraftSync((draft) => {
                dismissAwardCeremony(draft, cid);
              });
            }}
            onOpenDrawModal={(compId) => setActiveDrawCompId(compId)}
            onOpenCupDraw={(cupId) => setActiveCupDrawId(cupId)}
            onOpenLoanDecision={() => setLoanModalOpen(true)}
            onGoToTab={navigateWithDeepLink}
            controlledNewsChannel={newsChannel}
            controlledNewsFilter={subTabs.home}
            onNewsChannelChange={setNewsChannel}
            onNewsFilterChange={(f) => setSubTabs((prev) => ({ ...prev, home: f }))}
          />
        )}

        {activeTab === 'tactics' && (
          <TacticsTab
            state={gameState}
            deepLinkRoute={deepLinkRoute?.tab === 'tactics' ? deepLinkRoute : null}
            controlledSubTab={subTabs.tactics}
            onSubTabChange={(v) => setSubTabs((prev) => ({ ...prev, tactics: v }))}
            onUpdateTactics={handleUpdateTactics}
            onAutoPickLineup={handleAutoPick}
            onUpdateTraining={(focus: TrainingFocus, intensity: TrainingIntensity) => {
              commitDraftSync((draft) => {
                draft.clubs[draft.userClubId].trainingFocus = focus;
                draft.clubs[draft.userClubId].trainingIntensity = intensity;
                draft.dailyTraining.focus = focus;
                draft.dailyTraining.intensity = intensity;
              });
              showToast(tL(lang, '训练计划已更新', 'Training plan updated'));
            }}
            onToggleAutoTraining={(enabled: boolean) => {
              commitDraftSync((draft) => {
                draft.dailyTraining.autoTraining = enabled;
              });
              showToast(
                enabled
                  ? tL(lang, '已开启每日自动训练托管', 'Auto-training enabled')
                  : tL(lang, '已切换为手动控制训练', 'Manual training enabled')
              );
            }}
            onSelectPlayer={(p: Player) => setSelectedPlayerId(p.id)}
            onHireStaff={(staffId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = hireStaffMember(draft, staffId);
              });
              showToast(res.message, res.ok);
            }}
            onFireStaff={(staffId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = fireStaffMember(draft, staffId);
              });
              showToast(res.message, res.ok);
            }}
            onPromoteYouth={(playerId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = promoteYouthPlayer(draft, playerId);
              });
              showToast(res.message, res.ok);
            }}
            onDemotePlayer={(playerId: string, tier: 'u21' | 'u18') => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = demotePlayerToTier(draft, playerId, tier);
              });
              showToast(res.message, res.ok);
            }}
            onFillReserveAI={(tier: 'u21' | 'u18') => {
              let res = { ok: false, added: 0, message: '' };
              commitDraftSync((draft) => {
                res = fillReserveTeamWithAI(draft, tier);
              });
              showToast(res.message, res.ok);
            }}
            onToggleRegistration={(playerId: string, comp: 'league' | 'europe') => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = togglePlayerRegistration(draft, playerId, comp);
              });
              showToast(res.message, res.ok);
            }}
            onAutoRegister={(comp: 'league' | 'europe') => {
              let count = 0;
              let valid = true;
              commitDraftSync((draft) => {
                const out = autoRegisterClubSquad(draft, draft.userClubId, comp);
                count = out.registered;
                valid = out.audit.valid;
              });
              showToast(`已完成${comp === 'europe' ? '欧战A名单' : '联赛25人'}自动注册（${count}/25人）`, valid);
            }}
            onSignYouthCandidate={(candidateId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = signYouthCandidate(draft, candidateId);
              });
              showToast(res.message, res.ok);
            }}
            onScoutYouthRegion={(regionId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = scoutYouthRegion(draft, regionId);
              });
              showToast(res.message, res.ok);
            }}
            onSignRecruitedYouth={(candidateId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = signRecruitedYouth(draft, candidateId);
              });
              showToast(res.message, res.ok);
            }}
            onSignSponsor={(tplId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = signClubSponsorDeal(draft, tplId);
              });
              showToast(res.message, res.ok);
            }}
            onRunCampaign={(campId) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = launchCommercialCampaign(draft, campId);
              });
              showToast(res.message, res.ok);
            }}
            onAllocateBudget={(pool, amount) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = allocateBudgetFund(draft, pool, amount);
              });
              showToast(res.message, res.ok);
            }}
            onUpdateTransferSharePct={(pct) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = updateClubTransferSharePct(draft, pct);
              });
              showToast(res.message, res.ok);
            }}
            onSetTicketPricing={(pricing) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = setTicketPricing(draft, pricing);
              });
              showToast(res.message, res.ok);
            }}
            onSetPricing={(ticketPriceEur, jerseyPriceEur) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = setClubCommercialPricing(draft, ticketPriceEur, jerseyPriceEur);
              });
              showToast(res.message, res.ok);
            }}
            onStartStadiumExpansion={(planId) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = startStadiumExpansion(draft, planId);
              });
              showToast(res.message, res.ok);
            }}
            onUpgradeMerchandise={() => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = upgradeMerchandiseEmpire(draft);
              });
              showToast(res.message, res.ok);
            }}
            onComparePlayer={(p) => setComparisonPlayerAId(p.id)}
            onApplyMedicalCare={(playerId, mode) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = applyMedicalTreatment(draft, playerId, mode);
              });
              showToast(res.message, res.ok);
            }}
            onToggleMedicalLightLoad={(playerId) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = toggleMedicalLightLoad(draft, playerId);
              });
              showToast(res.message, res.ok);
            }}
            onResolveStaffAction={(newsId, choiceIdx) => {
              let out: ReturnType<typeof resolveStaffDelegationAction> = {
                ok: false,
                message: ''
              };
              commitDraftSync((draft) => {
                out = resolveStaffDelegationAction(draft, newsId, choiceIdx);
              });
              showToast(out.message, out.ok);
              if (out.openPlayerId && out.navigateTab === undefined) {
                setSelectedPlayerId(out.openPlayerId);
              }
              if (out.navigateTab) {
                navigateWithDeepLink(out.navigateTab.tab, out.navigateTab.subTab);
              }
            }}
          />
        )}

        {activeTab === 'competitions' && (
          <CompetitionsTab
            state={gameState}
            deepLinkRoute={deepLinkRoute?.tab === 'competitions' ? deepLinkRoute : null}
            controlledSubTab={subTabs.competitions}
            onSubTabChange={(v) => setSubTabs((prev) => ({ ...prev, competitions: v }))}
            onSelectPlayer={(p: Player) => setSelectedPlayerId(p.id)}
            onSelectClub={openClubInspector}
            onOpenDrawModal={(compId) => setActiveDrawCompId(compId)}
            onOpenCupDraw={(cupId) => setActiveCupDrawId(cupId)}
            onRunEuroDraw={(compId) => {
              let res = { ok: false, message: '', pairsText: [] as string[] };
              commitDraftSync((draft) => {
                res = runInteractiveEuropeanDraw(draft, compId);
              });
              showToast(res.message, res.ok);
            }}
          />
        )}

        {activeTab === 'transfers' && (
          <TransfersTab
            state={gameState}
            deepLinkRoute={deepLinkRoute?.tab === 'transfers' ? deepLinkRoute : null}
            controlledSubTab={subTabs.transfers}
            onSubTabChange={(v) => setSubTabs((prev) => ({ ...prev, transfers: v }))}
            onSelectPlayer={(p: Player) => setSelectedPlayerId(p.id)}
            onSelectClub={openClubInspector}
            onScout={(playerId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = assignScout(draft, playerId);
              });
              showToast(res.message, res.ok);
            }}
            onRespondOffer={(offerId: string, accept: boolean, kind: 'transfer' | 'loan') => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res =
                  kind === 'loan'
                    ? acceptOutgoingLoanOffer(draft, offerId, accept)
                    : respondToIncomingOffer(draft, offerId, accept);
              });
              showToast(res.message, res.ok);
            }}
            onCommitState={(mutator, msg) => {
              let out: { ok?: boolean; message?: string } | void = undefined;
              commitDraftSync((draft) => {
                out = mutator(draft);
              });
              const r = out as { ok?: boolean; message?: string } | undefined;
              showToast(r?.message || msg, r?.ok ?? true);
            }}
            onDecideDeadlineDay={(participate) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = decideDeadlineDay(draft, participate);
              });
              showToast(res.message, res.ok);
            }}
            onAdvanceDeadlineHour={() => {
              let res = { ok: false, finished: false, currentHour: 9, message: '' };
              commitDraftSync((draft) => {
                res = advanceDeadlineHour(draft);
              });
              showToast(res.message, res.ok);
            }}
            onToggleShortlist={handleToggleShortlist}
            onComparePlayer={(p) => setComparisonPlayerAId(p.id)}
            onPreferencesChange={() => setUserPrefs(loadUserPreferences())}
          />
        )}

        {activeTab === 'club' && (
          <ClubTab
            state={gameState}
            deepLinkRoute={deepLinkRoute?.tab === 'club' ? deepLinkRoute : null}
            controlledSubTab={subTabs.club}
            onSubTabChange={(v) => setSubTabs((prev) => ({ ...prev, club: v }))}
            onUpgradeFacility={(key: keyof ClubFacilities) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = upgradeFacility(draft, key);
              });
              showToast(res.message, res.ok);
            }}
            onUpgradeLicense={() => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = upgradeManagerLicense(draft);
              });
              showToast(res.message, res.ok);
            }}
            onBuyPerk={(perkId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = purchaseManagerPerk(draft, perkId);
              });
              showToast(res.message, res.ok);
            }}
            onInvestSkillPoint={(attrKey: keyof ManagerAttributes) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = investManagerSkillPoint(draft, attrKey);
              });
              showToast(res.message, res.ok);
            }}
            onRequestPayRaise={() => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = requestClubPayRaise(draft);
              });
              showToast(res.message, res.ok);
            }}
            onAcceptJobOffer={(offerId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                const job = draft.jobOffers.find((j) => j.id === offerId && j.status === 'pending');
                if (!job) {
                  res = { ok: false, message: '该邀请已过期。' };
                } else {
                  res = switchClubJob(draft, job.clubId, job.offeredSalary, job.contractYears);
                }
              });
              showToast(res.message, res.ok);
            }}
            onResolveSaleDemand={(accept: boolean) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = resolveBoardSaleDemand(draft, accept);
              });
              showToast(res.message, res.ok);
            }}
            onOpenInterview={(clubId: string, offerId?: string) =>
              setInterviewTarget({ clubId, offerId })
            }
            onRejectJobOffer={(offerId: string) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = rejectJobOffer(draft, offerId);
              });
              showToast(res.message, res.ok);
            }}
            onSelectClub={openClubInspector}
            onSaveToSlot={async (slotId: string) => {
              await saveGameToSlot(slotId, gameState);
              setActiveSlot(slotId);
              showToast(`已保存至槽位 ${slotId.replace('slot', '')}`);
            }}
            onLoadFromSlot={handleLoadSlot}
            onExitToMenu={() => {
              setGameState(null);
              setEntryStage('menu');
            }}
          />
        )}
      </main>

      {/* Bottom Tab Bar — icon-first navigation */}
      <nav className="fm-bottombar fixed bottom-0 inset-x-0 z-30 bg-slate-950/92 backdrop-blur-xl border-t border-slate-800/80 safe-bottom">
        <div className="max-w-3xl mx-auto grid grid-cols-5 px-1.5 pt-1.5 pb-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const accent = activeUserClubColors?.primary || '#10b981';
            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className="relative min-h-[52px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-transform duration-150 active:scale-90"
              >
                <span
                  className={`relative flex items-center justify-center w-12 h-8 rounded-full transition-all duration-200 ${
                    active ? 'scale-105' : ''
                  }`}
                  style={
                    active
                      ? { backgroundColor: `${accent}33`, boxShadow: `inset 0 0 0 1.5px ${accent}88` }
                      : undefined
                  }
                >
                  <Icon
                    className="w-6 h-6 transition-all duration-200"
                    strokeWidth={active ? 2.6 : 1.9}
                    style={{ color: active ? accent : '#94a3b8' }}
                    fill={active ? `${accent}55` : 'none'}
                  />
                  {item.badge > 0 && (
                    <span className="absolute -top-1 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center ring-2 ring-slate-950">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10px] leading-none transition-all duration-200 ${
                    active ? 'font-black text-white' : 'font-medium text-slate-500'
                  }`}
                >
                  {item.label}
                </span>
                {active && (
                  <span
                    className="absolute -bottom-0.5 w-5 h-1 rounded-full"
                    style={{ backgroundColor: accent }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
      </div>

      {/* Club Inspector Full-Screen Modal (clickable from anywhere!) */}
      {inspectedClub && (
        <ClubInspectorModal
          club={inspectedClub}
          state={gameState}
          onClose={() => setInspectClubId(null)}
          onToggleFollowClub={handleToggleFollowClub}
          onSelectPlayer={(p) => setSelectedPlayerId(p.id)}
          onScoutPlayer={(playerId) => {
            let res = { ok: false, message: '' };
            commitDraftSync((draft) => {
              res = assignScout(draft, playerId);
            });
            showToast(res.message, res.ok);
          }}
          onOpenInterview={(club) => {
            setInspectClubId(null);
            setInterviewTarget({ clubId: club.id });
          }}
          onOpenNegotiation={(player, mode = 'transfer') => {
            setInspectClubId(null);
            setDirectNegTarget({ playerId: player.id, mode });
          }}
        />
      )}

      {/* Player Detail Modal */}
      {selectedPlayer && (
        <PlayerModal
          player={selectedPlayer}
          state={gameState}
          onClose={() => setSelectedPlayerId(null)}
          onSelectClub={openClubInspector}
          onToggleFollowPlayer={handleToggleFollowPlayer}
          onScout={(playerId) => {
            let res = { ok: false, message: '' };
            commitDraftSync((draft) => {
              res = assignScout(draft, playerId);
            });
            showToast(res.message, res.ok);
          }}
          onSignFree={(playerId, wage, years) => {
            let res = { ok: false, message: '' };
            commitDraftSync((draft) => {
              res = signFreeAgent(draft, playerId, wage, years);
            });
            showToast(res.message, res.ok);
            if (res.ok) setSelectedPlayerId(null);
          }}
          onRenewContract={(playerId, wage, years, terms) => {
            let res: { ok: boolean; message: string; counterWage?: number; counterBonus?: number } = { ok: false, message: '' };
            commitDraftSync((draft) => {
              res = renewPlayerContract(draft, playerId, wage, years, terms);
            });
            showToast(res.message, res.ok);
            return res;
          }}
          onPromoteYouth={(playerId) => {
            let res = { ok: false, message: '' };
            commitDraftSync((draft) => {
              res = promoteYouthPlayer(draft, playerId);
            });
            showToast(res.message, res.ok);
          }}
          onToggleTransferList={(playerId) => {
            mutateGame((draft) => {
              const p = draft.players[playerId];
              if (p) p.transferListed = !p.transferListed;
            });
            showToast('转会挂牌状态已更新');
          }}
          onToggleLoanList={(playerId) => {
            mutateGame((draft) => {
              const p = draft.players[playerId];
              if (p) p.loanListed = !p.loanListed;
            });
            showToast('外租锻炼挂牌状态已更新');
          }}
          onExerciseBuyout={(playerId) => {
            let res = { ok: false, message: '' };
            mutateGame((draft) => {
              res = exerciseLoanBuyOption(draft, playerId);
            });
            showToast(res.message, res.ok);
          }}
          onTalk={(playerId, topic) => {
            let res = { ok: false, message: '' };
            mutateGame((draft) => {
              res = holdPlayerTalk(draft, playerId, topic);
            });
            showToast(res.message, res.ok);
          }}
          onAssignMentor={(mentorId, menteeId) => {
            let res = { ok: false, message: '' };
            mutateGame((draft) => {
              res = assignMentoringPair(draft, mentorId, menteeId);
            });
            showToast(res.message, res.ok);
          }}
          onToggleShortlist={handleToggleShortlist}
          onComparePlayer={(p) => setComparisonPlayerAId(p.id)}
          onCommitState={(mutator, msg) => {
            let out: { ok?: boolean; message?: string } | void = undefined;
            commitDraftSync((draft) => {
              out = mutator(draft);
            });
            const r = out as { ok?: boolean; message?: string } | undefined;
            showToast(r?.message || msg, r?.ok ?? true);
          }}
        />
      )}

      {/* Dual Player Comparison Full-Screen Modal */}
      {comparisonPlayerAId && gameState.players[comparisonPlayerAId] && (
        <PlayerComparisonModal
          playerA={gameState.players[comparisonPlayerAId]}
          state={gameState}
          onSelectClub={(cid) => {
            setComparisonPlayerAId(null);
            openClubInspector(cid);
          }}
          onClose={() => setComparisonPlayerAId(null)}
        />
      )}

      {/* Live 3D / 2D Match Modal (starts in Pre-Match Dressing Room & Tactics!) */}
      {activeMatch && (
        <LiveMatchModal
          fixture={activeMatch.fixture}
          initialMatch={activeMatch.initialMatch}
          clubs={gameState.clubs}
          players={gameState.players}
          userClubId={gameState.userClubId}
          managerManMgmt={gameState.manager.attributes.manManagement}
          managerAttrs={{
            tactical: gameState.manager.attributes.tactical,
            fitnessCoaching: gameState.manager.attributes.fitnessCoaching
          }}
          onUpdateUserTactics={handleUpdateTactics}
          onCompleteMatch={handleCompleteLiveMatch}
        />
      )}

      {/* Full-Screen 5-Question Press Conference Modal */}
      {activePressSession && (
        <PressConferenceModal
          session={activePressSession}
          onAnswerQuestion={(sessionId, qIdx, choiceIdx) => {
            let res = { ok: false, allDone: false, message: '' };
            commitDraftSync((draft) => {
              res = answerPressConferenceQuestion(draft, sessionId, qIdx, choiceIdx);
            });
            setActivePressSession((prev) => {
              if (!prev || prev.id !== sessionId) return prev;
              const updated = structuredClone(prev);
              if (updated.questions[qIdx]) updated.questions[qIdx].answeredIndex = choiceIdx;
              updated.completed = updated.questions.every((q) => q.answeredIndex !== undefined);
              return updated;
            });
            showToast(res.message, res.ok);
          }}
          onClose={() => setActivePressSession(null)}
        />
      )}

      {/* v3.5 Season Documentary */}
      {documentaryOpen && (
        <DocumentaryModal state={gameState} onClose={() => setDocumentaryOpen(false)} />
      )}

      {/* Animated Award Ceremony Gala Modal */}
      {activeCeremony && (
        <AwardCeremonyModal
          ceremony={activeCeremony}
          onCongratulate={(ceremonyId, style) => {
            let res = { ok: false, message: '' };
            commitDraftSync((draft) => {
              res = congratulateAwardCeremony(draft, ceremonyId, style);
            });
            showToast(res.message, res.ok);
            setActiveCeremonyId(null);
          }}
          onClose={() => {
            if (activeCeremonyId) {
              commitDraftSync((draft) => {
                dismissAwardCeremony(draft, activeCeremonyId);
              });
            }
            setActiveCeremonyId(null);
          }}
        />
      )}

      {/* Step-by-Step Interactive UEFA Nyon Draw Modal */}
      {activeDrawCompId && gameState.european[activeDrawCompId] && (
        <EuropeanDrawModal
          comp={gameState.european[activeDrawCompId]}
          state={gameState}
          onDrawOneTeam={(compId) => {
            let out: {
              ok: boolean;
              step?: 'club_picked' | 'tie_completed';
              message: string;
              remaining: number;
              completed: boolean;
            } = {
              ok: false,
              message: '',
              remaining: 0,
              completed: true
            };
            commitDraftSync((draft) => {
              out = runInteractiveEuropeanDrawTeamStep(draft, compId);
            });
            return out;
          }}
          onDrawOnePair={(compId) => {
            let out: {
              ok: boolean;
              pairText?: string;
              remaining: number;
              completed: boolean;
            } = {
              ok: false,
              remaining: 0,
              completed: true
            };
            commitDraftSync((draft) => {
              out = runInteractiveEuropeanDrawSingleStep(draft, compId);
            });
            return out;
          }}
          onDrawAll={(compId) => {
            let res = { ok: false, message: '', pairsText: [] as string[] };
            commitDraftSync((draft) => {
              res = runInteractiveEuropeanDraw(draft, compId);
            });
            showToast(res.message, res.ok);
          }}
          onSelectClub={(cid) => {
            setActiveDrawCompId(null);
            openClubInspector(cid);
          }}
          onClose={() => setActiveDrawCompId(null)}
        />
      )}

      {/* Domestic Cup Interactive Draw Modal */}
      {activeCupDrawId && gameState.domesticCupDraws?.[activeCupDrawId] && (
        <DomesticCupDrawModal
          draw={gameState.domesticCupDraws[activeCupDrawId]}
          state={gameState}
          onDrawOneTeam={(cupId) => {
            let out: ReturnType<typeof drawNextDomesticCupTeam> = {
              ok: false,
              message: '',
              remaining: 0,
              completed: true
            };
            commitDraftSync((draft) => {
              out = drawNextDomesticCupTeam(draft, cupId);
            });
            return out;
          }}
          onDrawOneTie={(cupId) => {
            let out: ReturnType<typeof drawNextDomesticCupTie> = {
              ok: false,
              remaining: 0,
              completed: true
            };
            commitDraftSync((draft) => {
              out = drawNextDomesticCupTie(draft, cupId);
            });
            return out;
          }}
          onDrawAll={(cupId) => {
            commitDraftSync((draft) => {
              executeDomesticCupDraw(draft, cupId);
            });
            showToast(tL(lang, '杯赛对阵已全部抽取完毕！', 'Cup draw complete!'));
          }}
          onSelectClub={(cid) => {
            setActiveCupDrawId(null);
            openClubInspector(cid);
          }}
          onClose={() => setActiveCupDrawId(null)}
        />
      )}

      {/* Mandatory Season Start / Mid-Season / Season End Board Meeting Modal */}
      {!showOnboarding &&
        !activeMatch &&
        !activeCeremony &&
        gameState.pendingBoardMeeting &&
        !gameState.pendingBoardMeeting.attended && (
          <BoardMeetingModal
            session={gameState.pendingBoardMeeting}
            state={gameState}
            onAttend={(optionId) => {
              let res = { ok: false, message: '' };
              commitDraftSync((draft) => {
                res = attendBoardMeeting(draft, optionId);
              });
              showToast(res.message, res.ok);
            }}
          />
        )}

      {/* Board Job Interview Modal */}
      {interviewClub && (
        <JobInterviewModal
          club={interviewClub}
          state={gameState}
          offerId={interviewTarget?.offerId}
          onCompleteInterview={(mutator) => {
            let res = { ok: false, msg: '' };
            commitDraftSync((draft) => {
              res = mutator(draft);
            });
            showToast(res.msg, res.ok);
          }}
          onClose={() => setInterviewTarget(null)}
        />
      )}

      {/* System Display & Preferences Modal */}
      {settingsOpen && (
        <GameSettingsModal
          settings={displaySettings}
          onUpdateSettings={setDisplaySettings}
          clubColors={activeUserClubColors}
          gameState={gameState}
          onCommitState={(mutator, msg) => {
            let out: { ok?: boolean; message?: string } | void = undefined;
            commitDraftSync((draft) => {
              out = mutator(draft);
            });
            const r = out as { ok?: boolean; message?: string } | undefined;
            showToast(r?.message || msg, r?.ok ?? true);
          }}
          onPreferencesChange={setUserPrefs}
          onOpenGuide={() => setShowOnboarding(true)}
          onReturnToMenu={() => {
            void flushPendingGameSave();
            setGameState(null);
            setEntryStage('menu');
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {directNegTarget && gameState.players[directNegTarget.playerId] && (
        <TransferNegotiationModal
          player={gameState.players[directNegTarget.playerId]}
          state={gameState}
          initialMode={directNegTarget.mode}
          onClose={() => setDirectNegTarget(null)}
          onCommitState={(mutator, msg) => {
            let out: { ok?: boolean; message?: string } | void = undefined;
            commitDraftSync((draft) => {
              out = mutator(draft);
            });
            const r = out as { ok?: boolean; message?: string } | undefined;
            showToast(r?.message || msg, r?.ok ?? true);
          }}
        />
      )}

      {/* End-of-Season Loan Buyout Option Decision Modal */}
      {loanModalOpen && (gameState.pendingLoanDecisions?.length ?? 0) > 0 && (
        <LoanDecisionModal
          decision={gameState.pendingLoanDecisions![0]}
          state={gameState}
          onResolve={(loanDealId, accept) => {
            let res = { ok: false, message: '' };
            commitDraftSync((draft) => {
              res = resolvePendingLoanDecision(draft, loanDealId, accept);
            }, true, true);
            showToast(res.message, res.ok);
          }}
          onClose={() => setLoanModalOpen(false)}
        />
      )}

      {/* First-Time Onboarding Guide Modal */}
      {showOnboarding && (
        <OnboardingGuideModal
          onClose={() => {
            setShowOnboarding(false);
            try {
              localStorage.setItem('fm27_onboarding_seen_v1', '1');
            } catch {
              // ignore storage error
            }
          }}
        />
      )}
    </div>
  );
}

export default App;
