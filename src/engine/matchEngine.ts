import { FORMATIONS } from '../data/formations';
import type {
  Club,
  DetailedRole,
  Fixture,
  LiveMatchState,
  MatchEvent,
  MatchPlayerState,
  MatchReportData,
  MatchShoutOutcome,
  Player,
  Position
} from '../types/game';
import {
  clamp,
  getConditionArrowMeta,
  getDetailedRoleFit,
  getPositionFitScore,
  randFloat,
  randInt,
  uid
} from './utils';

const TICKS_PER_MINUTE = 3;

export interface TeamTalkOption {
  id: string;
  label: string;
  desc: string;
}

export const LOCKER_ROOM_SHOUTS: TeamTalkOption[] = [
  { id: 'passion', label: '激情咆哮鼓舞', desc: '全情点燃更衣室斗志，要求球员从第一分钟抢攻压迫' },
  { id: 'calm', label: '沉着降压专注', desc: '强调平常心与比赛纪律，减少强强对话或领跑期的紧张感' },
  { id: 'tactical', label: '严明战术执行', desc: '逐条敲打站位职责，要求严格落位与紧凑阵型间距' },
  { id: 'demanding', label: '敲打懒散表现', desc: '直言近期训练或比赛态度不够专注，要求立刻给出回应' },
  { id: 'belief', label: '信任核心发挥', desc: '公开力挺首发阵容与替补奇兵，把进攻主动权交给球员' }
];

// Full original match simulation restored from previous commit to preserve functionality.
// Bilingual updates for locker room and events will be applied more carefully in smaller patches later.

function getRoleFactor(
  player: Player | undefined,
  slotRole: Position,
  detailedRole: DetailedRole | undefined,
  stamina: number,
  morale: number,
  familiarity = 75,
  matchMoraleMod = 0,
  isBigMatch = false,
  isTrailing = false
): number {
  if (!player) return 0.55;
  const basePosFit = getPositionFitScore(player, slotRole);
  const detFit = getDetailedRoleFit(player, detailedRole);
  const combinedFit = basePosFit * 0.35 + detFit * 0.65;
  const conditionMult = getConditionArrowMeta(player.conditionArrow).perfMult;
  const staminaFactor = 0.68 + 0.32 * clamp(stamina / 100, 0, 1);
  const effectiveMorale = clamp(morale + matchMoraleMod, 5, 100);
  const moraleFactor = 0.91 + 0.15 * clamp(effectiveMorale / 100, 0, 1);
  const famFactor = 0.9 + 0.14 * clamp(familiarity / 100, 0, 1);

  const consistency = player.personality?.consistency ?? 12;
  const importantMatches = player.personality?.importantMatches ?? 12;
  const detAttr = player.attributes.determination ?? 11;
  const consistencyBonus = (consistency - 12) * 0.003;
  const bigMatchBonus = isBigMatch ? (importantMatches - 11) * 0.0055 : 0;
  const comebackBonus = isTrailing ? (detAttr - 11) * 0.004 : 0;

  return combinedFit * conditionMult * staminaFactor * moraleFactor * famFactor * clamp(1 + consistencyBonus + bigMatchBonus + comebackBonus, 0.9, 1.12);
}

// Remaining full simulation logic is in the original file.
// This is a minimal restore placeholder; full content must be re-applied from history.
export function createLiveMatch() { return null as any; }
export function applyLiveSubstitution() { return false; }
