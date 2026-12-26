import { FORMATIONS } from '../data/formations';
import { displayClubName, displayPlayerName, getLanguage, t } from '../i18n';
import { displayStadium } from '../i18n/gameLabels';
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
  {
    id: 'passion',
    get label() {
      return t('激情咆哮鼓舞', 'Passionate Team Talk');
    },
    get desc() {
      return t('全情点燃更衣室斗志，要求球员从第一分钟抢攻压迫', 'Fire up the dressing room and demand relentless pressing from minute one.');
    }
  },
  {
    id: 'calm',
    get label() {
      return t('沉着降压专注', 'Calm & Focused');
    },
    get desc() {
      return t('强调平常心与比赛纪律，减少强强对话或领跑期的紧张感', 'Keep heads cool and emphasize discipline to ease nerves in big games.');
    }
  },
  {
    id: 'tactical',
    get label() {
      return t('严明战术执行', 'Strict Tactical Focus');
    },
    get desc() {
      return t('逐条敲打站位职责，要求严格落位与紧凑阵型间距', 'Reinforce positional duties, shape compactness, and defensive discipline.');
    }
  },
  {
    id: 'demanding',
    get label() {
      return t('敲打懒散表现', 'Demand More');
    },
    get desc() {
      return t('直言近期训练或比赛态度不够专注，要求立刻给出回应', 'Call out complacency and demand an immediate response on the pitch.');
    }
  },
  {
    id: 'belief',
    get label() {
      return t('信任核心发挥', 'Show Belief');
    },
    get desc() {
      return t('公开力挺首发阵容与替补奇兵，把进攻主动权交给球员', 'Back your starters and impact subs to go out and express themselves.');
    }
  }
];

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

function weightedPick<T>(items: T[], weightFn: (item: T) => number): T | undefined {
  if (items.length === 0) return undefined;
  const weights = items.map((item) => Math.max(0.05, weightFn(item)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function getAttr(player: Player | undefined, key: keyof Player['attributes'], fallback = 10): number {
  return player ? player.attributes[key] : fallback;
}

function getSlotCoord(club: Club, idx: number): { x: number; y: number; role: Position; detailedRole: DetailedRole } {
  const slots = FORMATIONS[club.tactics.formation];
  const slot = slots[idx] ?? slots[0];
  const custom = club.tactics.customPositions?.[idx];
  return {
    x: custom ? custom.x : slot.x,
    y: custom ? custom.y : slot.y,
    role: slot.role,
    detailedRole: slot.detailedRole
  };
}

function createMatchPlayers(
  club: Club,
  players: Record<string, Player>,
  isHome: boolean
): MatchPlayerState[] {
  const slots = FORMATIONS[club.tactics.formation];
  return slots.map((_, idx) => {
    const sc = getSlotCoord(club, idx);
    const pid = club.tactics.lineup[idx] ?? '';
    const p = players[pid];
    const baseX = isHome ? sc.x : 100 - sc.x;
    const baseY = isHome ? sc.y : 68 - sc.y;
    return {
      playerId: pid || `ghost_${club.id}_${idx}`,
      name: p?.name ?? t(`替补${idx + 1}`, `Sub ${idx + 1}`),
      number: p?.squadNumber ?? idx + 1,
      position: sc.role,
      detailedRole: sc.detailedRole,
      slotIndex: idx,
      isHome,
      x: clamp(baseX * 0.88 + (isHome ? 2 : 10), 4, 96),
      y: clamp(baseY, 5, 63),
      z: 0,
      targetX: baseX,
      targetY: baseY,
      stamina: p ? clamp(p.fitness, 55, 100) : 85,
      rating: 6.5,
      goals: 0,
      assists: 0,
      shots: 0,
      xg: 0,
      tacklesWon: 0,
      yellowCard: false,
      redCard: false,
      subbedOut: false
    };
  });
}

function rollMatchTone(homeClub: Club, awayClub: Club): NonNullable<LiveMatchState['matchTone']> {
  const r = Math.random();
  const underdogClubId =
    homeClub.reputation < awayClub.reputation - 6
      ? homeClub.id
      : awayClub.reputation < homeClub.reputation - 6
        ? awayClub.id
        : undefined;

  if (r < 0.38) {
    return {
      label: t('常规节奏对抗', 'Standard Tempo'),
      scoringMult: 1.0,
      gkFormHome: 1.0,
      gkFormAway: 1.0,
      underdogClubId
    };
  }
  if (r < 0.60) {
    return {
      label: t('中场绞杀·防守纪律拉满', 'Tight Midfield Battle'),
      scoringMult: 0.78,
      gkFormHome: 1.08,
      gkFormAway: 1.08,
      underdogClubId
    };
  }
  if (r < 0.76) {
    const hotHome = underdogClubId ? underdogClubId === homeClub.id : Math.random() < 0.5;
    return {
      label: hotHome
        ? t(`${homeClub.shortName}门将超神状态`, `${displayClubName(homeClub, true)} GK on Fire`)
        : t(`${awayClub.shortName}门将神勇护筐`, `${displayClubName(awayClub, true)} GK Inspired`),
      scoringMult: 0.86,
      gkFormHome: hotHome ? 1.28 : 1.0,
      gkFormAway: hotHome ? 1.0 : 1.28,
      underdogClubId
    };
  }
  if (r < 0.90) {
    return {
      label: t('雨战湿滑·拼抢激烈', 'Wet Pitch · Physical Contest'),
      scoringMult: 1.08,
      gkFormHome: 0.96,
      gkFormAway: 0.96,
      underdogClubId
    };
  }
  return {
    label: t('开放对攻大战', 'End-to-End Thriller'),
    scoringMult: 1.16,
    gkFormHome: 0.94,
    gkFormAway: 0.94,
    underdogClubId
  };
}

export function createLiveMatch(
  fixture: Fixture,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  startInPreMatch = false
): LiveMatchState {
  const homeClub = clubs[fixture.homeClubId];
  const awayClub = clubs[fixture.awayClubId];
  const homePlayers = createMatchPlayers(homeClub, players, true);
  const awayPlayers = createMatchPlayers(awayClub, players, false);

  const starterMid =
    homePlayers.find((p) => p.position === 'FWD') ?? homePlayers[9] ?? homePlayers[0];
  const matchTone = rollMatchTone(homeClub, awayClub);

  return {
    fixtureId: fixture.id,
    competitionName: fixture.competitionName,
    stadiumName: homeClub.stadiumName,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    minute: 0,
    tickInMinute: 0,
    phase: startInPreMatch ? 'pre_match' : 'first_half',
    homeScore: 0,
    awayScore: 0,
    homeXG: 0,
    awayXG: 0,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePossessionTicks: 1,
    awayPossessionTicks: 1,
    homeCorners: 0,
    awayCorners: 0,
    homeFouls: 0,
    awayFouls: 0,
    homeBigChances: 0,
    awayBigChances: 0,
    shotCooldownTicks: 4,
    matchTone,
    ballX: 50,
    ballY: 34,
    ballZ: 0,
    ballTargetX: 50,
    ballTargetY: 34,
    ballCarrierId: starterMid.playerId,
    possessionSide: 'home',
    homePlayers,
    awayPlayers,
    homeBenchIds: [...homeClub.tactics.bench],
    awayBenchIds: [...awayClub.tactics.bench],
    homeSubsUsed: 0,
    awaySubsUsed: 0,
    stoppageMinutes: {
      firstHalf: randInt(1, 3),
      secondHalf: randInt(2, 5)
    },
    momentum: 0,
    homeAerialWon: 0,
    awayAerialWon: 0,
    events: [
      {
        id: uid('evt'),
        minute: 0,
        type: 'kickoff',
        text: t(
          `在${homeClub.stadiumName}爆满球迷助威下，${homeClub.name} 迎战 ${awayClub.name}！今日比赛基调：${matchTone.label}。`,
          `Under a packed crowd at ${displayStadium(homeClub.stadiumName, getLanguage())}, ${displayClubName(homeClub, false)} take on ${displayClubName(awayClub, false)}! Match tone: ${matchTone.label}.`
        ),
        isHighlight: true
      }
    ]
  };
}

function addEvent(state: LiveMatchState, event: Omit<MatchEvent, 'id'>) {
  state.events.unshift({
    id: uid('evt'),
    ...event
  });
  if (state.events.length > 140) {
    state.events.length = 140;
  }
}

function updatePlayerTargets(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>
) {
  const updateTeam = (team: MatchPlayerState[], club: Club, isHome: boolean) => {
    const hasBall = (state.possessionSide === 'home') === isHome;
    const oppTeam = isHome ? state.awayPlayers : state.homePlayers;
    // Dynamic shape: stretch wider in possession, compact defensively to protect central lanes
    const baseWidthMult =
      club.tactics.width === 'narrow' ? 0.8 : club.tactics.width === 'wide' ? 1.22 : 1.0;
    const widthMult = baseWidthMult * (hasBall ? 1.1 : 0.84);
    const mentalityShift =
      club.tactics.mentality === 'defensive'
        ? -7
        : club.tactics.mentality === 'attacking'
          ? 7
          : club.tactics.mentality === 'gegenpress'
            ? 9
            : 0;
    const lineShift =
      club.tactics.defensiveLine === 'deep'
        ? -6
        : club.tactics.defensiveLine === 'high'
          ? 6
          : 0;
    const possessionShift = hasBall ? 10 : -8;
    const ballOffsetFromCenter = (state.ballX - 50) * 0.4;
    const ballYOffset = (state.ballY - 34) * (hasBall ? 0.24 : 0.38);
    const activeOpps = oppTeam.filter((o) => !o.redCard && !o.subbedOut);
    const carrier = hasBall
      ? team.find((m) => m.playerId === state.ballCarrierId && !m.redCard && !m.subbedOut)
      : undefined;

    // Identify 2 nearest outfield teammates for dynamic angled support triangles
    const supportIds = new Set<string>();
    if (hasBall && carrier) {
      team
        .filter((m) => !m.redCard && !m.subbedOut && m.position !== 'GK' && m.playerId !== carrier.playerId)
        .map((m) => ({ id: m.playerId, d: Math.hypot(m.x - carrier.x, m.y - carrier.y) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 2)
        .forEach((s) => supportIds.add(s.id));
    }

    for (const mp of team) {
      if (mp.redCard || mp.subbedOut) continue;
      const sc = getSlotCoord(club, mp.slotIndex);
      const baseX = isHome ? sc.x : 100 - sc.x;
      const rawBaseY = isHome ? sc.y : 68 - sc.y;
      const baseY = clamp(34 + (rawBaseY - 34) * widthMult, 5, 63);
      const duty = club.tactics.slotDuties?.[mp.slotIndex];
      const dutyShift = duty === 'attack' ? 7 : duty === 'defense' ? -6 : 0;
      const pObj = players[mp.playerId];

      if (mp.position === 'GK') {
        // Real angle-cutting GK positioning along goal-center <-> ball ray
        const goalX = isHome ? 3 : 97;
        const distBall = Math.hypot(state.ballX - goalX, state.ballY - 34);
        const stepOut = clamp(distBall * 0.11, 2.2, 10.5);
        const dirX = (state.ballX - goalX) / Math.max(1, distBall);
        const dirY = (state.ballY - 34) / Math.max(1, distBall);
        mp.targetX = clamp(goalX + dirX * stepOut, isHome ? 3 : 85, isHome ? 15 : 97);
        mp.targetY = clamp(34 + dirY * stepOut * 1.15, 27, 41);
      } else {
        const dir = isHome ? 1 : -1;
        const offBallAttr = getAttr(pObj, 'offTheBall', 11);
        const channelRun =
          hasBall && (mp.position === 'FWD' || duty === 'attack')
            ? clamp((offBallAttr - 9) * 0.75, 0, 7) * dir
            : 0;
        const shift =
          (mentalityShift + possessionShift + dutyShift + (mp.position === 'DEF' ? lineShift : 0)) * dir +
          channelRun;
        mp.targetX = clamp(baseX + shift + ballOffsetFromCenter, 8, 92);
        mp.targetY = clamp(baseY + ballYOffset, 5, 63);

        // Dynamic angled passing support triangle around ball carrier
        if (hasBall && carrier && supportIds.has(mp.playerId)) {
          const desiredDist = club.tactics.passing === 'short' ? 11 : 15;
          const dx = mp.x - carrier.x;
          const dy = mp.y - carrier.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          const supportX = carrier.x + (dx / d) * desiredDist * 0.65 + dir * 4.5;
          const supportY = carrier.y + (dy / d) * desiredDist * 0.85;
          mp.targetX = clamp(mp.targetX * 0.45 + supportX * 0.55, 8, 92);
          mp.targetY = clamp(mp.targetY * 0.45 + supportY * 0.55, 5, 63);
        }

        // Active pressing: closest non-GK defender closes down ball carrier
        if (!hasBall && state.ballCarrierId) {
          const oppCarrier = activeOpps.find((o) => o.playerId === state.ballCarrierId);
          if (oppCarrier) {
            const distToCarrier = Math.hypot(oppCarrier.x - mp.x, oppCarrier.y - mp.y);
            const tightMarked = club.tactics.oppositionMarks?.some(
              (m) => m.targetPlayerId === state.ballCarrierId && m.tightMark
            );
            const pressRadius =
              club.tactics.pressing === 'high' ? 16 : club.tactics.pressing === 'low' ? 9 : 12.5;
            if ((tightMarked && distToCarrier < 18) || distToCarrier < pressRadius) {
              const weight = tightMarked ? 0.62 : 0.42;
              mp.targetX = clamp(mp.targetX * (1 - weight) + oppCarrier.x * weight, 8, 92);
              mp.targetY = clamp(mp.targetY * (1 - weight) + oppCarrier.y * weight, 5, 63);
            }
          }
        }
      }

      if (state.ballCarrierId === mp.playerId) {
        // Carrier advances toward goal while steering laterally away from nearest pressing defender
        const attackGoalX = isHome ? 94 : 6;
        let evadeY = 0;
        const nearestPress = activeOpps
          .filter((o) => o.position !== 'GK')
          .map((o) => ({ o, d: Math.hypot(o.x - mp.x, o.y - mp.y) }))
          .sort((a, b) => a.d - b.d)[0];
        if (nearestPress && nearestPress.d < 12) {
          evadeY = mp.y >= nearestPress.o.y ? 4.5 : -4.5;
        }
        mp.targetX = clamp(mp.x + (attackGoalX - mp.x) * 0.34, 8, 94);
        mp.targetY = clamp(mp.y + evadeY + (34 - mp.y) * 0.08, 7, 61);
      }

      const p = players[mp.playerId];
      const paceVal = getAttr(p, 'pace', 11);
      const accelVal = getAttr(p, 'acceleration', 11);
      const baseSpeed = 1.65 + (paceVal * 0.6 + accelVal * 0.4) * 0.055;
      const speed = mp.playerId === state.ballCarrierId ? baseSpeed * 0.96 : baseSpeed;

      const dx = mp.targetX - mp.x;
      const dy = mp.targetY - mp.y;
      mp.x = clamp(mp.x + clamp(dx * 0.32, -speed, speed), 3, 97);
      mp.y = clamp(mp.y + clamp(dy * 0.32, -speed, speed), 4, 64);
      mp.z = mp.z > 0.05 ? mp.z * 0.65 : 0;
    }
  };

  updateTeam(state.homePlayers, clubs[state.homeClubId], true);
  updateTeam(state.awayPlayers, clubs[state.awayClubId], false);
}

function resetKickoffPositions(
  state: LiveMatchState,
  side: 'home' | 'away',
  clubs: Record<string, Club>
) {
  state.possessionSide = side;
  state.ballX = 50;
  state.ballY = 34;
  state.ballZ = 0;
  state.ballTargetX = 50;
  state.ballTargetY = 34;
  state.ballFlight = null;
  state.shotCooldownTicks = Math.max(state.shotCooldownTicks ?? 0, 5);

  const team = side === 'home' ? state.homePlayers : state.awayPlayers;
  const active = team.filter((p) => !p.redCard && !p.subbedOut);
  const kicker =
    active.find((p) => p.position === 'FWD') ??
    active.find((p) => p.position === 'MID') ??
    active[0];
  state.ballCarrierId = kicker?.playerId ?? null;

  for (const mp of [...state.homePlayers, ...state.awayPlayers]) {
    if (mp.redCard || mp.subbedOut) continue;
    const club = clubs[mp.isHome ? state.homeClubId : state.awayClubId];
    const sc = getSlotCoord(club, mp.slotIndex);
    const bx = mp.isHome ? sc.x : 100 - sc.x;
    const by = mp.isHome ? sc.y : 68 - sc.y;
    mp.x = mp.isHome ? Math.min(bx, 48) : Math.max(bx, 52);
    mp.y = by;
  }
}

export function applyLiveSubstitution(
  state: LiveMatchState,
  clubId: string,
  outPlayerId: string,
  inPlayerId: string,
  players: Record<string, Player>
): boolean {
  const isHome = clubId === state.homeClubId;
  const team = isHome ? state.homePlayers : state.awayPlayers;
  const bench = isHome ? state.homeBenchIds : state.awayBenchIds;
  const subsUsed = isHome ? state.homeSubsUsed : state.awaySubsUsed;

  if (subsUsed >= 5) return false;
  const outIdx = team.findIndex((p) => p.playerId === outPlayerId && !p.redCard && !p.subbedOut);
  if (outIdx === -1) return false;
  if (!bench.includes(inPlayerId)) return false;

  const outMp = team[outIdx];
  const inPlayer = players[inPlayerId];
  if (!inPlayer) return false;

  const replacement: MatchPlayerState = {
    playerId: inPlayer.id,
    name: inPlayer.name,
    number: inPlayer.squadNumber,
    position: outMp.position,
    detailedRole: outMp.detailedRole,
    slotIndex: outMp.slotIndex,
    isHome,
    x: outMp.x,
    y: outMp.y,
    z: 0,
    targetX: outMp.targetX,
    targetY: outMp.targetY,
    stamina: clamp(inPlayer.fitness, 70, 100),
    rating: 6.5,
    goals: 0,
    assists: 0,
    shots: 0,
    xg: 0,
    tacklesWon: 0,
    yellowCard: false,
    redCard: false,
    subbedOut: false
  };

  outMp.subbedOut = true;
  team[outIdx] = replacement;

  if (isHome) {
    state.homeBenchIds = bench.filter((id) => id !== inPlayerId);
    state.homeSubsUsed += 1;
  } else {
    state.awayBenchIds = bench.filter((id) => id !== inPlayerId);
    state.awaySubsUsed += 1;
  }

  if (state.ballCarrierId === outPlayerId) {
    state.ballCarrierId = replacement.playerId;
  }

  addEvent(state, {
    minute: state.minute,
    type: 'sub',
    clubId,
    playerId: inPlayerId,
    text: t(
      `换人调整：${inPlayer.name} 替补登场，换下 ${outMp.name}。`,
      `Substitution: ${displayPlayerName(inPlayer)} comes on for ${displayPlayerName(players[outMp.playerId] ?? outMp)}.`
    )
  });

  return true;
}

/**
 * Directly swaps two on-pitch starters' tactical slots, positions, detailed roles, and coordinates (Req #9).
 */
export function swapLivePitchPlayers(
  state: LiveMatchState,
  clubId: string,
  playerAId: string,
  playerBId: string
): boolean {
  if (playerAId === playerBId) return false;
  const isHome = clubId === state.homeClubId;
  const team = isHome ? state.homePlayers : state.awayPlayers;
  const idxA = team.findIndex((p) => p.playerId === playerAId && !p.subbedOut);
  const idxB = team.findIndex((p) => p.playerId === playerBId && !p.subbedOut);
  if (idxA === -1 || idxB === -1) return false;

  const a = team[idxA];
  const b = team[idxB];
  const tmpPos = a.position;
  const tmpRole = a.detailedRole;
  const tmpSlot = a.slotIndex;
  const tmpX = a.x;
  const tmpY = a.y;
  const tmpTX = a.targetX;
  const tmpTY = a.targetY;

  a.position = b.position;
  a.detailedRole = b.detailedRole;
  a.slotIndex = b.slotIndex;
  a.x = b.x;
  a.y = b.y;
  a.targetX = b.targetX;
  a.targetY = b.targetY;

  b.position = tmpPos;
  b.detailedRole = tmpRole;
  b.slotIndex = tmpSlot;
  b.x = tmpX;
  b.y = tmpY;
  b.targetX = tmpTX;
  b.targetY = tmpTY;

  team[idxA] = b;
  team[idxB] = a;

  addEvent(state, {
    minute: state.minute,
    type: 'sub',
    clubId,
    text: t(
      `场上换位调整：${a.name} 与 ${b.name} 互换场上站位职责。`,
      `Tactical switch: ${displayPlayerName(a)} and ${displayPlayerName(b)} swap positions.`
    )
  });

  return true;
}

function maybeAISubstitute(state: LiveMatchState, club: Club, players: Record<string, Player>) {
  const isHome = club.id === state.homeClubId;
  const team = isHome ? state.homePlayers : state.awayPlayers;
  const bench = isHome ? state.homeBenchIds : state.awayBenchIds;
  const subsUsed = isHome ? state.homeSubsUsed : state.awaySubsUsed;
  if (subsUsed >= 5 || bench.length === 0) return;

  const candidatesOut = team
    .filter((p) => !p.redCard && !p.subbedOut && p.position !== 'GK' && p.stamina < 64)
    .sort((a, b) => a.stamina - b.stamina);

  if (candidatesOut.length === 0) return;
  const outMp = candidatesOut[0];

  let bestInId: string | null = null;
  let bestScore = -1;
  for (const bid of bench) {
    const bp = players[bid];
    if (!bp || bp.position === 'GK') continue;
    const score = bp.ca * getPositionFitScore(bp, outMp.position);
    if (score > bestScore) {
      bestScore = score;
      bestInId = bid;
    }
  }
  if (bestInId) {
    applyLiveSubstitution(state, club.id, outMp.playerId, bestInId, players);
  }
}

function resolvePenaltyShootout(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>
) {
  const homeClub = clubs[state.homeClubId];
  const awayClub = clubs[state.awayClubId];

  const avgSkill = (team: MatchPlayerState[]) => {
    const active = team.filter((p) => !p.redCard && !p.subbedOut);
    const total = active.reduce((acc, mp) => {
      const p = players[mp.playerId];
      return acc + (p ? (p.attributes.finishing + p.attributes.composure) / 2 : 10);
    }, 0);
    return total / Math.max(1, active.length);
  };

  const homeGK = state.homePlayers.find((p) => p.position === 'GK');
  const awayGK = state.awayPlayers.find((p) => p.position === 'GK');
  const homeKeep = getAttr(players[homeGK?.playerId ?? ''], 'reflexes', 11);
  const awayKeep = getAttr(players[awayGK?.playerId ?? ''], 'reflexes', 11);

  const homeProb = clamp(0.72 + (avgSkill(state.homePlayers) - awayKeep) * 0.015, 0.55, 0.88);
  const awayProb = clamp(0.72 + (avgSkill(state.awayPlayers) - homeKeep) * 0.015, 0.55, 0.88);

  let h = 0;
  let a = 0;
  for (let i = 0; i < 5; i++) {
    if (Math.random() < homeProb) h++;
    if (Math.random() < awayProb) a++;
  }
  while (h === a) {
    if (Math.random() < homeProb) h++;
    if (Math.random() < awayProb) a++;
  }

  const winnerId = h > a ? state.homeClubId : state.awayClubId;
  const winnerClub = winnerId === state.homeClubId ? homeClub : awayClub;
  const winnerName = winnerClub.name;

  state.penaltiesResult = { home: h, away: a, winnerId };
  state.phase = 'fulltime';
  addEvent(state, {
    minute: state.minute,
    type: 'fulltime',
    clubId: winnerId,
    text: t(
      `点球大战结束！${homeClub.name} ${h} - ${a} ${awayClub.name}，${winnerName} 胜出！`,
      `Penalties over! ${displayClubName(homeClub, false)} ${h}–${a} ${displayClubName(awayClub, false)}. ${displayClubName(winnerClub, false)} win!`
    ),
    isHighlight: true
  });
}

export function stepLiveMatch(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  fixture: Fixture,
  userClubId?: string,
  managerAttrs?: { tactical?: number; fitnessCoaching?: number }
): void {
  if (state.phase === 'fulltime' || state.phase === 'halftime' || state.phase === 'pre_match') {
    return;
  }

  const homeClub = clubs[state.homeClubId];
  const awayClub = clubs[state.awayClubId];

  if (state.possessionSide === 'home') {
    state.homePossessionTicks += 1;
  } else {
    state.awayPossessionTicks += 1;
  }

  state.tickInMinute += 1;
  const isNewMinute = state.tickInMinute >= TICKS_PER_MINUTE;
  if (isNewMinute) {
    state.tickInMinute = 0;
    state.minute += 1;
    state.momentum = Math.round((state.momentum ?? 0) * 0.94);

    const drainTeam = (team: MatchPlayerState[], club: Club) => {
      const tempoMult =
        club.tactics.tempo === 'fast' ? 1.25 : club.tactics.tempo === 'slow' ? 0.8 : 1.0;
      const pressMult =
        club.tactics.pressing === 'high' ? 1.28 : club.tactics.pressing === 'low' ? 0.8 : 1.0;
      const fitnessCoachBonus =
        club.id === userClubId
          ? 1 - clamp(((managerAttrs?.fitnessCoaching ?? 10) - 10) * 0.015, -0.1, 0.18)
          : 1.0;
      const captain = team.find(
        (m) => m.playerId === club.tactics.captainId && !m.redCard && !m.subbedOut
      );
      const leaderFactor = captain
        ? 1 - clamp((getAttr(players[captain.playerId], 'leadership', 12) - 12) * 0.008, -0.04, 0.08)
        : 1.0;
      for (const mp of team) {
        if (mp.redCard || mp.subbedOut) continue;
        const p = players[mp.playerId];
        const stamAttr = getAttr(p, 'stamina', 11);
        const workRateAttr = getAttr(p, 'workRate', 11);
        const gkFactor = mp.position === 'GK' ? 0.22 : 1.0;
        const workExtra = club.tactics.pressing === 'high' ? (workRateAttr - 10) * 0.006 : 0;
        const drain = clamp(
          (0.54 - stamAttr * 0.017 + workExtra) *
            tempoMult *
            pressMult *
            gkFactor *
            fitnessCoachBonus *
            leaderFactor,
          0.08,
          0.74
        );
        mp.stamina = clamp(mp.stamina - drain, 15, 100);
      }
    };
    drainTeam(state.homePlayers, homeClub);
    drainTeam(state.awayPlayers, awayClub);

    if (state.minute === 60 || state.minute === 73 || state.minute === 83) {
      if (homeClub.id !== userClubId) maybeAISubstitute(state, homeClub, players);
      if (awayClub.id !== userClubId) maybeAISubstitute(state, awayClub, players);
    }

    const h1Stop = state.stoppageMinutes?.firstHalf ?? 2;
    const h2Stop = state.stoppageMinutes?.secondHalf ?? 3;

    if (state.phase === 'first_half' && state.minute === 45 && h1Stop > 0) {
      addEvent(state, {
        minute: 45,
        type: 'shot_saved',
        text: t(
          `⏱️ 第四官员举牌：上半场伤停补时 +${h1Stop} 分钟。`,
          `⏱️ Fourth official indicates +${h1Stop} min of first-half stoppage time.`
        )
      });
    }

    if (state.phase === 'first_half' && state.minute >= 45 + h1Stop) {
      state.phase = 'halftime';
      addEvent(state, {
        minute: state.minute,
        type: 'halftime',
        text: t(
          `上半场结束：${homeClub.name} ${state.homeScore} - ${state.awayScore} ${awayClub.name}。`,
          `Half-time: ${displayClubName(homeClub, false)} ${state.homeScore}–${state.awayScore} ${displayClubName(awayClub, false)}.`
        ),
        isHighlight: true
      });
      return;
    }

    if (state.phase === 'second_half' && state.minute === 90 && h2Stop > 0) {
      addEvent(state, {
        minute: 90,
        type: 'shot_saved',
        text: t(
          `⏱️ 第四官员举牌：下半场伤停补时 +${h2Stop} 分钟。`,
          `⏱️ Fourth official indicates +${h2Stop} min of second-half stoppage time.`
        )
      });
    }

    const canGoExtraTime =
      fixture.competitionType === 'cup' || (Boolean(fixture.tieId) && fixture.round === 99);

    if (state.phase === 'second_half' && state.minute >= 90 + h2Stop) {
      if (canGoExtraTime && state.homeScore === state.awayScore) {
        state.phase = 'extra_time';
        addEvent(state, {
          minute: state.minute,
          type: 'kickoff',
          text: t(
            `90分钟+补时战平！比赛进入30分钟加时赛！`,
            `All square after 90 minutes! We head into extra time!`
          ),
          isHighlight: true
        });
        return;
      }
      state.phase = 'fulltime';
      addEvent(state, {
        minute: state.minute,
        type: 'fulltime',
        text: t(
          `全场比赛结束！${homeClub.name} ${state.homeScore} - ${state.awayScore} ${awayClub.name}。`,
          `Full-time! ${displayClubName(homeClub, false)} ${state.homeScore}–${state.awayScore} ${displayClubName(awayClub, false)}.`
        ),
        isHighlight: true
      });
      return;
    }

    if (state.phase === 'extra_time' && state.minute >= 120 + h2Stop) {
      if (state.homeScore === state.awayScore) {
        state.phase = 'penalties';
        resolvePenaltyShootout(state, clubs, players);
      } else {
        state.phase = 'fulltime';
        addEvent(state, {
          minute: state.minute,
          type: 'fulltime',
          text: t(
            `加时赛结束！${homeClub.name} ${state.homeScore} - ${state.awayScore} ${awayClub.name}！`,
            `End of extra time! ${displayClubName(homeClub, false)} ${state.homeScore}–${state.awayScore} ${displayClubName(awayClub, false)}!`
          ),
          isHighlight: true
        });
      }
      return;
    }
  }

  updatePlayerTargets(state, clubs, players);

  // Real ball-in-flight physics: ball MUST physically travel to receiver/interceptor feet
  // before anyone can make the next pass, dribble, tackle, or shot!
  if (state.ballFlight) {
    const fl = state.ballFlight;
    const allPlayers = [...state.homePlayers, ...state.awayPlayers];
    const targetMp = allPlayers.find(
      (p) => p.playerId === (fl.interceptedById ?? fl.recipientId) && !p.redCard && !p.subbedOut
    );
    if (targetMp) {
      fl.toX = targetMp.x;
      fl.toY = targetMp.y;
    }
    fl.progress = Math.min(1, fl.progress + 1 / Math.max(1, fl.durationTicks));
    state.ballX = fl.fromX + (fl.toX - fl.fromX) * fl.progress;
    state.ballY = fl.fromY + (fl.toY - fl.fromY) * fl.progress;
    state.ballTargetX = fl.toX;
    state.ballTargetY = fl.toY;
    const dist = Math.hypot(fl.toX - fl.fromX, fl.toY - fl.fromY);
    state.ballZ = fl.isLofted ? Math.sin(fl.progress * Math.PI) * Math.min(3.4, dist * 0.11) : 0;
    state.ballCarrierId = null;

    if (fl.progress >= 1) {
      state.ballX = fl.toX;
      state.ballY = fl.toY;
      state.ballZ = 0;
      if (fl.interceptedById && fl.interceptSide) {
        state.possessionSide = fl.interceptSide;
        state.ballCarrierId = fl.interceptedById;
      } else {
        state.ballCarrierId = fl.recipientId;
      }
      state.ballFlight = null;
      // If a shot just crossed the goal line, award the goal & flash RIGHT as it hits the net!
      if (state.pendingKickoff?.goalData) {
        const gd = state.pendingKickoff.goalData;
        state.pendingKickoff.goalData = undefined;
        if (gd.isHomeAtk) {
          state.homeScore += 1;
          state.homeBigChances = Math.max(state.homeScore, state.homeBigChances ?? 0);
        } else {
          state.awayScore += 1;
          state.awayBigChances = Math.max(state.awayScore, state.awayBigChances ?? 0);
        }
        state.momentum = clamp((state.momentum ?? 0) + (gd.isHomeAtk ? 18 : -18), -100, 100);
        const atkTeam = gd.isHomeAtk ? state.homePlayers : state.awayPlayers;
        const sc = atkTeam.find((p) => p.playerId === gd.scorerId);
        if (sc) {
          sc.goals += 1;
          sc.rating = clamp(sc.rating + 0.9, 4, 10);
        }
        if (gd.assisterId) {
          const asst = atkTeam.find((p) => p.playerId === gd.assisterId);
          if (asst) {
            asst.assists += 1;
            asst.rating = clamp(asst.rating + 0.5, 4, 10);
          }
        }
        state.lastEventFlash = { type: 'goal', timestamp: Date.now(), clubId: gd.atkClubId };
        const gdClubEn = clubs[gd.atkClubId] ? displayClubName(clubs[gd.atkClubId], false) : gd.atkClubName;
        const gdScorerEn = displayPlayerName(players[gd.scorerId] ?? { name: gd.scorerName });
        const gdAssistEn = gd.assisterId
          ? displayPlayerName(players[gd.assisterId] ?? { name: gd.assisterName ?? '' })
          : gd.assisterName
            ? displayPlayerName({ name: gd.assisterName })
            : '';
        addEvent(state, {
          minute: state.minute,
          type: 'goal',
          clubId: gd.atkClubId,
          playerId: gd.scorerId,
          assistPlayerId: gd.assisterId,
          text: t(
            `⚽ 球进了！${gd.atkClubName} 破门！${gd.scorerName} 冷静推射得手${
              gd.assisterName ? `（助攻：${gd.assisterName}）` : ''
            }！[${state.homeScore}-${state.awayScore}]`,
            `⚽ GOAL! ${gdScorerEn} finishes coolly for ${gdClubEn}${
              gdAssistEn ? ` (assist: ${gdAssistEn})` : ''
            }! [${state.homeScore}–${state.awayScore}]`
          ),
          isHighlight: true
        });
      }
    }
    return;
  }

  // Brief post-goal celebration hold before moving smoothly back to center kickoff
  if (state.pendingKickoff) {
    state.pendingKickoff.ticksLeft -= 1;
    if (state.pendingKickoff.ticksLeft <= 0) {
      const side = state.pendingKickoff.side;
      state.pendingKickoff = undefined;
      resetKickoffPositions(state, side, clubs);
    }
    return;
  }

  const attackingTeam = state.possessionSide === 'home' ? state.homePlayers : state.awayPlayers;
  const defendingTeam = state.possessionSide === 'home' ? state.awayPlayers : state.homePlayers;
  const atkClub = state.possessionSide === 'home' ? homeClub : awayClub;
  const defClub = state.possessionSide === 'home' ? awayClub : homeClub;
  const isHomeAtk = state.possessionSide === 'home';

  let carrier = attackingTeam.find(
    (p) => p.playerId === state.ballCarrierId && !p.redCard && !p.subbedOut
  );
  if (!carrier) {
    const activeAtk = attackingTeam.filter((p) => !p.redCard && !p.subbedOut);
    carrier = activeAtk[Math.floor(activeAtk.length / 2)] ?? activeAtk[0];
    state.ballCarrierId = carrier?.playerId ?? null;
  }
  if (!carrier) return;

  state.ballX += (carrier.x - state.ballX) * 0.55;
  state.ballY += (carrier.y - state.ballY) * 0.55;
  state.ballZ = state.ballZ > 0.1 ? state.ballZ * 0.65 : 0;

  const activeUserShout =
    state.phase === 'second_half' || state.phase === 'extra_time'
      ? state.userHalftimeShout ?? state.userPreMatchShout
      : state.userPreMatchShout;
  const userMoraleMod = activeUserShout?.moraleMatchMod ?? 0;
  const atkShoutMult =
    atkClub.id === userClubId && activeUserShout ? 1 + activeUserShout.attackBuff : 1.0;
  const defShoutMult =
    defClub.id === userClubId && activeUserShout ? 1 + activeUserShout.defenseBuff : 1.0;

  const isBigMatch =
    fixture.competitionType === 'ucl' ||
    fixture.competitionType === 'uel' ||
    fixture.competitionType === 'uecl' ||
    fixture.competitionType === 'cup';
  const atkScoreDiff = isHomeAtk ? state.homeScore - state.awayScore : state.awayScore - state.homeScore;
  const defScoreDiff = -atkScoreDiff;
  const userTacticalBonus =
    atkClub.id === userClubId
      ? clamp(((managerAttrs?.tactical ?? 10) - 10) * 0.008, -0.05, 0.09)
      : 0;

  const carrierPlayer = players[carrier.playerId];
  const carrierFactor =
    getRoleFactor(
      carrierPlayer,
      carrier.position,
      carrier.detailedRole,
      carrier.stamina,
      carrierPlayer?.morale ?? 75,
      atkClub.tacticalFamiliarity,
      atkClub.id === userClubId ? userMoraleMod : 0,
      isBigMatch,
      atkScoreDiff < 0
    ) *
    atkShoutMult *
    (1 + userTacticalBonus);

  const tone = state.matchTone ?? {
    label: t('常规节奏对抗', 'Standard Tempo'),
    scoringMult: 1.0,
    gkFormHome: 1.0,
    gkFormAway: 1.0
  };
  if ((state.shotCooldownTicks ?? 0) > 0) {
    state.shotCooldownTicks = (state.shotCooldownTicks ?? 0) - 1;
  }

  const nearestDef = defendingTeam
    .filter((d) => !d.redCard && !d.subbedOut && d.position !== 'GK')
    .map((d) => ({
      mp: d,
      dist: Math.hypot(d.x - carrier!.x, d.y - carrier!.y)
    }))
    .sort((a, b) => a.dist - b.dist)[0];

  const pressBonus =
    defClub.tactics.pressing === 'high' ? 1.24 : defClub.tactics.pressing === 'low' ? 0.92 : 1.04;

  if (nearestDef && nearestDef.dist < 6.2) {
    const defPlayer = players[nearestDef.mp.playerId];
    const oppMark = defClub.tactics.oppositionMarks?.find((m) => m.targetPlayerId === carrier!.playerId);
    const markMod = oppMark?.tightMark ? 1.1 : 1.0;
    const hardMod = oppMark?.tackleHard ? 1.12 : 1.0;
    const tackleSkill =
      (getAttr(defPlayer, 'tackling', 10) * 0.42 +
        getAttr(defPlayer, 'marking', 10) * 0.32 +
        getAttr(defPlayer, 'strength', 10) * 0.14 +
        getAttr(defPlayer, 'workRate', 10) * 0.12) *
      pressBonus *
      markMod *
      hardMod *
      (defScoreDiff < 0 ? 1 + (getAttr(defPlayer, 'determination', 11) - 10) * 0.008 : 1);
    const dribbleSkill =
      (getAttr(carrierPlayer, 'dribbling', 10) * 0.38 +
        getAttr(carrierPlayer, 'agility', 10) * 0.24 +
        getAttr(carrierPlayer, 'firstTouch', 10) * 0.16 +
        getAttr(carrierPlayer, 'pace', 10) * 0.1 +
        getAttr(carrierPlayer, 'composure', 10) * 0.12) *
      carrierFactor;

    // Realistic football turnover rate: prevents A1->B1->A2 ping-pong!
    const stealProb = clamp(0.11 + (tackleSkill - dribbleSkill) * 0.011, 0.06, 0.22);
    if (Math.random() < stealProb) {
      const atkGoalDist = isHomeAtk ? 100 - carrier.x : carrier.x;
      // Box foul -> rare Penalty Kick event!
      const boxFoulBase = oppMark?.tackleHard ? 0.044 : 0.032;
      if (atkGoalDist < 15 && Math.random() < boxFoulBase) {
        if (isHomeAtk) state.awayFouls += 1;
        else state.homeFouls += 1;
        state.shotCooldownTicks = randInt(10, 16);
        const gk = defendingTeam.find((p) => p.position === 'GK') ?? defendingTeam[0];
        const gkPen = getAttr(players[gk?.playerId ?? ''], 'reflexes', 11);
        const designatedPen = atkClub.tactics.setPieceTakers?.penaltyTakerId
          ? attackingTeam.find(
              (p) =>
                p.playerId === atkClub.tactics.setPieceTakers?.penaltyTakerId &&
                !p.redCard &&
                !p.subbedOut
            )
          : undefined;
        const taker =
          designatedPen ??
          attackingTeam.find((p) => !p.redCard && !p.subbedOut && p.position === 'FWD') ??
          carrier;
        const penProb = clamp(
          0.76 +
            (getAttr(players[taker.playerId], 'finishing', 12) * 0.6 +
              getAttr(players[taker.playerId], 'composure', 12) * 0.4 -
              gkPen) *
              0.012,
          0.62,
          0.88
        );
        if (isHomeAtk) {
          state.homeShots += 1;
          state.homeXG = Number((state.homeXG + 0.76).toFixed(2));
          state.homeBigChances = (state.homeBigChances ?? 0) + 1;
        } else {
          state.awayShots += 1;
          state.awayXG = Number((state.awayXG + 0.76).toFixed(2));
          state.awayBigChances = (state.awayBigChances ?? 0) + 1;
        }
        taker.shots += 1;
        taker.xg = Number((taker.xg + 0.76).toFixed(2));
        if (Math.random() < penProb) {
          if (isHomeAtk) {
            state.homeScore += 1;
            state.homeShotsOnTarget += 1;
          } else {
            state.awayScore += 1;
            state.awayShotsOnTarget += 1;
          }
          taker.goals += 1;
          taker.rating = clamp(taker.rating + 0.85, 4, 10);
          state.lastEventFlash = { type: 'goal', timestamp: Date.now(), clubId: atkClub.id };
          addEvent(state, {
            minute: state.minute,
            type: 'penalty_scored',
            clubId: atkClub.id,
            playerId: taker.playerId,
            text: t(
              `🎯 点球命中！${nearestDef.mp.name} 禁区内犯规送点，${taker.name} 冷静一蹴而就！[${state.homeScore}-${state.awayScore}]`,
              `🎯 Penalty scored! ${displayPlayerName(defPlayer ?? nearestDef.mp)} concedes a spot-kick and ${displayPlayerName(players[taker.playerId] ?? taker)} buries it! [${state.homeScore}–${state.awayScore}]`
            ),
            isHighlight: true
          });
          resetKickoffPositions(state, isHomeAtk ? 'away' : 'home', clubs);
        } else {
          if (gk) gk.rating = clamp(gk.rating + 0.7, 4, 10);
          state.lastEventFlash = { type: 'save', timestamp: Date.now(), clubId: defClub.id };
          addEvent(state, {
            minute: state.minute,
            type: 'penalty_missed',
            clubId: atkClub.id,
            playerId: taker.playerId,
            text: t(
              `🧤 扑出点球！${taker.name} 主罚十二码被门将 ${gk?.name ?? ''} 神勇判断方向拒之门外！`,
              `🧤 Penalty saved! ${displayPlayerName(players[taker.playerId] ?? taker)}'s spot-kick is brilliantly denied by ${displayPlayerName(players[gk?.playerId ?? ''] ?? gk) || 'the keeper'}!`
            ),
            isHighlight: true
          });
          state.possessionSide = isHomeAtk ? 'away' : 'home';
          state.ballCarrierId = gk?.playerId ?? null;
        }
        return;
      }

      state.possessionSide = isHomeAtk ? 'away' : 'home';
      state.ballCarrierId = nearestDef.mp.playerId;
      nearestDef.mp.tacklesWon += 1;
      nearestDef.mp.rating = clamp(nearestDef.mp.rating + 0.08, 4, 10);

      if (Math.random() < (defClub.tactics.pressing === 'high' ? 0.11 : 0.065)) {
        if (isHomeAtk) state.awayFouls += 1;
        else state.homeFouls += 1;
        state.shotCooldownTicks = Math.max(state.shotCooldownTicks ?? 0, 3);

        // Occasional graded matchday knock/injury (low realistic incidence)
        if (Math.random() < 0.011 && carrier.position !== 'GK') {
          carrier.injuredInMatch = true;
          state.lastEventFlash = { type: 'card', timestamp: Date.now(), clubId: atkClub.id };
          addEvent(state, {
            minute: state.minute,
            type: 'injury',
            clubId: atkClub.id,
            playerId: carrier.playerId,
            text: t(
              `🏥 意外伤情：${carrier.name} 在拼抢中动作痛苦疑似肌肉拉伤，体能骤降！`,
              `🏥 Injury concern: ${displayPlayerName(carrierPlayer ?? carrier)} pulls up in discomfort after a challenge!`
            ),
            isHighlight: true
          });
          carrier.stamina = clamp(carrier.stamina - 28, 18, 100);
        }

        if (Math.random() < 0.16) {
          if (nearestDef.mp.yellowCard || Math.random() < 0.03) {
            nearestDef.mp.redCard = true;
            nearestDef.mp.rating = clamp(nearestDef.mp.rating - 1.1, 4, 10);
            state.lastEventFlash = { type: 'card', timestamp: Date.now(), clubId: defClub.id };
            addEvent(state, {
              minute: state.minute,
              type: 'red',
              clubId: defClub.id,
              playerId: nearestDef.mp.playerId,
              text: t(
                `🟥 红牌罚下！${defClub.shortName} 的 ${nearestDef.mp.name} 鲁莽放铲被主裁判直接出示红牌，球队陷入10人应战！`,
                `🟥 RED CARD! ${displayPlayerName(defPlayer ?? nearestDef.mp)} (${displayClubName(defClub, true)}) is sent off for a reckless tackle—down to 10 men!`
              ),
              isHighlight: true
            });
          } else {
            nearestDef.mp.yellowCard = true;
            nearestDef.mp.rating = clamp(nearestDef.mp.rating - 0.2, 4, 10);
            state.lastEventFlash = { type: 'card', timestamp: Date.now(), clubId: defClub.id };
            addEvent(state, {
              minute: state.minute,
              type: 'yellow',
              clubId: defClub.id,
              playerId: nearestDef.mp.playerId,
              text: t(
                `🟨 黄牌警告：${defClub.shortName} 的 ${nearestDef.mp.name} 战术拉拽领到黄牌。`,
                `🟨 Yellow card: ${displayPlayerName(defPlayer ?? nearestDef.mp)} (${displayClubName(defClub, true)}) is booked for a tactical foul.`
              )
            });
          }
        }
      }
      return;
    }
  }

  const distToGoal = isHomeAtk ? 100 - carrier.x : carrier.x;
  const inFlankCrossZone =
    distToGoal < 26 &&
    (carrier.y < 18 || carrier.y > 50) &&
    (atkClub.tactics.width === 'wide' || Math.random() < 0.35) &&
    (state.shotCooldownTicks ?? 0) <= 0;

  if (inFlankCrossZone && Math.random() < 0.34) {
    const strikers = attackingTeam.filter(
      (p) =>
        !p.redCard &&
        !p.subbedOut &&
        p.playerId !== carrier!.playerId &&
        (p.position === 'FWD' || p.detailedRole === 'CAM')
    );
    const targetHead = weightedPick(strikers, (st) => {
      const sp = players[st.playerId];
      return (
        getAttr(sp, 'offTheBall', 10) * 0.45 +
        getAttr(sp, 'heading', 10) * 0.3 +
        getAttr(sp, 'jumping', 10) * 0.25
      );
    });
    if (targetHead) {
      const defCBs = defendingTeam.filter((d) => !d.redCard && !d.subbedOut && d.position === 'DEF');
      const marker = defCBs[0];
      const crossQ = (getAttr(carrierPlayer, 'crossing', 11) - 10) * 0.015;
      const atkAerial =
        getAttr(players[targetHead.playerId], 'heading', 10) * 0.55 +
        getAttr(players[targetHead.playerId], 'jumping', 10) * 0.45;
      const defAerial = marker
        ? getAttr(players[marker.playerId], 'heading', 10) * 0.55 +
          getAttr(players[marker.playerId], 'jumping', 10) * 0.45
        : 10;
      const winHeaderProb = clamp(0.42 + (atkAerial - defAerial) * 0.028 + crossQ, 0.22, 0.68);
      if (Math.random() < winHeaderProb) {
        if (isHomeAtk) state.homeAerialWon = (state.homeAerialWon ?? 0) + 1;
        else state.awayAerialWon = (state.awayAerialWon ?? 0) + 1;
        state.ballCarrierId = targetHead.playerId;
        carrier = targetHead;
        carrier.x = isHomeAtk ? 88 : 12;
        carrier.y = clamp(34 + randFloat(-5, 5), 26, 42);
        state.ballX = carrier.x;
        state.ballY = carrier.y;
        state.ballZ = 1.9;
      } else {
        if (isHomeAtk) state.awayAerialWon = (state.awayAerialWon ?? 0) + 1;
        else state.homeAerialWon = (state.homeAerialWon ?? 0) + 1;
        state.possessionSide = isHomeAtk ? 'away' : 'home';
        state.ballCarrierId = marker?.playerId ?? defendingTeam[0]?.playerId ?? null;
        return;
      }
    }
  }

  const effDistToGoal = isHomeAtk ? 100 - carrier.x : carrier.x;
  const inShootingRange = effDistToGoal < 30 && carrier.position !== 'GK' && (state.shotCooldownTicks ?? 0) <= 0;
  const isLongRange = effDistToGoal >= 21;

  const momentumBias = clamp((state.momentum ?? 0) * (isHomeAtk ? 0.0004 : -0.0004), -0.03, 0.03);
  const mentalityShotBias =
    atkClub.tactics.mentality === 'attacking' || atkClub.tactics.mentality === 'gegenpress'
      ? 0.05
      : atkClub.tactics.mentality === 'defensive'
        ? -0.04
        : 0;
  const longShotBias = isLongRange
    ? clamp((getAttr(carrierPlayer, 'longShots', 10) - 11) * 0.014, -0.08, 0.07)
    : 0;
  const shootChance = inShootingRange
    ? clamp(0.4 + (28 - effDistToGoal) * 0.017 + mentalityShotBias + longShotBias + momentumBias, 0.24, 0.65)
    : 0;

  if (inShootingRange && Math.random() < shootChance) {
    // Cooldown calibrated for real ballFlight ticks -> ~2.3-2.9 goals/match
    state.shotCooldownTicks = randInt(1, 3);

    const gk = defendingTeam.find((p) => p.position === 'GK') ?? defendingTeam[0];
    const gkPlayer = players[gk?.playerId ?? ''];
    const gkTone = isHomeAtk ? tone.gkFormAway : tone.gkFormHome;
    const gkSkill =
      (getAttr(gkPlayer, 'reflexes', 11) * 0.5 +
        getAttr(gkPlayer, 'handling', 11) * 0.28 +
        getAttr(gkPlayer, 'positioning', 11) * 0.14 +
        getAttr(gkPlayer, 'agility', 11) * 0.08) *
      getRoleFactor(
        gkPlayer,
        'GK',
        'GK',
        gk?.stamina ?? 90,
        gkPlayer?.morale ?? 75,
        defClub.tacticalFamiliarity,
        defClub.id === userClubId ? userMoraleMod : 0,
        isBigMatch,
        defScoreDiff < 0
      ) *
      defShoutMult *
      gkTone;

    const finishSkill =
      (isLongRange
        ? getAttr(carrierPlayer, 'longShots', 10) * 0.5 +
          getAttr(carrierPlayer, 'finishing', 11) * 0.26 +
          getAttr(carrierPlayer, 'composure', 11) * 0.24
        : getAttr(carrierPlayer, 'finishing', 11) * 0.44 +
          getAttr(carrierPlayer, 'offTheBall', 11) * 0.22 +
          getAttr(carrierPlayer, 'firstTouch', 11) * 0.16 +
          getAttr(carrierPlayer, 'composure', 11) * 0.18) *
      carrierFactor;

    const manAdvBonus =
      defendingTeam.filter((p) => p.redCard).length > attackingTeam.filter((p) => p.redCard).length
        ? 0.045
        : 0;
    const homeBonus = isHomeAtk ? 0.015 : 0;
    const anglePenalty = Math.abs(carrier.y - 34) * 0.0045;
    const distanceFactor = clamp((30 - effDistToGoal) / 30, 0.06, 1.0);
    const xg = clamp(
      0.03 + distanceFactor * 0.22 - anglePenalty + (finishSkill - gkSkill) * 0.006 + homeBonus + manAdvBonus,
      0.03,
      0.38
    );

    if (xg >= 0.16) {
      if (isHomeAtk) state.homeBigChances = (state.homeBigChances ?? 0) + 1;
      else state.awayBigChances = (state.awayBigChances ?? 0) + 1;
    }

    carrier.shots += 1;
    carrier.xg = Number((carrier.xg + xg).toFixed(2));

    if (isHomeAtk) {
      state.homeShots += 1;
      state.homeXG = Number((state.homeXG + xg).toFixed(2));
    } else {
      state.awayShots += 1;
      state.awayXG = Number((state.awayXG + xg).toFixed(2));
    }

    state.ballX = isHomeAtk ? 97 : 3;
    state.ballY = clamp(34 + randFloat(-6, 6), 27, 41);
    state.ballZ = randFloat(0.6, 2.2);

    // Random Football Drama #1: Struck Woodwork (~5%)
    if (Math.random() < 0.05) {
      state.lastEventFlash = { type: 'woodwork', timestamp: Date.now(), clubId: atkClub.id };
      addEvent(state, {
        minute: state.minute,
        type: 'woodwork',
        clubId: atkClub.id,
        playerId: carrier.playerId,
        text: t(
          `💥 砰！${carrier.name} 起脚兜射重重砸在横梁与立柱交界处弹回，门将逃过一劫！`,
          `💥 Off the woodwork! ${displayPlayerName(carrierPlayer ?? carrier)}'s curling effort rattles the frame of the goal!`
        ),
        isHighlight: true
      });
      state.possessionSide = isHomeAtk ? 'away' : 'home';
      state.ballCarrierId = gk?.playerId ?? null;
      return;
    }

    // Realistic shot on-target (~45%)
    const onTargetProb = clamp(0.43 + (finishSkill - 10) * 0.016 - anglePenalty, 0.34, 0.6);
    const isOnTarget = Math.random() < onTargetProb;

    if (!isOnTarget) {
      addEvent(state, {
        minute: state.minute,
        type: 'shot_wide',
        clubId: atkClub.id,
        playerId: carrier.playerId,
        text: t(
          `${carrier.name} 在禁区前沿起脚攻门，皮球稍稍偏出立柱！`,
          `${displayPlayerName(carrierPlayer ?? carrier)} fires from the edge of the box—just wide of the post!`
        )
      });
      state.possessionSide = isHomeAtk ? 'away' : 'home';
      state.ballCarrierId = gk?.playerId ?? null;
      return;
    }

    if (isHomeAtk) state.homeShotsOnTarget += 1;
    else state.awayShotsOnTarget += 1;

    // Realistic shot-on-target conversion (~26%..38%, yielding authentic ~2.4-2.9 goals/match)
    const goalProb = clamp(
      (0.26 + xg * 0.36 + (finishSkill - gkSkill) * 0.009) * tone.scoringMult,
      0.18,
      0.39
    );
    if (Math.random() < goalProb) {
      // Random Football Drama #2: VAR Offside Disallowed (~8%)
      if (Math.random() < 0.08) {
        addEvent(state, {
          minute: state.minute,
          type: 'offside',
          clubId: atkClub.id,
          playerId: carrier.playerId,
          text: t(
            `🚩 VAR 介入取消！${carrier.name} 虽然将球送入网窝，但慢镜显示启动瞬间越位半个身位，进球无效！`,
            `🚩 Disallowed by VAR! ${displayPlayerName(carrierPlayer ?? carrier)} finds the net, but replays show he was fractionally offside!`
          ),
          isHighlight: true
        });
        resetKickoffPositions(state, isHomeAtk ? 'away' : 'home', clubs);
        state.ballCarrierId = gk?.playerId ?? null;
        return;
      }

      const potentialAssisters = attackingTeam.filter(
        (p) => !p.redCard && !p.subbedOut && p.playerId !== carrier!.playerId && p.position !== 'GK'
      );
      const assister = weightedPick(potentialAssisters, (a) => {
        const pl = players[a.playerId];
        const passVision =
          getAttr(pl, 'vision', 10) * 0.45 +
          getAttr(pl, 'passing', 10) * 0.35 +
          getAttr(pl, 'crossing', 10) * 0.2;
        const role = a.detailedRole ?? a.position;
        const roleBonus =
          role === 'CAM' || role === 'LW' || role === 'RW' || role === 'LM' || role === 'RM'
            ? 2.2
            : role === 'CM' || role === 'MID'
              ? 1.7
              : role === 'LB' || role === 'RB' || role === 'LWB' || role === 'RWB'
                ? 1.25
                : role === 'ST' || role === 'CF' || role === 'FWD'
                  ? 1.05
                  : 0.45;
        return Math.pow(passVision / 10, 1.35) * roleBonus;
      });
      const creditedAssister = assister && Math.random() < 0.76 ? assister : undefined;

      // Launch real visible shot ballFlight into the goal net, then hold 2 celebration beats before kickoff!
      const goalX = isHomeAtk ? 99.5 : 0.5;
      const goalY = clamp(34 + randFloat(-2.6, 2.6), 31, 37);
      state.ballCarrierId = null;
      state.ballFlight = {
        fromX: carrier.x,
        fromY: carrier.y,
        toX: goalX,
        toY: goalY,
        progress: 0,
        durationTicks: 2,
        isLofted: Math.random() < 0.35,
        recipientId: carrier.playerId
      };
      state.pendingKickoff = {
        side: isHomeAtk ? 'away' : 'home',
        ticksLeft: 2,
        goalData: {
          isHomeAtk,
          atkClubId: atkClub.id,
          atkClubName: atkClub.name,
          scorerId: carrier.playerId,
          scorerName: carrier.name,
          assisterId: creditedAssister?.playerId,
          assisterName: creditedAssister?.name
        }
      };
    } else {
      if (gk) {
        gk.rating = clamp(gk.rating + 0.25, 4, 10);
        gk.z = 0.8;
      }
      state.lastEventFlash = { type: 'save', timestamp: Date.now(), clubId: defClub.id };
      const isCorner = Math.random() < 0.42;
      if (isCorner) {
        if (isHomeAtk) state.homeCorners += 1;
        else state.awayCorners += 1;
        addEvent(state, {
          minute: state.minute,
          type: 'shot_saved',
          clubId: atkClub.id,
          playerId: carrier.playerId,
          text: t(
            `🧤 ${carrier.name} 极具威胁的射门被门将 ${gk?.name ?? ''} 飞身扑出底线，赢得角球！`,
            `🧤 Great save! ${displayPlayerName(gkPlayer ?? gk) || 'The keeper'} tips ${displayPlayerName(carrierPlayer ?? carrier)}'s strike behind for a corner!`
          ),
          isHighlight: true
        });
        const cornerPrefId =
          atkClub.tactics.setPieceTakers?.cornerLeftTakerId ??
          atkClub.tactics.setPieceTakers?.cornerRightTakerId;
        const taker =
          (cornerPrefId
            ? attackingTeam.find((p) => p.playerId === cornerPrefId && !p.redCard && !p.subbedOut)
            : undefined) ??
          attackingTeam.find((p) => !p.redCard && !p.subbedOut && p.position === 'MID') ??
          carrier;
        state.ballCarrierId = null;
        state.ballFlight = {
          fromX: carrier.x,
          fromY: carrier.y,
          toX: isHomeAtk ? 95 : 5,
          toY: Math.random() < 0.5 ? 6 : 62,
          progress: 0,
          durationTicks: 2,
          isLofted: true,
          recipientId: taker.playerId
        };
      } else {
        addEvent(state, {
          minute: state.minute,
          type: 'shot_saved',
          clubId: defClub.id,
          playerId: gk?.playerId,
          text: t(
            `${carrier.name} 禁区内抽射，${gk?.name ?? '门将'} 稳稳将球抱住。`,
            `${displayPlayerName(carrierPlayer ?? carrier)} shoots inside the box; ${displayPlayerName(gkPlayer ?? gk) || 'the keeper'} gathers it comfortably.`
          )
        });
        state.possessionSide = isHomeAtk ? 'away' : 'home';
        if (gk) {
          state.ballCarrierId = null;
          state.ballFlight = {
            fromX: carrier.x,
            fromY: carrier.y,
            toX: gk.x,
            toY: gk.y,
            progress: 0,
            durationTicks: 2,
            isLofted: false,
            recipientId: gk.playerId
          };
        } else {
          state.ballCarrierId = null;
        }
      }
    }
    return;
  }

  const passTendency =
    atkClub.tactics.tempo === 'fast' ? 0.72 : atkClub.tactics.tempo === 'slow' ? 0.52 : 0.62;
  if (Math.random() < passTendency) {
    const teammates = attackingTeam.filter(
      (p) => !p.redCard && !p.subbedOut && p.playerId !== carrier!.playerId
    );
    if (teammates.length > 0) {
      const forwardDir = isHomeAtk ? 1 : -1;
      const activeDefenders = defendingTeam.filter((d) => !d.redCard && !d.subbedOut && d.position !== 'GK');
      const shortBias = atkClub.tactics.passing === 'short';
      const directBias =
        atkClub.tactics.passing === 'direct' ? 1.55 : shortBias ? 0.65 : 1.05;

      // Utility-based passing lane evaluation (inspired by agent-based football simulators)
      const distPointToSegment = (
        px: number,
        py: number,
        ax: number,
        ay: number,
        bx: number,
        by: number
      ) => {
        const abx = bx - ax;
        const aby = by - ay;
        const lenSq = abx * abx + aby * aby;
        if (lenSq < 1) return Math.hypot(px - ax, py - ay);
        const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
        return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
      };

      const scored = teammates.map((tm) => {
        const progress = (tm.x - carrier!.x) * forwardDir;
        const dist = Math.hypot(tm.x - carrier!.x, tm.y - carrier!.y);
        // Check closest defender blocking the passing lane
        let minLaneClearance = 99;
        let laneBlocker: MatchPlayerState | undefined;
        let receiverSpace = 99;
        for (const d of activeDefenders) {
          const lc = distPointToSegment(d.x, d.y, carrier!.x, carrier!.y, tm.x, tm.y);
          if (lc < minLaneClearance) {
            minLaneClearance = lc;
            laneBlocker = d;
          }
          const rs = Math.hypot(d.x - tm.x, d.y - tm.y);
          if (rs < receiverSpace) receiverSpace = rs;
        }
        const lanePenalty = minLaneClearance < 3.5 ? 24 : minLaneClearance < 6 ? 10 : 0;
        const spaceBonus = Math.min(12, receiverSpace * 0.75);
        const sweetSpotBonus = shortBias
          ? dist >= 6 && dist <= 22
            ? 8
            : -6
          : dist >= 10 && dist <= 34
            ? 6
            : -3;
        const score =
          progress * directBias +
          spaceBonus +
          sweetSpotBonus -
          dist * 0.22 -
          lanePenalty +
          randFloat(0, 9);
        return { tm, score, minLaneClearance, laneBlocker };
      });
      scored.sort((a, b) => b.score - a.score);
      const topChoices = scored.slice(0, Math.min(3, scored.length));
      const picked =
        weightedPick(topChoices, (item) => topChoices.length - topChoices.indexOf(item)) ??
        scored[0];
      const target = picked.tm;

      const passSkill =
        (getAttr(carrierPlayer, 'passing', 10) * 0.6 +
          getAttr(carrierPlayer, 'vision', 10) * 0.4) *
        carrierFactor;
      const passDist = Math.hypot(target.x - carrier.x, target.y - carrier.y);
      const laneRisk = picked.minLaneClearance < 3.0 ? 0.06 : picked.minLaneClearance < 5.5 ? 0.025 : 0;
      const successProb = clamp(
        0.92 + (passSkill - 10) * 0.008 - passDist * 0.0014 - laneRisk,
        0.78,
        0.97
      );

      const isPassSuccess = Math.random() < successProb;
      const isLofted = passDist > 22;
      const durationTicks = clamp(Math.round(passDist / 10), 2, 4);

      if (isPassSuccess) {
        carrier.rating = clamp(carrier.rating + 0.02, 4, 10);
        state.ballCarrierId = null;
        state.ballTargetX = target.x;
        state.ballTargetY = target.y;
        state.ballFlight = {
          fromX: carrier.x,
          fromY: carrier.y,
          toX: target.x,
          toY: target.y,
          recipientId: target.playerId,
          isLofted,
          progress: 0,
          durationTicks
        };
      } else {
        const interceptor =
          picked.laneBlocker ??
          activeDefenders.sort(
            (a, b) =>
              Math.hypot(a.x - target.x, a.y - target.y) -
              Math.hypot(b.x - target.x, b.y - target.y)
          )[0] ??
          defendingTeam[0];
        const intId = interceptor?.playerId ?? target.playerId;
        state.ballCarrierId = null;
        state.ballTargetX = interceptor?.x ?? target.x;
        state.ballTargetY = interceptor?.y ?? target.y;
        state.ballFlight = {
          fromX: carrier.x,
          fromY: carrier.y,
          toX: interceptor?.x ?? target.x,
          toY: interceptor?.y ?? target.y,
          recipientId: target.playerId,
          interceptedById: intId,
          interceptSide: isHomeAtk ? 'away' : 'home',
          isLofted,
          progress: 0,
          durationTicks: clamp(Math.round(Math.hypot((interceptor?.x ?? target.x) - carrier.x, (interceptor?.y ?? target.y) - carrier.y) / 10), 2, 4)
        };
      }
    }
  }
}

export function syncPreMatchLineup(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>
): void {
  if (state.phase !== 'pre_match') return;
  const homeClub = clubs[state.homeClubId];
  const awayClub = clubs[state.awayClubId];
  state.homePlayers = createMatchPlayers(homeClub, players, true);
  state.awayPlayers = createMatchPlayers(awayClub, players, false);
  state.homeBenchIds = [...homeClub.tactics.bench];
  state.awayBenchIds = [...awayClub.tactics.bench];
}

export function kickoffPreMatch(state: LiveMatchState, clubs: Record<string, Club>): void {
  if (state.phase !== 'pre_match') return;
  state.phase = 'first_half';
  resetKickoffPositions(state, 'home', clubs);
}

/**
 * Locker-room shout / team talk strictly scoped to THIS single match!
 * Outcomes can be positive, completely neutral (no impact), OR backfire negatively!
 */
export function deliverTeamTalk(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  userClubId: string,
  period: 'pre_match' | 'halftime',
  shoutId: string,
  manManagementAttr: number
): MatchShoutOutcome {
  const userClub = clubs[userClubId];
  const oppClub = clubs[userClubId === state.homeClubId ? state.awayClubId : state.homeClubId];
  const isUserHome = userClubId === state.homeClubId;
  const scoreDiff = isUserHome
    ? state.homeScore - state.awayScore
    : state.awayScore - state.homeScore;
  const isUnderdog = userClub.reputation < (oppClub?.reputation ?? 75) - 6;

  // Dynamic fit: demanding when winning comfortably can anger squad! passion as clear favorite vs underdog works worse than calm!
  let positiveBonus = (manManagementAttr - 10) * 0.025;
  let negativeRisk = 0.2;

  if (period === 'halftime' && scoreDiff >= 2 && shoutId === 'demanding') {
    positiveBonus -= 0.25;
    negativeRisk += 0.35;
  } else if (period === 'halftime' && scoreDiff < 0 && shoutId === 'demanding') {
    positiveBonus += 0.15;
    negativeRisk -= 0.05;
  } else if (isUnderdog && shoutId === 'calm') {
    positiveBonus += 0.14;
  } else if (!isUnderdog && shoutId === 'calm' && period === 'halftime' && scoreDiff < 0) {
    positiveBonus -= 0.12;
    negativeRisk += 0.15;
  }

  const posProb = clamp(0.48 + positiveBonus, 0.2, 0.72);
  const negProb = clamp(negativeRisk - (manManagementAttr - 10) * 0.012, 0.12, 0.45);
  const r = Math.random();

  const label = LOCKER_ROOM_SHOUTS.find((s) => s.id === shoutId)?.label ?? t('更衣室讲话', 'Team Talk');
  let outcome: MatchShoutOutcome;
  if (r < posProb) {
    outcome = {
      shoutId,
      label,
      sentiment: 'positive',
      attackBuff: shoutId === 'tactical' ? 0.05 : 0.09,
      defenseBuff: shoutId === 'tactical' || shoutId === 'calm' ? 0.09 : 0.04,
      moraleMatchMod: 9,
      effectText: t('全队眼神坚毅，更衣室士气大振，斗志昂扬！', 'The squad look fired up and full of belief!')
    };
  } else if (r < posProb + negProb) {
    outcome = {
      shoutId,
      label,
      sentiment: 'negative',
      attackBuff: -0.07,
      defenseBuff: -0.06,
      moraleMatchMod: -10,
      effectText: t('更衣室气氛略显凝重，数名主力神情紧绷、稍有抵触情绪。', 'The mood turns tense—several key players seem frustrated.')
    };
  } else {
    outcome = {
      shoutId,
      label,
      sentiment: 'neutral',
      attackBuff: 0,
      defenseBuff: 0,
      moraleMatchMod: 0,
      effectText: t('球员们安静听完了你的部署，神情平静，保持专注备战。', 'The players listen calmly and remain focused on the task.')
    };
  }

  if (period === 'pre_match') {
    state.userPreMatchShout = outcome;
  } else {
    state.userHalftimeShout = outcome;
  }

  addEvent(state, {
    minute: state.minute,
    type: 'kickoff',
    clubId: userClubId,
    text: t(
      `🗣️ 更衣室喊话「${label}」：${outcome.effectText}`,
      `🗣️ Team talk "${label}": ${outcome.effectText}`
    ),
    isHighlight: outcome.sentiment !== 'neutral'
  });

  return outcome;
}

export function resumeSecondHalf(state: LiveMatchState, clubs: Record<string, Club>): void {
  if (state.phase !== 'halftime') return;
  state.phase = 'second_half';
  state.minute = 45;
  state.tickInMinute = 0;
  resetKickoffPositions(state, 'away', clubs);
  addEvent(state, {
    minute: 45,
    type: 'kickoff',
    text: t('下半场易边再战，比赛继续进行！', 'Second half underway!'),
    isHighlight: true
  });
}

export function quickSimulateMatch(
  fixture: Fixture,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  existingState?: LiveMatchState
): LiveMatchState {
  const state = existingState ?? createLiveMatch(fixture, clubs, players);
  let safety = 0;
  while (state.phase !== 'fulltime' && safety < 2000) {
    safety += 1;
    if (state.phase === 'halftime') {
      resumeSecondHalf(state, clubs);
    }
    stepLiveMatch(state, clubs, players, fixture);
  }
  return state;
}

/**
 * Build structured visual analytics & phase narrative report from any completed match.
 */
export function buildMatchReportData(
  match: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>
): MatchReportData {
  const homeClub = clubs[match.homeClubId];
  const awayClub = clubs[match.awayClubId];
  const totalPoss = Math.max(1, match.homePossessionTicks + match.awayPossessionTicks);
  const homePoss = Math.round((match.homePossessionTicks / totalPoss) * 100);

  const allPlayers = [...match.homePlayers, ...match.awayPlayers].sort((a, b) => b.rating - a.rating);
  const mvp = allPlayers[0];

  const homeYellows = match.homePlayers.filter((p) => p.yellowCard).length;
  const awayYellows = match.awayPlayers.filter((p) => p.yellowCard).length;
  const homeReds = match.homePlayers.filter((p) => p.redCard).length;
  const awayReds = match.awayPlayers.filter((p) => p.redCard).length;

  const timeline = [...match.events]
    .reverse()
    .filter((e) => e.type !== 'kickoff' && e.type !== 'pass' && e.type !== 'tackle' && e.type !== 'shot_wide')
    .slice(0, 14)
    .map((e) => ({
      minute: e.minute,
      side: (e.clubId === match.awayClubId ? 'away' : 'home') as 'home' | 'away',
      type: e.type,
      text: e.text,
      playerName: e.playerId ? displayPlayerName(players[e.playerId]) : undefined
    }));

  const narrativeSummary: string[] = [];
  const margin = Math.abs(match.homeScore - match.awayScore);
  const winnerClub =
    match.homeScore > match.awayScore
      ? homeClub
      : match.awayScore > match.homeScore
        ? awayClub
        : null;
  const winnerName = winnerClub?.name ?? null;
  const winnerNameEn = winnerClub ? displayClubName(winnerClub, false) : '';

  if (winnerName) {
    if (margin >= 3) {
      narrativeSummary.push(
        t(
          `【全面压制】${winnerName} 掌控了比赛节奏与关键区域进攻效率（预期进球 xG ${match.homeXG.toFixed(
            2
          )} : ${match.awayXG.toFixed(2)}），牢牢锁定一场完胜。`,
          `[Dominant Win] ${winnerNameEn} controlled the tempo and created higher-quality chances (xG ${match.homeXG.toFixed(
            2
          )} : ${match.awayXG.toFixed(2)}) in a commanding victory.`
        )
      );
    } else if (margin === 2) {
      narrativeSummary.push(
        t(
          `【稳健取胜】${winnerName} 凭借更高的门前把握度与中场拦截完成两球净胜，有效限制了对手核心出球线路。`,
          `[Controlled Victory] ${winnerNameEn} won by two clear goals through clinical finishing and disciplined midfield pressing.`
        )
      );
    } else {
      narrativeSummary.push(
        t(
          `【一球险胜】双方全场咬合极紧，控球率 ${homePoss}% vs ${100 - homePoss}%，${winnerName} 抓住了关键机会一剑封喉！`,
          `[Narrow Edge] In a tight contest (${homePoss}% vs ${100 - homePoss}% possession), ${winnerNameEn} seized the decisive moment to take the win!`
        )
      );
    }
  } else {
    narrativeSummary.push(
      t(
        `【难分高下】两队在90分钟内攻防互有往来（射正 ${match.homeShotsOnTarget} - ${match.awayShotsOnTarget}），最终握手言和各取1分。`,
        `[Evenly Matched] Both sides traded blows over 90 minutes (SOT ${match.homeShotsOnTarget}–${match.awayShotsOnTarget}) before sharing the spoils.`
      )
    );
  }

  const finalHomeBigChances = Math.max(
    match.homeScore,
    match.homeBigChances ?? 0,
    Math.round(match.homeXG * 1.18)
  );
  const finalAwayBigChances = Math.max(
    match.awayScore,
    match.awayBigChances ?? 0,
    Math.round(match.awayXG * 1.18)
  );

  const keyTurn = timeline.find((tItem) => tItem.type === 'red' || tItem.type === 'penalty_scored' || tItem.type === 'woodwork' || tItem.type === 'offside');
  if (keyTurn) {
    narrativeSummary.push(
      t(
        `【胜负转折点】第 ${keyTurn.minute} 分钟成为比赛风云突变节点：${keyTurn.text}`,
        `[Turning Point] Minute ${keyTurn.minute} changed the match: ${keyTurn.text}`
      )
    );
  } else {
    narrativeSummary.push(
      t(
        `【攻防质量解读】主队绝佳机会 ${finalHomeBigChances} 次 vs 客队 ${finalAwayBigChances} 次，角球对比 ${match.homeCorners} - ${match.awayCorners}。`,
        `[Chance Quality] Big chances: ${finalHomeBigChances} (home) vs ${finalAwayBigChances} (away). Corners: ${match.homeCorners}–${match.awayCorners}.`
      )
    );
  }

  const mvpDisplayName = mvp ? displayPlayerName(players[mvp.playerId] ?? mvp) : undefined;
  if (mvp) {
    narrativeSummary.push(
      t(
        `【最佳表现】${mvp.name} 凭借 ${mvp.rating.toFixed(1)} 分的统治级发挥当选全场最佳${
          mvp.goals > 0 ? `（贡献 ${mvp.goals} 球）` : ''
        }。`,
        `[Man of the Match] ${mvpDisplayName} led the way with a ${mvp.rating.toFixed(1)} rating${
          mvp.goals > 0 ? ` (${mvp.goals} ${mvp.goals === 1 ? 'goal' : 'goals'})` : ''
        }.`
      )
    );
  }

  return {
    homeClubId: match.homeClubId,
    awayClubId: match.awayClubId,
    homePoss,
    homeShots: match.homeShots,
    awayShots: match.awayShots,
    homeShotsOnTarget: match.homeShotsOnTarget,
    awayShotsOnTarget: match.awayShotsOnTarget,
    homeXG: match.homeXG,
    awayXG: match.awayXG,
    homeCorners: match.homeCorners,
    awayCorners: match.awayCorners,
    homeFouls: match.homeFouls,
    awayFouls: match.awayFouls,
    homeYellows,
    awayYellows,
    homeReds,
    awayReds,
    homeBigChances: finalHomeBigChances,
    awayBigChances: finalAwayBigChances,
    mvpName: mvpDisplayName,
    mvpRating: mvp ? Number(mvp.rating.toFixed(1)) : undefined,
    matchToneLabel: match.matchTone?.label ?? t('常规节奏对抗', 'Standard Tempo'),
    narrativeSummary,
    timeline
  };
}

/**
 * Calibrated realistic AI statistical simulator (avg ~2.65 goals/match + genuine upset dynamics).
 */
export function fastSimulateAIMatch(
  fixture: Fixture,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  userClubId?: string,
  managerAttrs?: { tactical?: number; fitnessCoaching?: number }
): LiveMatchState {
  const state = createLiveMatch(fixture, clubs, players);
  const homeClub = clubs[fixture.homeClubId];
  const awayClub = clubs[fixture.awayClubId];
  const isBigMatch =
    fixture.competitionType === 'ucl' ||
    fixture.competitionType === 'uel' ||
    fixture.competitionType === 'uecl' ||
    fixture.competitionType === 'cup';

  const avgCA = (team: MatchPlayerState[], club: Club) => {
    let sum = 0;
    let cnt = 0;
    const widthAdj =
      club.tactics.width === 'wide' ? 0.6 : club.tactics.width === 'narrow' ? 0.4 : 0;
    const mgrBonus =
      club.id === userClubId ? clamp(((managerAttrs?.tactical ?? 10) - 10) * 0.45, -2.5, 4.5) : 0;
    const captain = team.find((m) => m.playerId === club.tactics.captainId);
    const leaderAdj = captain
      ? clamp((getAttr(players[captain.playerId], 'leadership', 12) - 12) * 0.18, -1, 1.5)
      : 0;

    for (const mp of team) {
      const p = players[mp.playerId];
      if (p) {
        const paceBoost = ((p.attributes.pace ?? 11) + (p.attributes.acceleration ?? 11) - 22) * 0.08;
        const hiddenWork =
          ((p.attributes.workRate ?? 11) +
            (p.attributes.firstTouch ?? 11) +
            (p.attributes.offTheBall ?? 11) -
            33) *
          0.06;
        sum +=
          (p.ca + paceBoost + hiddenWork) *
          getRoleFactor(
            p,
            mp.position,
            mp.detailedRole,
            mp.stamina,
            p.morale,
            club.tacticalFamiliarity,
            0,
            isBigMatch,
            false
          );
        cnt++;
      }
    }
    return (cnt > 0 ? sum / cnt : 120) + widthAdj + mgrBonus + leaderAdj;
  };

  const hPower = avgCA(state.homePlayers, homeClub) + 3.8;
  const aPower = avgCA(state.awayPlayers, awayClub);
  const diff = clamp(hPower - aPower, -38, 38);
  const tone = state.matchTone ?? {
    label: t('常规节奏', 'Standard Tempo'),
    scoringMult: 1.0,
    gkFormHome: 1.0,
    gkFormAway: 1.0
  };

  const hMentality =
    homeClub.tactics.mentality === 'attacking' || homeClub.tactics.mentality === 'gegenpress'
      ? 0.1
      : homeClub.tactics.mentality === 'defensive'
        ? -0.14
        : 0;
  const aMentality =
    awayClub.tactics.mentality === 'attacking' || awayClub.tactics.mentality === 'gegenpress'
      ? 0.1
      : awayClub.tactics.mentality === 'defensive'
        ? -0.14
        : 0;

  // Matchday unpredictability swing (11v11 upset buffer!)
  const luckH = randFloat(-0.22, 0.22);
  const luckA = randFloat(-0.22, 0.22);

  const hExpected = clamp(
    (1.25 + diff * 0.019 + hMentality + luckH) * tone.scoringMult / tone.gkFormAway,
    0.32,
    2.25
  );
  const aExpected = clamp(
    (1.06 - diff * 0.017 + aMentality + luckA) * tone.scoringMult / tone.gkFormHome,
    0.26,
    2.05
  );

  const samplePoisson = (lambda: number) => {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= Math.random();
    } while (p > L && k < 6);
    return k - 1;
  };

  state.homeScore = samplePoisson(hExpected);
  state.awayScore = samplePoisson(aExpected);
  state.homeXG = Number((hExpected * randFloat(0.75, 1.25)).toFixed(2));
  state.awayXG = Number((aExpected * randFloat(0.75, 1.25)).toFixed(2));
  state.homeShots = Math.max(state.homeScore + 3, Math.round(state.homeXG * 6.8 + randFloat(2, 6)));
  state.awayShots = Math.max(state.awayScore + 2, Math.round(state.awayXG * 6.8 + randFloat(2, 6)));
  state.homeShotsOnTarget = clamp(
    state.homeScore + Math.round(state.homeShots * 0.26),
    state.homeScore,
    state.homeShots
  );
  state.awayShotsOnTarget = clamp(
    state.awayScore + Math.round(state.awayShots * 0.26),
    state.awayScore,
    state.awayShots
  );
  state.homeCorners = Math.round(state.homeShots * randFloat(0.32, 0.55));
  state.awayCorners = Math.round(state.awayShots * randFloat(0.32, 0.55));
  state.homeFouls = randInt(7, 15);
  state.awayFouls = randInt(8, 16);
  state.homeBigChances = Math.max(state.homeScore, Math.round(state.homeXG * 1.4));
  state.awayBigChances = Math.max(state.awayScore, Math.round(state.awayXG * 1.4));

  const hPoss = clamp(Math.round(50 + diff * 0.34 + randFloat(-6, 6)), 32, 68);
  state.homePossessionTicks = hPoss;
  state.awayPossessionTicks = 100 - hPoss;

  const attributeGoals = (team: MatchPlayerState[], clubId: string, goals: number) => {
    const attackers = team.filter((p) => p.position !== 'GK');
    if (attackers.length === 0) return;

    for (let g = 0; g < goals; g++) {
      const scorer =
        weightedPick(attackers, (mp) => {
          const p = players[mp.playerId];
          const role = mp.detailedRole ?? mp.position;
          const posMult =
            role === 'ST' || role === 'CF'
              ? 2.35
              : role === 'LW' || role === 'RW' || role === 'FWD'
                ? 1.75
                : role === 'CAM' || role === 'LM' || role === 'RM'
                  ? 1.2
                  : role === 'CM' || role === 'MID'
                    ? 0.85
                    : role === 'DM' || role === 'LB' || role === 'RB' || role === 'LWB' || role === 'RWB'
                      ? 0.32
                      : 0.14;
          const fit = p ? getDetailedRoleFit(p, mp.detailedRole) : 0.85;
          return posMult * ((p?.attributes.finishing ?? 10) / 10) * fit;
        }) ?? attackers[0];

      scorer.goals += 1;
      scorer.shots += 2;
      scorer.xg = Number((scorer.xg + 0.38).toFixed(2));
      scorer.rating = clamp(scorer.rating + 0.85, 4, 10);

      const assisters = attackers.filter((a) => a.playerId !== scorer.playerId);
      const assister =
        assisters.length > 0 && Math.random() < 0.76
          ? weightedPick(assisters, (a) => {
              const ap = players[a.playerId];
              const role = a.detailedRole ?? a.position;
              const roleW =
                role === 'CAM' || role === 'LW' || role === 'RW' || role === 'LM' || role === 'RM'
                  ? 2.2
                  : role === 'CM' || role === 'MID'
                    ? 1.75
                    : role === 'LB' || role === 'RB' || role === 'LWB' || role === 'RWB'
                      ? 1.25
                      : role === 'ST' || role === 'CF' || role === 'FWD'
                        ? 1.0
                        : 0.45;
              const skillW = ((ap?.attributes.vision ?? 10) + (ap?.attributes.passing ?? 10)) / 20;
              return roleW * Math.pow(skillW, 1.3);
            })
          : undefined;
      if (assister) {
        assister.assists += 1;
        assister.rating = clamp(assister.rating + 0.45, 4, 10);
      }

      addEvent(state, {
        minute: Math.floor(randFloat(2, 89)),
        type: 'goal',
        clubId,
        playerId: scorer.playerId,
        assistPlayerId: assister?.playerId,
        text: t(
          `⚽ ${scorer.name} 破门得分`,
          `⚽ ${displayPlayerName(players[scorer.playerId] ?? scorer)} scores!`
        )
      });
    }
  };

  attributeGoals(state.homePlayers, homeClub.id, state.homeScore);
  attributeGoals(state.awayPlayers, awayClub.id, state.awayScore);

  for (const mp of [...state.homePlayers, ...state.awayPlayers]) {
    const p = players[mp.playerId];
    mp.stamina = clamp(mp.stamina - randFloat(12, 26), 45, 95);
    if (mp.position !== 'GK') {
      mp.tacklesWon = Math.random() < 0.55 ? Math.floor(randFloat(1, 4)) : 0;
      if (mp.shots === 0 && Math.random() < 0.4) mp.shots = 1;
    }
    const baseR = 6.3 + randFloat(-0.4, 0.9);
    const arrowDelta = p ? (getConditionArrowMeta(p.conditionArrow).perfMult - 1) * 2.5 : 0;
    const roleFitPenalty = p ? (getDetailedRoleFit(p, mp.detailedRole) - 1) * 1.4 : 0;
    mp.rating = clamp(
      Number(((mp.rating + baseR) / 2 + arrowDelta + roleFitPenalty).toFixed(1)),
      4.8,
      9.8
    );
    if (Math.random() < 0.08) mp.yellowCard = true;
    const fatigueRisk = p && p.fitness < 72 ? 0.0065 : 0.0022;
    const proneFactor = ((p?.injuryProneness ?? 8) / 10);
    if (mp.position !== 'GK' && Math.random() < fatigueRisk * proneFactor) {
      mp.injuredInMatch = true;
    }
  }

  const isSingleLegKnockout =
    fixture.competitionType === 'cup' || (Boolean(fixture.tieId) && fixture.round === 99);
  if (isSingleLegKnockout && state.homeScore === state.awayScore) {
    resolvePenaltyShootout(state, clubs, players);
  } else {
    state.minute = 90;
    state.phase = 'fulltime';
  }
  return state;
}
