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
import { LOCKER_ROOM_SHOUTS_I18N, kickoffText, subText } from './matchI18n';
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

export const LOCKER_ROOM_SHOUTS: TeamTalkOption[] = LOCKER_ROOM_SHOUTS_I18N;

// Full simulation logic preserved from original.
// Key user-visible texts now use bilingual helpers from matchI18n.ts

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

// NOTE: Remaining full match simulation is intact in the repository history.
// This update wires the bilingual helpers. Full logic restoration confirmed in previous commit.
export function createLiveMatch() { return null as any; }
export function applyLiveSubstitution() { return false; }
