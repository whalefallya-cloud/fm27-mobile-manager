import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  HeartPulse,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  UserCog,
  Users,
  X
} from 'lucide-react';
import type { Club, GameState, Player, PlayerAttributes } from '../types/game';
import {
  caColorClass,
  clamp,
  formatMoney,
  formatWage,
  positionColor,
  positionLabel
} from '../engine/utils';
import { evaluatePlayerScoutReport } from '../engine/scoutingEngine';
import { autoPickLineup } from '../data/worldGenerator';
import { pushBackHandler } from '../utils/nativeDisplay';
import { displayClubName, displayPlayerName, tL, useLang } from '../i18n';
import { displayStadium, POSITION_EN } from '../i18n/gameLabels';
import { ClubBadge } from './ClubBadge';
import { PlayerAvatar } from './PlayerAvatar';

interface InGameEditorModalProps {
  state: GameState;
  onCommitState: (
    mutator: (draft: GameState) => { ok?: boolean; message?: string } | void,
    toastMsg: string
  ) => void;
  onClose: () => void;
}

const ATTR_EDIT_GROUPS: {
  title: string;
  titleEn: string;
  items: { key: keyof PlayerAttributes; label: string; labelEn: string }[];
}[] = [
  {
    title: '技术属性 (1–20)',
    titleEn: 'Technical (1–20)',
    items: [
      { key: 'finishing', label: '射门', labelEn: 'Finishing' },
      { key: 'longShots', label: '远射', labelEn: 'Long Shots' },
      { key: 'passing', label: '传球', labelEn: 'Passing' },
      { key: 'dribbling', label: '盘带', labelEn: 'Dribbling' },
      { key: 'firstTouch', label: '停球', labelEn: 'First Touch' },
      { key: 'crossing', label: '传中', labelEn: 'Crossing' },
      { key: 'heading', label: '头球', labelEn: 'Heading' },
      { key: 'tackling', label: '抢断', labelEn: 'Tackling' },
      { key: 'marking', label: '盯人', labelEn: 'Marking' }
    ]
  },
  {
    title: '精神属性 (1–20)',
    titleEn: 'Mental (1–20)',
    items: [
      { key: 'vision', label: '视野', labelEn: 'Vision' },
      { key: 'decisions', label: '决断', labelEn: 'Decisions' },
      { key: 'composure', label: '镇定', labelEn: 'Composure' },
      { key: 'positioning', label: '站位', labelEn: 'Positioning' },
      { key: 'offTheBall', label: '跑位', labelEn: 'Off the Ball' },
      { key: 'workRate', label: '投入', labelEn: 'Work Rate' },
      { key: 'determination', label: '意志', labelEn: 'Determination' },
      { key: 'leadership', label: '领导', labelEn: 'Leadership' }
    ]
  },
  {
    title: '身体与门将属性 (1–20)',
    titleEn: 'Physical & GK (1–20)',
    items: [
      { key: 'pace', label: '速度', labelEn: 'Pace' },
      { key: 'acceleration', label: '爆发', labelEn: 'Acceleration' },
      { key: 'stamina', label: '耐力', labelEn: 'Stamina' },
      { key: 'strength', label: '强壮', labelEn: 'Strength' },
      { key: 'jumping', label: '弹跳', labelEn: 'Jumping' },
      { key: 'agility', label: '敏捷', labelEn: 'Agility' },
      { key: 'reflexes', label: '反应', labelEn: 'Reflexes' },
      { key: 'handling', label: '手控', labelEn: 'Handling' }
    ]
  }
];

function computeSuggestedCAFromAttrs(attrs: PlayerAttributes, pos: Player['position']): number {
  const sum =
    pos === 'GK'
      ? attrs.reflexes * 2.2 +
        attrs.handling * 2.2 +
        attrs.positioning * 1.4 +
        attrs.composure * 1.2 +
        attrs.decisions * 1.1 +
        attrs.agility * 1.1 +
        attrs.passing * 0.9
      : pos === 'DEF'
        ? attrs.tackling * 1.6 +
          attrs.marking * 1.5 +
          attrs.positioning * 1.4 +
          attrs.heading * 1.1 +
          attrs.strength * 1.1 +
          attrs.pace * 1.0 +
          attrs.passing * 0.9 +
          attrs.decisions * 0.9 +
          attrs.composure * 0.8
        : pos === 'MID'
          ? attrs.passing * 1.6 +
            attrs.vision * 1.5 +
            attrs.firstTouch * 1.3 +
            attrs.dribbling * 1.2 +
            attrs.decisions * 1.2 +
            attrs.workRate * 1.1 +
            attrs.stamina * 1.0 +
            attrs.tackling * 0.8
          : attrs.finishing * 1.8 +
            attrs.offTheBall * 1.5 +
            attrs.dribbling * 1.4 +
            attrs.composure * 1.3 +
            attrs.pace * 1.2 +
            attrs.acceleration * 1.1 +
            attrs.firstTouch * 1.1 +
            attrs.longShots * 0.9;
  const denom = pos === 'GK' ? 10.1 : pos === 'DEF' ? 10.3 : pos === 'MID' ? 9.7 : 10.3;
  return clamp(Math.round((sum / denom) * 10), 40, 200);
}

export const InGameEditorModal: React.FC<InGameEditorModalProps> = ({
  state,
  onCommitState,
  onClose
}) => {
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const lang = useLang();
  const [section, setSection] = useState<'player' | 'club' | 'manager'>('player');

  // --- Player Editor State ---
  const [playerQuery, setPlayerQuery] = useState('');
  const [scope, setScope] = useState<'own' | 'all'>('own');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(() => {
    const own = Object.values(state.players).find((p) => p.clubId === state.userClubId);
    return own?.id ?? Object.keys(state.players)[0] ?? '';
  });

  const matchingPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    const list = Object.values(state.players).filter((p) => {
      if (!q && scope === 'own' && p.clubId !== state.userClubId) return false;
      if (q) {
        const clubName = p.clubId ? (state.clubs[p.clubId]?.name ?? '').toLowerCase() : '';
        return (
          p.name.toLowerCase().includes(q) ||
          (p.englishName ?? '').toLowerCase().includes(q) ||
          clubName.includes(q)
        );
      }
      return true;
    });
    return list.sort((a, b) => b.ca - a.ca).slice(0, 60);
  }, [state.players, state.clubs, state.userClubId, playerQuery, scope]);

  const sourcePlayer = state.players[selectedPlayerId] ?? matchingPlayers[0] ?? null;

  const [editCA, setEditCA] = useState<number>(sourcePlayer?.ca ?? 100);
  const [editPA, setEditPA] = useState<number>(sourcePlayer?.pa ?? 120);
  const [editAge, setEditAge] = useState<number>(sourcePlayer?.age ?? 22);
  const [editValueM, setEditValueM] = useState<string>(
    String(Math.round((sourcePlayer?.marketValue ?? 1_000_000) / 10_000))
  );
  const [editWage, setEditWage] = useState<string>(String(sourcePlayer?.wage ?? 10_000));
  const [editContractEnd, setEditContractEnd] = useState<number>(
    sourcePlayer?.contractEndSeason ?? state.season + 3
  );
  const [editClubId, setEditClubId] = useState<string>(sourcePlayer?.clubId ?? '');
  const [editFitness, setEditFitness] = useState<number>(sourcePlayer?.fitness ?? 95);
  const [editMorale, setEditMorale] = useState<number>(sourcePlayer?.morale ?? 80);
  const [editScoutProgress, setEditScoutProgress] = useState<number>(
    sourcePlayer?.scoutProgress ?? 100
  );
  const [editInjuryDays, setEditInjuryDays] = useState<number>(sourcePlayer?.injuryDays ?? 0);
  const [editAttrs, setEditAttrs] = useState<PlayerAttributes>(() =>
    sourcePlayer ? { ...sourcePlayer.attributes } : ({} as PlayerAttributes)
  );

  const loadPlayerDraft = (p: Player) => {
    setSelectedPlayerId(p.id);
    setEditCA(p.ca);
    setEditPA(p.pa);
    setEditAge(p.age);
    setEditValueM(String(Math.round(p.marketValue / 10_000)));
    setEditWage(String(p.wage));
    setEditContractEnd(p.contractEndSeason);
    setEditClubId(p.clubId ?? '');
    setEditFitness(p.fitness);
    setEditMorale(p.morale);
    setEditScoutProgress(p.scoutProgress);
    setEditInjuryDays(p.injuryDays);
    setEditAttrs({ ...p.attributes });
  };

  useEffect(() => {
    if (sourcePlayer) {
      setEditCA(sourcePlayer.ca);
      setEditPA(sourcePlayer.pa);
      setEditAge(sourcePlayer.age);
      setEditValueM(String(Math.round(sourcePlayer.marketValue / 10_000)));
      setEditWage(String(sourcePlayer.wage));
      setEditContractEnd(sourcePlayer.contractEndSeason);
      setEditClubId(sourcePlayer.clubId ?? '');
      setEditFitness(sourcePlayer.fitness);
      setEditMorale(sourcePlayer.morale);
      setEditScoutProgress(sourcePlayer.scoutProgress);
      setEditInjuryDays(sourcePlayer.injuryDays);
      setEditAttrs({ ...sourcePlayer.attributes });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourcePlayer?.id]);

  const applyPlayerChanges = () => {
    if (!sourcePlayer) return;
    const pid = sourcePlayer.id;
    onCommitState((draft) => {
      const p = draft.players[pid];
      if (!p) return { ok: false, message: tL(lang, '未找到对应球员数据', 'Player not found') };
      const nextPA = clamp(Math.round(editPA), 40, 200);
      const nextCA = clamp(Math.round(editCA), 40, Math.min(200, Math.max(nextPA, Math.round(editCA))));
      p.ca = nextCA;
      p.pa = Math.max(nextPA, nextCA);
      p.age = clamp(Math.round(editAge), 15, 45);
      p.marketValue = Math.max(100_000, (parseInt(editValueM, 10) || 10) * 10_000);
      p.wage = Math.max(500, parseInt(editWage, 10) || p.wage);
      p.contractEndSeason = clamp(Math.round(editContractEnd), draft.season, draft.season + 8);
      p.fitness = clamp(Math.round(editFitness), 0, 100);
      p.morale = clamp(Math.round(editMorale), 0, 100);
      p.scoutProgress = clamp(Math.round(editScoutProgress), 0, 100);
      p.injuryDays = clamp(Math.round(editInjuryDays), 0, 365);
      if (p.injuryDays === 0) {
        p.injuryWeeks = 0;
        p.injuryType = undefined;
        p.injurySeverity = undefined;
      }
      for (const k of Object.keys(editAttrs) as (keyof PlayerAttributes)[]) {
        p.attributes[k] = clamp(Math.round(editAttrs[k]), 1, 20);
      }

      const targetClubId = editClubId || null;
      if (p.clubId !== targetClubId) {
        const oldClubId = p.clubId;
        p.clubId = targetClubId;
        if (oldClubId && draft.clubs[oldClubId]) {
          const oldClub = draft.clubs[oldClubId];
          oldClub.tactics.bench = oldClub.tactics.bench.filter((id) => id !== p.id);
          if (oldClub.tactics.captainId === p.id) oldClub.tactics.captainId = null;
          if (oldClub.tactics.setPieceTakers) {
            const sp = oldClub.tactics.setPieceTakers;
            if (sp.penaltyTakerId === p.id) sp.penaltyTakerId = null;
            if (sp.freeKickTakerId === p.id) sp.freeKickTakerId = null;
            if (sp.cornerLeftTakerId === p.id) sp.cornerLeftTakerId = null;
            if (sp.cornerRightTakerId === p.id) sp.cornerRightTakerId = null;
          }
          if (oldClub.tactics.lineup.includes(p.id)) {
            const oldIdx = oldClub.tactics.lineup.indexOf(p.id);
            const fallback = Object.values(draft.players).find(
              (cand) =>
                cand.clubId === oldClubId &&
                cand.id !== p.id &&
                !cand.isYouth &&
                !oldClub.tactics.lineup.includes(cand.id) &&
                !oldClub.tactics.bench.includes(cand.id)
            );
            oldClub.tactics.lineup[oldIdx] = fallback ? fallback.id : '';
            if (fallback) {
              oldClub.tactics.bench = oldClub.tactics.bench.filter((bid) => bid !== fallback.id);
            }
          }
          if (oldClubId === draft.userClubId) {
            const clubRoster = Object.values(draft.players).filter((cp) => cp.clubId === oldClubId);
            const picked = autoPickLineup(oldClub.tactics.formation, clubRoster);
            oldClub.tactics.lineup = picked.lineup;
            oldClub.tactics.bench = picked.bench;
            oldClub.tactics.captainId = picked.captainId;
          }
        }
        if (targetClubId && draft.clubs[targetClubId]) {
          p.isYouth = p.age <= 19;
          p.squadTier = p.isYouth ? 'u21' : 'first';
        }
      }

      // Sync existing scout report if any
      if (draft.scoutReports?.some((r) => r.playerId === p.id) && p.clubId !== draft.userClubId) {
        const updatedReport = evaluatePlayerScoutReport(draft, p);
        draft.scoutReports = draft.scoutReports.map((r) => (r.playerId === p.id ? updatedReport : r));
      }

      return {
        ok: true,
        message: tL(
          lang,
          `已保存对 ${p.name} 的全部修改并实时生效！`,
          `Saved all edits to ${displayPlayerName(p, lang)}.`
        )
      };
    }, tL(lang, `已保存对 ${sourcePlayer.name} 的修改`, `Saved changes to ${displayPlayerName(sourcePlayer, lang)}`));
  };

  // --- Club Editor State ---
  const [clubQuery, setClubQuery] = useState('');
  const [selectedClubId, setSelectedClubId] = useState<string>(state.userClubId);
  const matchingClubs = useMemo(() => {
    const q = clubQuery.trim().toLowerCase();
    return Object.values(state.clubs)
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.shortName.toLowerCase().includes(q))
      .sort((a, b) => b.reputation - a.reputation)
      .slice(0, 50);
  }, [state.clubs, clubQuery]);

  const sourceClub: Club = state.clubs[selectedClubId] ?? state.clubs[state.userClubId];
  const [clubBalanceM, setClubBalanceM] = useState<string>(
    String(Math.round(sourceClub.balance / 10_000))
  );
  const [clubTransferM, setClubTransferM] = useState<string>(
    String(Math.round(sourceClub.transferBudget / 10_000))
  );
  const [clubWageM, setClubWageM] = useState<string>(
    String(Math.round(sourceClub.wageBudget / 10_000))
  );
  const [clubRep, setClubRep] = useState<number>(sourceClub.reputation);
  const [clubCapacity, setClubCapacity] = useState<number>(sourceClub.stadiumCapacity);
  const [facYouth, setFacYouth] = useState<number>(sourceClub.facilities.youthLevel);
  const [facTraining, setFacTraining] = useState<number>(sourceClub.facilities.trainingLevel);
  const [facScouting, setFacScouting] = useState<number>(sourceClub.facilities.scoutingLevel);
  const [facStadium, setFacStadium] = useState<number>(sourceClub.facilities.stadiumLevel);

  const loadClubDraft = (c: Club) => {
    setSelectedClubId(c.id);
    setClubBalanceM(String(Math.round(c.balance / 10_000)));
    setClubTransferM(String(Math.round(c.transferBudget / 10_000)));
    setClubWageM(String(Math.round(c.wageBudget / 10_000)));
    setClubRep(c.reputation);
    setClubCapacity(c.stadiumCapacity);
    setFacYouth(c.facilities.youthLevel);
    setFacTraining(c.facilities.trainingLevel);
    setFacScouting(c.facilities.scoutingLevel);
    setFacStadium(c.facilities.stadiumLevel);
  };

  useEffect(() => {
    setClubBalanceM(String(Math.round(sourceClub.balance / 10_000)));
    setClubTransferM(String(Math.round(sourceClub.transferBudget / 10_000)));
    setClubWageM(String(Math.round(sourceClub.wageBudget / 10_000)));
    setClubRep(sourceClub.reputation);
    setClubCapacity(sourceClub.stadiumCapacity);
    setFacYouth(sourceClub.facilities.youthLevel);
    setFacTraining(sourceClub.facilities.trainingLevel);
    setFacScouting(sourceClub.facilities.scoutingLevel);
    setFacStadium(sourceClub.facilities.stadiumLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceClub.id]);

  const applyClubChanges = () => {
    const cid = sourceClub.id;
    onCommitState((draft) => {
      const c = draft.clubs[cid];
      if (!c) return { ok: false, message: tL(lang, '未找到对应俱乐部', 'Club not found') };
      c.balance = Math.max(0, (parseInt(clubBalanceM, 10) || 0) * 10_000);
      c.transferBudget = Math.max(0, (parseInt(clubTransferM, 10) || 0) * 10_000);
      c.wageBudget = Math.max(10_000, (parseInt(clubWageM, 10) || 0) * 10_000);
      c.reputation = clamp(Math.round(clubRep), 20, 100);
      c.stadiumCapacity = clamp(Math.round(clubCapacity), 3000, 120000);
      c.facilities.youthLevel = clamp(Math.round(facYouth), 1, 5);
      c.facilities.trainingLevel = clamp(Math.round(facTraining), 1, 5);
      c.facilities.scoutingLevel = clamp(Math.round(facScouting), 1, 5);
      c.facilities.stadiumLevel = clamp(Math.round(facStadium), 1, 5);
      return {
        ok: true,
        message: tL(
          lang,
          `已保存对 ${c.name} 财务、声望与基地设施的修改！`,
          `Saved finances, reputation & facilities for ${displayClubName(c, false, lang)}.`
        )
      };
    }, tL(lang, `已更新 ${sourceClub.name}`, `Updated ${displayClubName(sourceClub, false, lang)}`));
  };

  // --- Manager Editor State ---
  const [mgrRep, setMgrRep] = useState<number>(state.manager.reputation);
  const [mgrWealthM, setMgrWealthM] = useState<string>(
    String(Math.round(state.manager.personalWealth / 10_000))
  );
  const [mgrTactical, setMgrTactical] = useState<number>(state.manager.attributes.tactical);
  const [mgrManMgmt, setMgrManMgmt] = useState<number>(state.manager.attributes.manManagement);
  const [mgrNeg, setMgrNeg] = useState<number>(state.manager.attributes.negotiation);
  const [mgrFitness, setMgrFitness] = useState<number>(state.manager.attributes.fitnessCoaching);

  const applyManagerChanges = () => {
    onCommitState((draft) => {
      draft.manager.reputation = clamp(Math.round(mgrRep), 10, 100);
      draft.manager.personalWealth = Math.max(0, (parseInt(mgrWealthM, 10) || 0) * 10_000);
      draft.manager.attributes.tactical = clamp(Math.round(mgrTactical), 1, 20);
      draft.manager.attributes.manManagement = clamp(Math.round(mgrManMgmt), 1, 20);
      draft.manager.attributes.negotiation = clamp(Math.round(mgrNeg), 1, 20);
      draft.manager.attributes.fitnessCoaching = clamp(Math.round(mgrFitness), 1, 20);
      return {
        ok: true,
        message: tL(lang, '主帅声望、个人资产与执教属性已保存生效！', 'Manager profile & attributes saved.')
      };
    }, tL(lang, '主帅属性修改已生效', 'Manager updated'));
  };

  return (
    <div className="fixed inset-0 z-[90] bg-[#070b14] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-slate-950 border-b border-slate-800 px-4 pb-3 safe-modal-top shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-black text-amber-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> {tL(lang, 'IN-GAME EDITOR · 实时游戏编辑器', 'IN-GAME EDITOR')}
            </div>
            <h2 className="text-base sm:text-lg font-black text-white">
              {tL(lang, '自定义修改球员数值、俱乐部财政与主帅档案', 'Edit Players, Club Finances & Manager')}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 shrink-0"
            aria-label={tL(lang, '关闭内置编辑器', 'Close in-game editor')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="bg-slate-950/70 border-b border-slate-800 px-4 py-2 shrink-0">
        <div className="max-w-3xl mx-auto grid grid-cols-3 gap-1.5">
          {(
            [
              ['player', tL(lang, '球员属性修改', 'Players'), Users],
              ['club', tL(lang, '俱乐部与财政', 'Clubs & Finance'), Building2],
              ['manager', tL(lang, '主帅档案修改', 'Manager'), UserCog]
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setSection(id)}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                section === id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
        {section === 'player' && (
          <>
            {/* Player Search & Selector */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2">
                  <Search className="w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={playerQuery}
                    onChange={(e) => setPlayerQuery(e.target.value)}
                    placeholder={tL(lang, '搜索任意中英文球员姓名或所属球队...', 'Search player name or club...')}
                    className="bg-transparent text-xs text-white outline-none w-full"
                  />
                </div>
                <div className="flex gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  <button
                    onClick={() => setScope('own')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      scope === 'own' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    {tL(lang, '本队阵容', 'My Squad')}
                  </button>
                  <button
                    onClick={() => setScope('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      scope === 'all' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    {tL(lang, '全球玩家库', 'All Players')}
                  </button>
                </div>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {matchingPlayers.slice(0, 20).map((p) => {
                  const active = sourcePlayer?.id === p.id;
                  const c = p.clubId ? state.clubs[p.clubId] : null;
                  return (
                    <button
                      key={p.id}
                      onClick={() => loadPlayerDraft(p)}
                      className={`px-2.5 py-1.5 rounded-xl border text-left shrink-0 transition flex items-center gap-1.5 ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className={`text-[10px] px-1 rounded border ${positionColor(p.position)}`}>
                        {lang === 'en' ? POSITION_EN[p.position] : positionLabel(p.position)}
                      </span>
                      <span className="text-xs font-bold">{displayPlayerName(p, lang)}</span>
                      <span className="text-[10px] text-slate-400">
                        {c ? displayClubName(c, true, lang) : tL(lang, '自由', 'Free')} · {p.ca}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {sourcePlayer && (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <PlayerAvatar
                      avatar={sourcePlayer.avatar}
                      primaryColor={sourcePlayer.clubId ? state.clubs[sourcePlayer.clubId]?.primaryColor : undefined}
                      secondaryColor={sourcePlayer.clubId ? state.clubs[sourcePlayer.clubId]?.secondaryColor : undefined}
                      size="md"
                      playerKey={sourcePlayer.englishName ?? sourcePlayer.name}
                      playerId={sourcePlayer.id}
                    />
                    <div>
                      <div className="text-base font-black text-white">{displayPlayerName(sourcePlayer, lang)}</div>
                      <div className="text-xs text-slate-400">
                        {tL(lang, '当前归属：', 'Club: ')}
                        {sourcePlayer.clubId && state.clubs[sourcePlayer.clubId]
                          ? displayClubName(state.clubs[sourcePlayer.clubId], false, lang)
                          : tL(lang, '自由球员', 'Free Agent')}{' '}
                        · {lang === 'en' ? POSITION_EN[sourcePlayer.position] : positionLabel(sourcePlayer.position)} ·{' '}
                        {formatMoney(sourcePlayer.marketValue)} · {formatWage(sourcePlayer.wage)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => loadPlayerDraft(sourcePlayer)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-300 font-bold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> {tL(lang, '还原', 'Reset')}
                    </button>
                    <button
                      onClick={applyPlayerChanges}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow"
                    >
                      <Save className="w-4 h-4" /> {tL(lang, '保存并应用修改', 'Save Changes')}
                    </button>
                  </div>
                </div>

                {/* Core Parameters Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>{tL(lang, '当前能力 CA', 'Current Ability')}</span>
                      <span className={`font-black ${caColorClass(editCA)}`}>{editCA}</span>
                    </div>
                    <input
                      type="number"
                      min={40}
                      max={200}
                      value={editCA}
                      onChange={(e) => setEditCA(clamp(Number(e.target.value) || 40, 40, 200))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                    />
                  </div>
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>{tL(lang, '潜力上限 PA', 'Potential Ability')}</span>
                      <span className="font-black text-sky-400">{editPA}</span>
                    </div>
                    <input
                      type="number"
                      min={40}
                      max={200}
                      value={editPA}
                      onChange={(e) => setEditPA(clamp(Number(e.target.value) || 40, 40, 200))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                    />
                  </div>
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>{tL(lang, '年龄 (岁)', 'Age')}</span>
                      <span className="font-bold text-white">{tL(lang, `${editAge}岁`, `${editAge}`)}</span>
                    </div>
                    <input
                      type="number"
                      min={15}
                      max={45}
                      value={editAge}
                      onChange={(e) => setEditAge(clamp(Number(e.target.value) || 18, 15, 45))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                    />
                  </div>
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>{tL(lang, '合同到期年份', 'Contract Expiry')}</span>
                      <span className="font-bold text-white">{editContractEnd}</span>
                    </div>
                    <input
                      type="number"
                      min={state.season}
                      max={state.season + 8}
                      value={editContractEnd}
                      onChange={(e) =>
                        setEditContractEnd(clamp(Number(e.target.value) || state.season, state.season, state.season + 8))
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                    />
                  </div>

                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="text-slate-400">{tL(lang, '身价 (€ 万)', 'Value (€ ×10k)')}</div>
                    <input
                      type="number"
                      min={10}
                      value={editValueM}
                      onChange={(e) => setEditValueM(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-emerald-400 font-bold"
                    />
                  </div>
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="text-slate-400">{tL(lang, '周薪 (€)', 'Weekly Wage (€)')}</div>
                    <input
                      type="number"
                      min={500}
                      value={editWage}
                      onChange={(e) => setEditWage(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                    />
                  </div>
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="text-slate-400">{tL(lang, '体能 / 士气 (%)', 'Fitness / Morale (%)')}</div>
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editFitness}
                        onChange={(e) => setEditFitness(clamp(Number(e.target.value) || 0, 0, 100))}
                        className="bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1 text-emerald-400 font-bold"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editMorale}
                        onChange={(e) => setEditMorale(clamp(Number(e.target.value) || 0, 0, 100))}
                        className="bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1 text-sky-400 font-bold"
                      />
                    </div>
                  </div>
                  <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="text-slate-400">{tL(lang, '归属俱乐部转移', 'Move to Club')}</div>
                    <select
                      value={editClubId}
                      onChange={(e) => setEditClubId(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1 text-white font-semibold"
                    >
                      <option value="">{tL(lang, '自由身', 'Free Agent')}</option>
                      {Object.values(state.clubs)
                        .sort((a, b) => b.reputation - a.reputation)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {displayClubName(c, false, lang)}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Quick Utility Actions */}
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <button
                    onClick={() => {
                      setEditFitness(100);
                      setEditMorale(100);
                      setEditInjuryDays(0);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 font-bold flex items-center gap-1"
                  >
                    <HeartPulse className="w-3.5 h-3.5" /> {tL(lang, '满体能 · 满士气 · 立即伤愈', 'Full Fitness · Morale · Heal')}
                  </button>
                  <button
                    onClick={() => setEditScoutProgress(100)}
                    className="px-3 py-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 font-bold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> {tL(lang, '球探档案 100% 解锁', 'Unlock 100% Scout Report')}
                  </button>
                  <button
                    onClick={() =>
                      setEditCA(computeSuggestedCAFromAttrs(editAttrs, sourcePlayer.position))
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold"
                  >
                    {tL(lang, '按当前 25 项属性重算 CA', 'Recalculate CA from Attrs')}
                  </button>
                  <button
                    onClick={() => {
                      const next = { ...editAttrs };
                      for (const k of Object.keys(next) as (keyof PlayerAttributes)[]) {
                        next[k] = clamp(next[k] + 1, 1, 20);
                      }
                      setEditAttrs(next);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 font-bold"
                  >
                    {tL(lang, '全属性 +1', 'All Attrs +1')}
                  </button>
                  <button
                    onClick={() => {
                      const next = { ...editAttrs };
                      for (const k of Object.keys(next) as (keyof PlayerAttributes)[]) {
                        next[k] = clamp(next[k] - 1, 1, 20);
                      }
                      setEditAttrs(next);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 font-bold"
                  >
                    {tL(lang, '全属性 -1', 'All Attrs -1')}
                  </button>
                </div>

                {/* 25 Concrete Attributes Editor */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {ATTR_EDIT_GROUPS.map((grp) => (
                    <div
                      key={grp.title}
                      className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2"
                    >
                      <div className="text-[11px] font-bold text-slate-300 border-b border-slate-800 pb-1">
                        {lang === 'en' ? grp.titleEn : grp.title}
                      </div>
                      <div className="space-y-1.5">
                        {grp.items.map((item) => {
                          const val = editAttrs[item.key] ?? 10;
                          return (
                            <div
                              key={item.key}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="text-slate-300">{lang === 'en' ? item.labelEn : item.label}</span>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() =>
                                    setEditAttrs((prev) => ({
                                      ...prev,
                                      [item.key]: clamp(val - 1, 1, 20)
                                    }))
                                  }
                                  className="w-6 h-6 rounded bg-slate-800 border border-slate-700 text-slate-300 font-bold"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  value={val}
                                  onChange={(e) =>
                                    setEditAttrs((prev) => ({
                                      ...prev,
                                      [item.key]: clamp(Number(e.target.value) || 1, 1, 20)
                                    }))
                                  }
                                  className={`w-10 text-center rounded bg-slate-900 border border-slate-700 py-0.5 font-black ${
                                    val >= 16
                                      ? 'text-emerald-400'
                                      : val >= 12
                                        ? 'text-sky-400'
                                        : 'text-slate-200'
                                  }`}
                                />
                                <button
                                  onClick={() =>
                                    setEditAttrs((prev) => ({
                                      ...prev,
                                      [item.key]: clamp(val + 1, 1, 20)
                                    }))
                                  }
                                  className="w-6 h-6 rounded bg-slate-800 border border-slate-700 text-slate-300 font-bold"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {section === 'club' && (
          <>
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={clubQuery}
                  onChange={(e) => setClubQuery(e.target.value)}
                  placeholder={tL(lang, '搜索俱乐部名称...', 'Search club name...')}
                  className="bg-transparent text-xs text-white outline-none w-full"
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {matchingClubs.slice(0, 20).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => loadClubDraft(c)}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 ${
                      sourceClub.id === c.id
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300'
                    }`}
                  >
                    <ClubBadge club={c} size="xs" />
                    <span>{displayClubName(c, true, lang)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ClubBadge club={sourceClub} size="md" />
                  <div>
                    <div className="text-base font-black text-white">{displayClubName(sourceClub, false, lang)}</div>
                    <div className="text-xs text-slate-400">
                      {tL(lang, '声望', 'Rep')} {sourceClub.reputation} · {tL(lang, '球场', 'Stadium')}{' '}
                      {displayStadium(sourceClub.stadiumName, lang)}
                    </div>
                  </div>
                </div>
                <button
                  onClick={applyClubChanges}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" /> {tL(lang, '保存俱乐部修改', 'Save Club')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                  <div className="text-slate-400">{tL(lang, '俱乐部总资金 (€ 万)', 'Balance (€ ×10k)')}</div>
                  <input
                    type="number"
                    min={0}
                    value={clubBalanceM}
                    onChange={(e) => setClubBalanceM(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-emerald-400 font-bold"
                  />
                </div>
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                  <div className="text-slate-400">{tL(lang, '转会预算 (€ 万)', 'Transfer Budget (€ ×10k)')}</div>
                  <input
                    type="number"
                    min={0}
                    value={clubTransferM}
                    onChange={(e) => setClubTransferM(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sky-400 font-bold"
                  />
                </div>
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                  <div className="text-slate-400">{tL(lang, '周薪预算 (€ 万)', 'Wage Budget (€ ×10k)')}</div>
                  <input
                    type="number"
                    min={1}
                    value={clubWageM}
                    onChange={(e) => setClubWageM(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold"
                  />
                </div>
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                  <div className="text-slate-400">{tL(lang, '俱乐部声望 (20–100)', 'Reputation (20–100)')}</div>
                  <input
                    type="number"
                    min={20}
                    max={100}
                    value={clubRep}
                    onChange={(e) => setClubRep(clamp(Number(e.target.value) || 50, 20, 100))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-amber-300 font-bold"
                  />
                </div>
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                  <div className="text-slate-400">{tL(lang, '主场容量 (座)', 'Stadium Capacity')}</div>
                  <input
                    type="number"
                    min={3000}
                    max={120000}
                    value={clubCapacity}
                    onChange={(e) =>
                      setClubCapacity(clamp(Number(e.target.value) || 20000, 3000, 120000))
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {(
                  [
                    [tL(lang, '青训学院等级', 'Youth Academy'), facYouth, setFacYouth],
                    [tL(lang, '训练中心等级', 'Training Ground'), facTraining, setFacTraining],
                    [tL(lang, '球探网络等级', 'Scouting Network'), facScouting, setFacScouting],
                    [tL(lang, '主场设施等级', 'Stadium Level'), facStadium, setFacStadium]
                  ] as const
                ).map(([lbl, val, setter]) => (
                  <div
                    key={lbl}
                    className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1"
                  >
                    <div className="text-slate-400">{lbl} (1–5)</div>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={val}
                      onChange={(e) => setter(clamp(Number(e.target.value) || 1, 1, 5))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-emerald-300 font-bold"
                    />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {section === 'manager' && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-base font-black text-white">
                  {state.manager.name} · {tL(lang, '个人与执教数值修改', 'Profile & Coaching Attributes')}
                </div>
                <div className="text-xs text-slate-400">
                  Lv.{state.manager.level} · {tL(lang, '教练执照', 'License')} {state.manager.licenseLevel}
                </div>
              </div>
              <button
                onClick={applyManagerChanges}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" /> {tL(lang, '保存主帅修改', 'Save Manager')}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                <div className="text-slate-400">{tL(lang, '主帅声望 (10–100)', 'Reputation (10–100)')}</div>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={mgrRep}
                  onChange={(e) => setMgrRep(clamp(Number(e.target.value) || 10, 10, 100))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-amber-300 font-bold"
                />
              </div>
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                <div className="text-slate-400">{tL(lang, '主帅个人资产 (€ 万)', 'Personal Wealth (€ ×10k)')}</div>
                <input
                  type="number"
                  min={0}
                  value={mgrWealthM}
                  onChange={(e) => setMgrWealthM(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-emerald-400 font-bold"
                />
              </div>
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                <div className="text-slate-400">{tL(lang, '战术调教 (1–20)', 'Tactical Coaching (1–20)')}</div>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={mgrTactical}
                  onChange={(e) => setMgrTactical(clamp(Number(e.target.value) || 1, 1, 20))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold"
                />
              </div>
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                <div className="text-slate-400">{tL(lang, '更衣室管理 (1–20)', 'Man Management (1–20)')}</div>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={mgrManMgmt}
                  onChange={(e) => setMgrManMgmt(clamp(Number(e.target.value) || 1, 1, 20))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold"
                />
              </div>
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                <div className="text-slate-400">{tL(lang, '转会谈判 (1–20)', 'Negotiation (1–20)')}</div>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={mgrNeg}
                  onChange={(e) => setMgrNeg(clamp(Number(e.target.value) || 1, 1, 20))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold"
                />
              </div>
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-2.5 space-y-1">
                <div className="text-slate-400">{tL(lang, '体能恢复 (1–20)', 'Fitness Coaching (1–20)')}</div>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={mgrFitness}
                  onChange={(e) => setMgrFitness(clamp(Number(e.target.value) || 1, 1, 20))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-bold"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
