import { forkSeed, registerStreamState, rng } from './rng';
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
  advanceSim,
  beginKickoffRestart,
  createMatchSim,
  syncSimPlayers,
  type SimCtx
} from './matchSim';
import { buildTacticalExecutionLine } from './tacticsFeedback';
import { buildCommentaryContext, commentaryContextClause } from './commentaryContext';
import { buildMatchdayContext, postMatchReaction, stakesBanner } from './matchday';
import type { StandingsRow } from '../types/game';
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
      return t('全情点燃更衣室斗志，要求球员一开场就抢攻压迫', 'Fire up the dressing room and demand relentless pressing from the restart.');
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
  let r = rng() * total;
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
    // Regulation kickoff placement: EVERY player starts strictly inside their own half!
    // Map outfield formation x (typically 18..84) smoothly into own half [15..47.5] (home)
    // or [52.5..85] (away); GK stands near the goal line.
    let kickX: number;
    let kickY = clamp(baseY, 7, 61);
    if (sc.role === 'GK') {
      kickX = isHome ? 5.2 : 94.8;
      kickY = 34;
    } else {
      const ownNorm = clamp((sc.x - 16) / 68, 0, 1); // 0=deepest defender .. 1=striker
      kickX = isHome ? 16 + ownNorm * 31.5 : 84 - ownNorm * 31.5;
      // Push non-kicking-off side (away) strictly outside the 9.15m center circle
      if (!isHome) {
        const dCenter = Math.hypot(kickX - 50, kickY - 34);
        if (dCenter < 10.6) {
          const push = Math.sqrt(Math.max(0, 10.6 * 10.6 - (kickY - 34) * (kickY - 34)));
          kickX = Math.max(kickX, 50 + push);
        }
      } else {
        const dCenter = Math.hypot(kickX - 50, kickY - 34);
        if (dCenter < 10.6) {
          // Only central forward stands near the center spot for opening kickoff
          kickX = sc.role === 'FWD' && Math.abs(kickY - 34) < 10 ? 49.4 : Math.min(kickX, 47.8);
          if (sc.role === 'FWD' && Math.abs(kickY - 34) < 10) kickY = 34;
        }
      }
    }
    return {
      playerId: pid || `ghost_${club.id}_${idx}`,
      name: p?.name ?? t(`替补${idx + 1}`, `Sub ${idx + 1}`),
      number: p?.squadNumber ?? idx + 1,
      position: sc.role,
      detailedRole: sc.detailedRole,
      slotIndex: idx,
      isHome,
      x: clamp(kickX, 3.5, 96.5),
      y: clamp(kickY, 5, 63),
      z: 0,
      targetX: baseX,
      targetY: baseY,
      stamina: p ? clamp(p.fitness, 55, 100) : 85,
      pace: p?.attributes.pace ?? 11,
      acceleration: p?.attributes.acceleration ?? 11,
      agility: p?.attributes.agility ?? 11,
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
  const r = rng();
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
    const hotHome = underdogClubId ? underdogClubId === homeClub.id : rng() < 0.5;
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
  startInPreMatch = false,
  historyFixtures?: Fixture[],
  matchdayCtx?: {
    standings?: Record<string, StandingsRow>;
    relegationSpots?: number;
  }
): LiveMatchState {
  const homeClub = clubs[fixture.homeClubId];
  const awayClub = clubs[fixture.awayClubId];
  const homePlayers = createMatchPlayers(homeClub, players, true);
  const awayPlayers = createMatchPlayers(awayClub, players, false);

  const starterMid =
    homePlayers.find((p) => p.position === 'FWD') ?? homePlayers[9] ?? homePlayers[0];
  const matchTone = rollMatchTone(homeClub, awayClub);
  const squadIds = [
    ...Object.values(homeClub.tactics.lineup),
    ...homeClub.tactics.bench,
    ...Object.values(awayClub.tactics.lineup),
    ...awayClub.tactics.bench
  ];
  const commentaryContext = buildCommentaryContext(fixture, players, historyFixtures, squadIds);
  const kickoffBase = pickCommentary(
    'kickoff',
    commentaryKickoff(homeClub, awayClub, matchTone.label)
  );
  const h2h = commentaryContext.headToHead;
  // REQ-G2: stakes/referee/weather fixed from the real fixture, so the
  // pre-match ceremony describes this exact match (derby != routine).
  const matchday = buildMatchdayContext({
    fixture,
    homeClub,
    awayClub,
    standings: matchdayCtx?.standings,
    relegationSpots: matchdayCtx?.relegationSpots
  });
  const banner = stakesBanner(matchday, homeClub, awayClub);
  const kickoffText =
    (matchday.stakesLevel >= 2 ? `${banner.title}！${banner.subtitle} ` : '') +
    (h2h?.lastScore
      ? `${kickoffBase} ${t(
          `两队上一次交手战成 ${h2h.lastScore}，近 ${h2h.meetings} 次碰面主队 ${h2h.homeWins} 胜 ${h2h.draws} 平 ${h2h.awayWins} 负。`,
          `The last meeting finished ${h2h.lastScore}; across the last ${h2h.meetings} the hosts have ${h2h.homeWins} wins to ${h2h.awayWins} with ${h2h.draws} draws.`
        )}`
      : kickoffBase);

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
    matchday,
    commentaryContext,
    homeAerialWon: 0,
    awayAerialWon: 0,
    events: [
      {
        id: uid('evt'),
        minute: 0,
        type: 'kickoff',
        text: kickoffText,
        isHighlight: true
      }
    ]
  };
}

function addEvent(state: LiveMatchState, event: Omit<MatchEvent, 'id'>) {
  const clause = commentaryContextClause(state, event);
  state.events.unshift({
    id: uid('evt'),
    ...event,
    text: clause ? `${event.text} ${clause}` : event.text
  });
  if (state.events.length > 140) {
    state.events.length = 140;
  }
}

// ---------------------------------------------------------------------------
// Match commentary pools. Each pool returns bilingual variants for one event
// category; pickCommentary is the single random-selection entry point
// (category is reserved so same-match de-duplication can hook in here).
// ---------------------------------------------------------------------------
// v3.0 REQ-A2: shuffle-bag selection — a variant does not repeat within a
// category until the whole pool has been used, so the same line cannot
// appear seven times in one half.
const commentaryBags = new Map<string, number[]>();
// REQ-A3: bags are part of the seeded stream state, saved/restored with it.
registerStreamState('commentaryBags', {
  get: () => Object.fromEntries([...commentaryBags].map(([k, v]) => [k, [...v]])),
  set: (value) => {
    commentaryBags.clear();
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, number[]>)) {
        commentaryBags.set(k, [...v]);
      }
    }
  }
});
function pickCommentary(category: string, variants: string[]): string {
  if (variants.length === 0) return '';
  let bag = commentaryBags.get(category);
  if (!bag || bag.length === 0 || bag.some((i) => i >= variants.length)) {
    bag = variants.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    commentaryBags.set(category, bag);
  }
  const idx = bag.pop() ?? 0;
  return variants[idx] ?? variants[0] ?? '';
}

function commentaryKickoff(homeClub: Club, awayClub: Club, toneLabel: string): string[] {
  const zhHome = homeClub.name;
  const zhAway = awayClub.name;
  const enHome = displayClubName(homeClub, false);
  const enAway = displayClubName(awayClub, false);
  const zhStadium = homeClub.stadiumName;
  const enStadium = displayStadium(homeClub.stadiumName, getLanguage());
  return [
    t(
      `在${zhStadium}爆满球迷助威下，${zhHome} 迎战 ${zhAway}！今日比赛基调：${toneLabel}。`,
      `Under a packed crowd at ${enStadium}, ${enHome} take on ${enAway}! Match tone: ${toneLabel}.`
    ),
    t(
      `哨声响起，${zhHome} 与 ${zhAway} 的较量正式打响！看台上旗帜翻涌，气氛拉满。`,
      `We're under way! ${enHome} versus ${enAway}, and the stands are bouncing.`
    ),
    t(
      `${zhStadium}座无虚席，${zhHome} 主场迎战 ${zhAway}，双方首发已经就位！`,
      `A full house at ${enStadium} as ${enHome} host ${enAway}. Both line-ups are set!`
    ),
    t(
      `比赛开始！${zhHome} 对阵 ${zhAway}，今日基调是${toneLabel}，看看谁能先声夺人。`,
      `Kick-off! ${enHome} face ${enAway} — today's tone is ${toneLabel}. Who strikes first?`
    ),
    t(
      `球迷的歌声响彻${zhStadium}，${zhHome} 与 ${zhAway} 狭路相逢，一场硬仗在所难免。`,
      `Songs echo around ${enStadium} as ${enHome} and ${enAway} lock horns. A real battle awaits.`
    ),
    t(
      `${zhHome} 坐镇主场迎击 ${zhAway}，裁判一声哨响，90分钟的争夺就此展开！`,
      `${enHome} welcome ${enAway} to their home turf, and the referee gets us started!`
    )
  ];
}

function commentarySecondHalf(): string[] {
  return [
    t('下半场易边再战，比赛继续进行！', 'Second half underway!'),
    t('双方交换场地，下半场比赛开始！', 'The teams swap ends and the second half begins!'),
    t('中场休息结束，球员们重新回到场上，下半场打响！', 'Back out for the second half — here we go again!'),
    t('易边再战！看看中场调整会给比赛带来什么变化。', 'Second half is go! Let us see what the half-time tweaks bring.'),
    t('下半场哨声响起，45分钟的决战时刻到了。', 'The whistle blows for the second half. Forty-five decisive minutes ahead.'),
    t('球员们精神抖擞地回到草皮上，下半场的争夺正式开启！', 'The players stride back out and the second-half battle begins!')
  ];
}

function commentaryHalftime(
  homeClub: Club,
  awayClub: Club,
  homeScore: number,
  awayScore: number
): string[] {
  const zh = `${homeClub.name} ${homeScore} - ${awayScore} ${awayClub.name}`;
  const en = `${displayClubName(homeClub, false)} ${homeScore}–${awayScore} ${displayClubName(awayClub, false)}`;
  return [
    t(`上半场结束：${zh}。`, `Half-time: ${en}.`),
    t(`半场哨响，比分暂时定格在 ${zh}，双方回更衣室调整。`, `The half-time whistle goes at ${en}. Both sides head in to regroup.`),
    t(`45分钟战罢，${zh}。下半场鹿死谁手还未可知。`, `Forty-five minutes played: ${en}. All still to play for after the break.`),
    t(`上半场比赛结束，${zh}，球迷们期待下半场更精彩的对攻。`, `Half-time at ${en}, with the crowd hoping for more fireworks after the restart.`),
    t(`裁判吹响半场哨，${zh}，教练们要抓紧时间布置了。`, `Half-time: ${en}. The managers have fifteen minutes to get their messages across.`),
    t(`半场比分 ${zh}，悬念留到下半场揭晓。`, `It is ${en} at the break, and the suspense carries into the second half.`)
  ];
}

function commentaryFulltime(
  homeClub: Club,
  awayClub: Club,
  homeScore: number,
  awayScore: number
): string[] {
  const zh = `${homeClub.name} ${homeScore} - ${awayScore} ${awayClub.name}`;
  const en = `${displayClubName(homeClub, false)} ${homeScore}–${awayScore} ${displayClubName(awayClub, false)}`;
  return [
    t(`全场比赛结束！${zh}。`, `Full-time! ${en}.`),
    t(`终场哨响！最终比分 ${zh}，球员们向看台致谢。`, `There is the final whistle! It finishes ${en}, and the players applaud the fans.`),
    t(`90分钟激战落幕，${zh}，这就是本场比赛的最终结果。`, `Ninety minutes are up: ${en}. That is how it ends.`),
    t(`比赛结束！${zh}，双方拼尽全力，为球迷奉献了一场较量。`, `Full-time! ${en} after a hard-fought contest from both sides.`),
    t(`裁判吹响终场哨，${zh}定格在记分牌上。`, `The referee calls time with the scoreboard reading ${en}.`),
    t(`尘埃落定！${zh}，感谢双方带来的这场对决。`, `It is all over! ${en} — thanks to both teams for the contest.`)
  ];
}

function commentaryExtraTimeStart(): string[] {
  return [
    t('90分钟+补时战平！比赛进入30分钟加时赛！', 'All square after 90 minutes! We head into extra time!'),
    t('常规时间难分高下，加时赛来了！30分钟定胜负！', 'Nothing to split them in normal time — extra time it is!'),
    t('哨声再起，比赛被拖入加时，双方体能将迎来终极考验！', 'We go again in extra time, a true test of stamina for both sides!'),
    t('战平进入加时！谁能在30分钟里抓住机会，谁就能笑到最后。', 'Level after 90, so extra time will decide it. Who takes their chance?'),
    t('加时赛打响！看台上的球迷屏住呼吸，胜负悬于一线。', 'Extra time begins with the crowd holding its breath.'),
    t('90分钟未分胜负，比赛进入加时阶段，意志力将成为关键！', 'Deadlocked after 90 minutes — extra time now, where sheer willpower counts!')
  ];
}

function commentaryExtraTimeFulltime(
  homeClub: Club,
  awayClub: Club,
  homeScore: number,
  awayScore: number
): string[] {
  const zh = `${homeClub.name} ${homeScore} - ${awayScore} ${awayClub.name}`;
  const en = `${displayClubName(homeClub, false)} ${homeScore}–${awayScore} ${displayClubName(awayClub, false)}`;
  return [
    t(`加时赛结束！${zh}！`, `End of extra time! ${en}!`),
    t(`120分钟鏖战落幕，最终比分 ${zh}！`, `After 120 gruelling minutes, it finishes ${en}!`),
    t(`加时终场哨响，${zh}，球员们累得瘫倒在草皮上。`, `The extra-time whistle goes at ${en}, with players sinking to the turf.`),
    t(`漫长的加时赛终于结束，${zh}！`, `A marathon extra-time battle ends: ${en}!`),
    t(`裁判吹响终场哨，${zh}，这场拉锯战有了结果。`, `Full-time after extra time: ${en}. The war of attrition is settled.`),
    t(`加时战罢，${zh}定格，胜负已分！`, `Extra time is done and dusted at ${en}!`)
  ];
}

function commentaryPenaltiesResult(
  homeClub: Club,
  awayClub: Club,
  winnerClub: Club,
  homePens: number,
  awayPens: number
): string[] {
  const zh = `${homeClub.name} ${homePens} - ${awayPens} ${awayClub.name}`;
  const en = `${displayClubName(homeClub, false)} ${homePens}–${awayPens} ${displayClubName(awayClub, false)}`;
  return [
    t(
      `点球大战结束！${zh}，${winnerClub.name} 胜出！`,
      `Penalties over! ${en}. ${displayClubName(winnerClub, false)} win!`
    ),
    t(
      `十二码决战尘埃落定，${zh}，${winnerClub.name} 笑到最后！`,
      `The shootout is settled: ${en}, and ${displayClubName(winnerClub, false)} prevail!`
    ),
    t(
      `点球大战比分 ${zh}，${winnerClub.name} 在残酷的点球决胜中胜出！`,
      `It ends ${en} on penalties, with ${displayClubName(winnerClub, false)} holding their nerve!`
    ),
    t(
      `最后一罚落定！${zh}，${winnerClub.name} 赢下点球大战！`,
      `The final kick decides it! ${en} — ${displayClubName(winnerClub, false)} take the shootout!`
    ),
    t(
      `点球决胜结束，${zh}，${winnerClub.name} 球员冲向看台疯狂庆祝！`,
      `Penalties done: ${en}. ${displayClubName(winnerClub, false)} players sprint to the fans in celebration!`
    ),
    t(
      `残酷的点球大战分出胜负，${zh}，${winnerClub.name} 晋级！`,
      `The cruel lottery of penalties ends ${en}, and ${displayClubName(winnerClub, false)} go through!`
    )
  ];
}

function commentaryStoppage(minutes: number, isFirstHalf: boolean): string[] {
  const zhHalf = isFirstHalf ? '上半场' : '下半场';
  const enHalf = isFirstHalf ? 'first-half' : 'second-half';
  return [
    t(
      `⏱️ 第四官员举牌：${zhHalf}伤停补时 +${minutes} 分钟。`,
      `⏱️ Fourth official indicates +${minutes} min of ${enHalf} stoppage time.`
    ),
    t(
      `⏱️ 补时牌亮起，${zhHalf}将补时 ${minutes} 分钟。`,
      `⏱️ The board goes up: ${minutes} minutes added on in the ${enHalf}.`
    ),
    t(
      `⏱️ 场边举牌示意，${zhHalf}伤停补时 ${minutes} 分钟，比赛还没结束！`,
      `⏱️ ${minutes} minutes of ${enHalf} added time — this is not over yet!`
    ),
    t(
      `⏱️ 第四官员示意补时 +${minutes}，${zhHalf}最后的争夺开始了。`,
      `⏱️ +${minutes} on the board as the ${enHalf} enters its final stretch.`
    ),
    t(
      `⏱️ ${zhHalf}补时 ${minutes} 分钟，每一秒都可能改变走势！`,
      `⏱️ ${minutes} added minutes in the ${enHalf}, and every second could matter!`
    ),
    t(
      `⏱️ 补时牌显示 +${minutes} 分钟，${zhHalf}进入读秒阶段。`,
      `⏱️ The board shows +${minutes} as the ${enHalf} ticks towards its close.`
    )
  ];
}
function commentaryGoal(
  zhClub: string,
  zhScorer: string,
  zhAssist: string | undefined,
  enClub: string,
  enScorer: string,
  enAssist: string,
  homeScore: number,
  awayScore: number
): string[] {
  const zhScore = `[${homeScore}-${awayScore}]`;
  const enScore = `[${homeScore}–${awayScore}]`;
  const zhA = zhAssist ? `（助攻：${zhAssist}）` : '';
  const enA = enAssist ? ` (assist: ${enAssist})` : '';
  return [
    t(
      `⚽ 球进了！${zhClub} 破门！${zhScorer} 冷静推射得手${zhA}！${zhScore}`,
      `⚽ GOAL! ${enScorer} finishes coolly for ${enClub}${enA}! ${enScore}`
    ),
    t(
      `⚽ 进球了！${zhScorer} 抓住机会一击致命${zhA}，${zhClub} 攻破对方球门！${zhScore}`,
      `⚽ It's in! ${enScorer} pounces to score for ${enClub}${enA}! ${enScore}`
    ),
    t(
      `⚽ ${zhScorer} 射门得分${zhA}！看台瞬间沸腾，${zhClub} 球员抱作一团！${zhScore}`,
      `⚽ ${enScorer} scores${enA}! The crowd erupts as ${enClub} celebrate together! ${enScore}`
    ),
    t(
      `⚽ 破门！${zhClub} 的进攻收到回报，${zhScorer} 将球送入网窝${zhA}！${zhScore}`,
      `⚽ Breakthrough! ${enClub}'s pressure pays off as ${enScorer} finds the net${enA}! ${enScore}`
    ),
    t(
      `⚽ ${zhScorer} 冷静施射，皮球应声入网${zhA}！${zhClub} 改写比分！${zhScore}`,
      `⚽ ${enScorer} keeps his cool and slots it home${enA}! ${enClub} change the scoreline! ${enScore}`
    ),
    t(
      `⚽ 球进啦！${zhClub} 打出流畅配合，${zhScorer} 完成最后一击${zhA}！${zhScore}`,
      `⚽ Goal! A slick ${enClub} move is finished off by ${enScorer}${enA}! ${enScore}`
    ),
    t(
      `⚽ ${zhScorer} 门前把握住机会${zhA}，${zhClub} 取得进球，全队冲向角旗区庆祝！${zhScore}`,
      `⚽ ${enScorer} takes his chance in front of goal${enA} and ${enClub} race to the corner to celebrate! ${enScore}`
    ),
    t(
      `⚽ 应声入网！${zhScorer} 的射门让门将无可奈何${zhA}，${zhClub} 破门得分！${zhScore}`,
      `⚽ Into the net! ${enScorer}'s effort gives the keeper no chance${enA} — ${enClub} score! ${enScore}`
    )
  ];
}

function commentaryFastSimGoal(
  zhScorer: string,
  zhAssist: string | undefined,
  enScorer: string,
  enAssist: string
): string[] {
  const zhA = zhAssist ? `（助攻：${zhAssist}）` : '';
  const enA = enAssist ? ` (assist: ${enAssist})` : '';
  return [
    t(`⚽ ${zhScorer} 破门得分${zhA}`, `⚽ ${enScorer} scores!${enA}`),
    t(`⚽ 进球！${zhScorer} 抓住机会完成破门${zhA}`, `⚽ Goal! ${enScorer} takes his chance${enA}`),
    t(`⚽ ${zhScorer} 射门入网${zhA}，看台一片欢腾`, `⚽ ${enScorer} finds the net${enA} to spark celebrations`),
    t(`⚽ 破门！${zhScorer} 冷静施射得手${zhA}`, `⚽ ${enScorer} finishes coolly to score${enA}`),
    t(`⚽ ${zhScorer} 门前一击致命${zhA}`, `⚽ ${enScorer} strikes decisively in front of goal${enA}`),
    t(`⚽ 球进了！${zhScorer} 改写比分${zhA}`, `⚽ It's in! ${enScorer} changes the scoreline${enA}`),
    t(`⚽ ${zhScorer} 把握住机会攻破球门${zhA}`, `⚽ ${enScorer} seizes the opening and scores${enA}`),
    t(`⚽ 应声入网！${zhScorer} 完成破门${zhA}`, `⚽ Into the net! ${enScorer} gets the goal${enA}`)
  ];
}

function commentaryPenaltyScored(
  zhFouler: string,
  zhTaker: string,
  enFouler: string,
  enTaker: string,
  homeScore: number,
  awayScore: number
): string[] {
  const zhScore = `[${homeScore}-${awayScore}]`;
  const enScore = `[${homeScore}–${awayScore}]`;
  return [
    t(
      `🎯 点球命中！${zhFouler} 禁区内犯规送点，${zhTaker} 冷静一蹴而就！${zhScore}`,
      `🎯 Penalty scored! ${enFouler} concedes a spot-kick and ${enTaker} buries it! ${enScore}`
    ),
    t(
      `🎯 ${zhFouler} 在禁区内放倒对手送出点球，${zhTaker} 主罚稳稳命中！${zhScore}`,
      `🎯 ${enFouler} brings his man down in the box, and ${enTaker} converts from the spot! ${enScore}`
    ),
    t(
      `🎯 点球罚进！${zhTaker} 面对门将毫不脚软，将球送入死角！${zhScore}`,
      `🎯 Penalty converted! ${enTaker} shows no nerves and picks out the corner! ${enScore}`
    ),
    t(
      `🎯 ${zhFouler} 送点酿成大祸，${zhTaker} 十二码处一击命中！${zhScore}`,
      `🎯 ${enFouler}'s foul proves costly as ${enTaker} scores from twelve yards! ${enScore}`
    ),
    t(
      `🎯 主裁判指向点球点，${zhTaker} 助跑、射门，球进了！${zhScore}`,
      `🎯 The referee points to the spot and ${enTaker} makes no mistake! ${enScore}`
    ),
    t(
      `🎯 点球破门！${zhTaker} 骗过门将轻松得手，${zhFouler} 懊恼抱头。${zhScore}`,
      `🎯 Penalty scored! ${enTaker} sends the keeper the wrong way, leaving ${enFouler} with his head in his hands. ${enScore}`
    ),
    t(
      `🎯 ${zhTaker} 主罚点球命中！${zhFouler} 的禁区犯规付出了代价。${zhScore}`,
      `🎯 ${enTaker} scores the penalty! ${enFouler}'s foul in the area is punished. ${enScore}`
    ),
    t(
      `🎯 十二码稳稳罚进，${zhTaker} 顶住压力完成破门！${zhScore}`,
      `🎯 Ice-cool from the spot — ${enTaker} holds his nerve and scores! ${enScore}`
    )
  ];
}

function commentaryPenaltyMissed(
  zhTaker: string,
  zhGk: string,
  enTaker: string,
  enGk: string
): string[] {
  const zhKeeper = zhGk || '门将';
  const enKeeper = enGk || 'the keeper';
  return [
    t(
      `🧤 扑出点球！${zhTaker} 主罚十二码被门将 ${zhKeeper} 神勇判断方向拒之门外！`,
      `🧤 Penalty saved! ${enTaker}'s spot-kick is brilliantly denied by ${enKeeper}!`
    ),
    t(
      `🧤 ${zhKeeper} 扑出了点球！${zhTaker} 的射门被他飞身挡出，全场惊呼！`,
      `🧤 ${enKeeper} saves the penalty! He dives to keep out ${enTaker}'s effort!`
    ),
    t(
      `🧤 点球被扑！${zhTaker} 射向球门，${zhKeeper} 猜对方向将球拒之门外！`,
      `🧤 Penalty kept out! ${enKeeper} guesses right and denies ${enTaker}!`
    ),
    t(
      `🧤 神扑！${zhKeeper} 封出了 ${zhTaker} 的十二码射门，队友们冲上去拥抱他！`,
      `🧤 What a save! ${enKeeper} stops ${enTaker} from the spot and his teammates mob him!`
    ),
    t(
      `🧤 ${zhTaker} 的点球被 ${zhKeeper} 稳稳扑住，错失破门良机！`,
      `🧤 ${enTaker}'s penalty is held by ${enKeeper} — a golden chance goes begging!`
    ),
    t(
      `🧤 门将立功了！${zhKeeper} 判断准确，扑出了 ${zhTaker} 的点球！`,
      `🧤 The keeper is the hero! ${enKeeper} reads it perfectly and saves from ${enTaker}!`
    ),
    t(
      `🧤 点球不进！${zhKeeper} 飞身侧扑，将 ${zhTaker} 的射门挡出球门！`,
      `🧤 Penalty missed! ${enKeeper} flings himself across to turn away ${enTaker}'s kick!`
    ),
    t(
      `🧤 ${zhTaker} 十二码饮恨，${zhKeeper} 的神勇扑救保住了球门不失！`,
      `🧤 Agony for ${enTaker} from twelve yards as ${enKeeper}'s heroics keep the ball out!`
    )
  ];
}
function commentaryShotWide(zhName: string, enName: string): string[] {
  return [
    t(
      `${zhName} 在禁区前沿起脚攻门，皮球稍稍偏出立柱！`,
      `${enName} fires from the edge of the box—just wide of the post!`
    ),
    t(
      `${zhName} 起脚射门，皮球擦着立柱飞出底线，惊出门将一身冷汗！`,
      `${enName} shoots and the ball whistles past the post, with the keeper beaten!`
    ),
    t(
      `${zhName} 的攻门稍稍偏离目标，皮球滑门而过。`,
      `${enName}'s effort drifts just off target and slides past the goal.`
    ),
    t(
      `机会！${zhName} 射门打偏了，皮球飞出底线，他懊恼地抱住了头。`,
      `Chance! ${enName} puts it wide and holds his head in his hands.`
    ),
    t(
      `${zhName} 尝试一脚射门，可惜角度没有压住，皮球高出横梁。`,
      `${enName} has a go but cannot keep it down, sending it over the bar.`
    ),
    t(
      `${zhName} 射门偏出球门，进攻无功而返，门将开出球门球。`,
      `${enName} fires wide of the goal and the attack comes to nothing.`
    ),
    t(
      `就差一点！${zhName} 的射门贴着门柱外侧飞过，看台上一片惋惜声。`,
      `So close! ${enName}'s shot shaves the outside of the post to groans from the crowd.`
    ),
    t(
      `${zhName} 起脚打门，皮球偏离球门范围，防守方逃过一劫。`,
      `${enName} lets fly but misses the target, and the defence breathes again.`
    )
  ];
}

function commentaryShotSavedCorner(
  zhShooter: string,
  zhGk: string,
  enShooter: string,
  enGk: string
): string[] {
  const zhKeeper = zhGk || '门将';
  const enKeeper = enGk || 'The keeper';
  return [
    t(
      `🧤 ${zhShooter} 极具威胁的射门被门将 ${zhKeeper} 飞身扑出底线，赢得角球！`,
      `🧤 Great save! ${enKeeper} tips ${enShooter}'s strike behind for a corner!`
    ),
    t(
      `🧤 ${zhShooter} 射门角度刁钻，${zhKeeper} 指尖将球托出底线，角球！`,
      `🧤 ${enShooter} picks his spot, but ${enKeeper} gets fingertips to it and turns it behind. Corner!`
    ),
    t(
      `🧤 神扑！${zhKeeper} 飞身挡出 ${zhShooter} 的必进球，皮球出了底线。`,
      `🧤 What a stop! ${enKeeper} flies across to deny ${enShooter}, and it goes behind for a corner.`
    ),
    t(
      `🧤 ${zhShooter} 的攻门被 ${zhKeeper} 单掌托出横梁，进攻方获得角球机会。`,
      `🧤 ${enShooter}'s effort is tipped over the bar by ${enKeeper}. Corner to come.`
    ),
    t(
      `🧤 ${zhKeeper} 反应神速，扑出了 ${zhShooter} 的射门，角球继续施压！`,
      `🧤 Lightning reactions from ${enKeeper} to keep out ${enShooter}! The pressure continues with a corner.`
    ),
    t(
      `🧤 ${zhShooter} 射门势大力沉，${zhKeeper} 不敢怠慢将球扑出底线。`,
      `🧤 ${enShooter} unleashes a fierce strike and ${enKeeper} beats it behind for a corner.`
    ),
    t(
      `🧤 门将立功！${zhKeeper} 封堵了 ${zhShooter} 的射门，皮球滚出底线判角球。`,
      `🧤 The keeper to the rescue! ${enKeeper} blocks ${enShooter}'s shot behind for a corner.`
    ),
    t(
      `🧤 ${zhShooter} 的射门眼看就要入网，${zhKeeper} 舒展身体将球扑出！角球。`,
      `🧤 ${enShooter} looks certain to score until ${enKeeper} stretches to tip it away! Corner.`
    )
  ];
}

function commentaryShotSavedHeld(
  zhShooter: string,
  zhGk: string,
  enShooter: string,
  enGk: string
): string[] {
  const zhKeeper = zhGk || '门将';
  const enKeeper = enGk || 'the keeper';
  return [
    t(
      `${zhShooter} 禁区内抽射，${zhKeeper} 稳稳将球抱住。`,
      `${enShooter} shoots inside the box; ${enKeeper} gathers it comfortably.`
    ),
    t(
      `${zhShooter} 起脚攻门，角度太正，${zhKeeper} 将球没收。`,
      `${enShooter} shoots straight at ${enKeeper}, who holds on.`
    ),
    t(
      `${zhShooter} 的射门被 ${zhKeeper} 稳稳拿下，进攻就此终结。`,
      `${enShooter}'s effort is safely gathered by ${enKeeper} and the attack fizzles out.`
    ),
    t(
      `${zhShooter} 尝试射门，${zhKeeper} 站位极佳，轻松将球抱入怀中。`,
      `${enShooter} has a go, but ${enKeeper} is perfectly placed to collect it.`
    ),
    t(
      `${zhShooter} 射门力量十足，${zhKeeper} 还是稳稳把球抱住，没有脱手。`,
      `${enShooter} strikes it firmly, yet ${enKeeper} holds on without a spill.`
    ),
    t(
      `${zhShooter} 的攻门被 ${zhKeeper} 没收，门将示意队友压上。`,
      `${enShooter}'s shot is claimed by ${enKeeper}, who waves his team forward.`
    ),
    t(
      `${zhShooter} 起脚打门，皮球直奔 ${zhKeeper} 而去，被他稳稳抱住。`,
      `${enShooter} fires goalwards, but it is straight into the arms of ${enKeeper}.`
    ),
    t(
      `${zhShooter} 的射门未能考验到 ${zhKeeper}，门将轻松将球拿下。`,
      `${enShooter}'s effort does not trouble ${enKeeper}, who gathers with ease.`
    )
  ];
}

function commentaryWoodwork(zhName: string, enName: string): string[] {
  return [
    t(
      `💥 砰！${zhName} 起脚兜射重重砸在横梁与立柱交界处弹回，门将逃过一劫！`,
      `💥 Off the woodwork! ${enName}'s curling effort rattles the frame of the goal!`
    ),
    t(
      `💥 门柱救险！${zhName} 的射门击中立柱弹出，差之毫厘！`,
      `💥 Off the post! ${enName}'s shot crashes against the upright and bounces away!`
    ),
    t(
      `💥 横梁！${zhName} 的攻门重重砸在横梁上，皮球弹回场内！`,
      `💥 Crossbar! ${enName}'s effort smacks the bar and rebounds into play!`
    ),
    t(
      `💥 就差一点！${zhName} 射门击中门框，门将已经缴械投降了！`,
      `💥 So close! ${enName} hits the frame of the goal with the keeper beaten!`
    ),
    t(
      `💥 砰的一声，${zhName} 的射门被立柱拒之门外，看台一片惊呼！`,
      `💥 Bang! ${enName}'s strike cannons off the post to gasps from the crowd!`
    ),
    t(
      `💥 ${zhName} 的兜射划出美妙弧线，却被横梁无情挡出！`,
      `💥 ${enName}'s curler bends beautifully but comes back off the crossbar!`
    ),
    t(
      `💥 门框立功！${zhName} 的必进球砸在立柱上弹开，防守方大难不死！`,
      `💥 The woodwork to the rescue! ${enName}'s goal-bound shot hits the post and stays out!`
    ),
    t(
      `💥 ${zhName} 射门击中门柱，皮球弹回，错失破门良机！`,
      `💥 ${enName} rattles the post and the chance goes begging!`
    )
  ];
}

function commentaryOffsideVar(zhName: string, enName: string): string[] {
  return [
    t(
      `🚩 VAR 介入取消！${zhName} 虽然将球送入网窝，但慢镜显示启动瞬间越位半个身位，进球无效！`,
      `🚩 Disallowed by VAR! ${enName} finds the net, but replays show he was fractionally offside!`
    ),
    t(
      `🚩 进球被吹！VAR 回放确认 ${zhName} 启动时越位在先，裁判示意进球无效。`,
      `🚩 Goal ruled out! VAR confirms ${enName} was offside when the ball was played.`
    ),
    t(
      `🚩 ${zhName} 破门后边裁举旗，VAR 复核后维持越位判罚，进球取消！`,
      `🚩 ${enName} scores but the flag is up, and VAR upholds the offside call. No goal!`
    ),
    t(
      `🚩 庆祝戛然而止！VAR 显示 ${zhName} 越位了毫厘之间，进球被取消。`,
      `🚩 Celebrations cut short! VAR shows ${enName} offside by the finest of margins.`
    ),
    t(
      `🚩 VAR 划线结果出炉：${zhName} 位置越位，进球无效，比赛继续。`,
      `🚩 The VAR lines are drawn: ${enName} was offside, so the goal does not stand.`
    ),
    t(
      `🚩 ${zhName} 将球打进却高兴太早，VAR 判定越位在先，进球作废！`,
      `🚩 ${enName} thought he had scored, but VAR rules him offside. Chalked off!`
    ),
    t(
      `🚩 边裁旗帜举起，VAR 介入复核，${zhName} 的进球因越位被取消。`,
      `🚩 The assistant's flag goes up and VAR confirms it: ${enName}'s goal is disallowed for offside.`
    ),
    t(
      `🚩 毫厘之间！${zhName} 启动稍早，VAR 取消进球，防守方逃过一劫。`,
      `🚩 By a whisker! ${enName} set off a fraction early and VAR wipes out the goal.`
    )
  ];
}
function commentaryYellow(
  zhClubShort: string,
  zhName: string,
  enClubShort: string,
  enName: string
): string[] {
  return [
    t(
      `🟨 黄牌警告：${zhClubShort} 的 ${zhName} 战术拉拽领到黄牌。`,
      `🟨 Yellow card: ${enName} (${enClubShort}) is booked for a tactical foul.`
    ),
    t(
      `🟨 裁判掏出黄牌，${zhClubShort} 的 ${zhName} 因犯规被警告。`,
      `🟨 The referee reaches for his pocket and books ${enName} (${enClubShort}).`
    ),
    t(
      `🟨 ${zhName} 放铲迟到吃到黄牌，${zhClubShort} 接下来要小心了。`,
      `🟨 ${enName} (${enClubShort}) is late with the tackle and goes into the book.`
    ),
    t(
      `🟨 战术犯规！${zhClubShort} 的 ${zhName} 拉拽对手中断进攻，领到黄牌。`,
      `🟨 Tactical foul! ${enName} (${enClubShort}) hauls his man back and is cautioned.`
    ),
    t(
      `🟨 ${zhName} 的拼抢动作过大，裁判向 ${zhClubShort} 球员出示黄牌。`,
      `🟨 ${enName} (${enClubShort}) goes in too strongly and sees yellow.`
    ),
    t(
      `🟨 黄牌！${zhClubShort} 的 ${zhName} 被记名警告，身背黄牌踢球要收敛动作了。`,
      `🟨 Yellow card! ${enName} (${enClubShort}) is booked and will have to tread carefully now.`
    ),
    t(
      `🟨 裁判鸣哨示意犯规，并向 ${zhClubShort} 的 ${zhName} 出示黄牌。`,
      `🟨 The whistle goes and ${enName} (${enClubShort}) is shown a yellow card for the foul.`
    ),
    t(
      `🟨 ${zhName} 为阻止反击付出代价，${zhClubShort} 领到一张黄牌。`,
      `🟨 ${enName} (${enClubShort}) takes one for the team to stop the counter and is booked.`
    )
  ];
}

function commentaryRed(
  zhClubShort: string,
  zhName: string,
  enClubShort: string,
  enName: string
): string[] {
  return [
    t(
      `🟥 红牌罚下！${zhClubShort} 的 ${zhName} 鲁莽放铲被主裁判直接出示红牌，球队陷入10人应战！`,
      `🟥 RED CARD! ${enName} (${enClubShort}) is sent off for a reckless tackle—down to 10 men!`
    ),
    t(
      `🟥 红牌！${zhClubShort} 的 ${zhName} 被罚下场，球队不得不以少打多。`,
      `🟥 RED CARD! ${enName} (${enClubShort}) is dismissed, leaving his side a man down.`
    ),
    t(
      `🟥 裁判掏出红牌，${zhName} 黯然离场，${zhClubShort} 陷入人数劣势！`,
      `🟥 The referee shows red and ${enName} (${enClubShort}) trudges off. Numerical disadvantage now!`
    ),
    t(
      `🟥 ${zhClubShort} 遭重创！${zhName} 吃到红牌被罚下，教练在场边暴跳如雷。`,
      `🟥 Disaster for ${enClubShort}! ${enName} is sent off as the coach rages on the touchline.`
    ),
    t(
      `🟥 红牌罚下！${zhName} 的犯规动作过大，裁判毫不犹豫将其驱逐出场。`,
      `🟥 Sent off! ${enName} (${enClubShort}) pays for a rash challenge with a red card.`
    ),
    t(
      `🟥 ${zhName} 被红牌罚下，${zhClubShort} 只能少打一人，形势急转直下！`,
      `🟥 ${enName} (${enClubShort}) sees red, and the match tilts sharply against his team!`
    ),
    t(
      `🟥 裁判出示红牌！${zhClubShort} 的 ${zhName} 提前结束本场比赛。`,
      `🟥 Red card shown! ${enName} (${enClubShort}) has an early end to his match.`
    ),
    t(
      `🟥 驱逐出场！${zhName} 领到红牌，${zhClubShort} 球员围住裁判申诉无果。`,
      `🟥 Dismissed! ${enName} (${enClubShort}) is off despite his teammates' protests.`
    )
  ];
}

function commentaryInjury(zhName: string, enName: string): string[] {
  return [
    t(
      `🏥 意外伤情：${zhName} 在拼抢中动作痛苦疑似肌肉拉伤，体能骤降！`,
      `🏥 Injury concern: ${enName} pulls up in discomfort after a challenge!`
    ),
    t(
      `🏥 ${zhName} 倒地不起，队医匆忙进场查看，表情十分痛苦。`,
      `🏥 ${enName} stays down and the physio rushes on to treat him.`
    ),
    t(
      `🏥 不妙，${zhName} 捂着腿部示意不适，疑似肌肉出现问题。`,
      `🏥 Worrying signs as ${enName} clutches his leg, suggesting a muscle problem.`
    ),
    t(
      `🏥 ${zhName} 在一次拼抢后步履蹒跚，队医进场为他做简单处理。`,
      `🏥 ${enName} is limping after a challenge and receives treatment on the pitch.`
    ),
    t(
      `🏥 伤情警报：${zhName} 动作明显受限，教练在场边焦急观望。`,
      `🏥 Injury alert: ${enName} is moving gingerly as the coach watches on anxiously.`
    ),
    t(
      `🏥 ${zhName} 疑似拉伤肌肉，坚持回到场上但跑动明显吃力。`,
      `🏥 ${enName} appears to have tweaked a muscle and is struggling to run it off.`
    ),
    t(
      `🏥 拼抢后 ${zhName} 痛苦倒地，队友招手示意队医赶紧进场。`,
      `🏥 ${enName} goes down in pain after a duel and teammates wave the physio on.`
    ),
    t(
      `🏥 ${zhName} 身体出现不适，体能明显下滑，教练考虑是否换人。`,
      `🏥 ${enName} is clearly struggling physically, and the coach ponders a change.`
    )
  ];
}

function commentarySubstitution(
  zhIn: string,
  zhOut: string,
  enIn: string,
  enOut: string
): string[] {
  return [
    t(
      `换人调整：${zhIn} 替补登场，换下 ${zhOut}。`,
      `Substitution: ${enIn} comes on for ${enOut}.`
    ),
    t(
      `场边举起换人牌，${zhIn} 登场，${zhOut} 被换下休息。`,
      `The board goes up: ${enIn} replaces ${enOut}.`
    ),
    t(
      `教练做出调整，${zhIn} 替补出场，换下 ${zhOut}，为球队注入新鲜活力。`,
      `A change from the bench as ${enIn} comes on for ${enOut} to add fresh energy.`
    ),
    t(
      `${zhOut} 被换下，${zhIn} 跑入场内，比赛继续进行。`,
      `${enOut} makes way and ${enIn} jogs on as play resumes.`
    ),
    t(
      `换人！${zhIn} 上场接替 ${zhOut}，看看这次调整效果如何。`,
      `Substitution! ${enIn} takes over from ${enOut} — let us see if it pays off.`
    ),
    t(
      `${zhIn} 在场边热身完毕替补登场，${zhOut} 走向替补席与教练击掌。`,
      `${enIn} comes on after warming up, with ${enOut} applauded off to the bench.`
    ),
    t(
      `球队做出人员调整：${zhIn} 换下 ${zhOut}。`,
      `A personnel change: ${enIn} is on for ${enOut}.`
    ),
    t(
      `${zhOut} 的比赛到此结束，${zhIn} 替补登场接过重任。`,
      `${enOut}'s shift is over as ${enIn} enters the fray in his place.`
    )
  ];
}

function commentarySwapPositions(
  zhA: string,
  zhB: string,
  enA: string,
  enB: string
): string[] {
  return [
    t(
      `场上换位调整：${zhA} 与 ${zhB} 互换场上站位职责。`,
      `Tactical switch: ${enA} and ${enB} swap positions.`
    ),
    t(
      `教练场边指挥，${zhA} 与 ${zhB} 交换位置，试图改变进攻套路。`,
      `On the coach's instruction, ${enA} and ${enB} switch roles to vary the attack.`
    ),
    t(
      `${zhA} 和 ${zhB} 互换站位，球队阵型悄然发生变化。`,
      `${enA} and ${enB} trade positions as the shape subtly shifts.`
    ),
    t(
      `场上做出微调，${zhA} 与 ${zhB} 交换职责，寻找新的突破口。`,
      `A tweak on the pitch: ${enA} and ${enB} swap duties in search of a breakthrough.`
    ),
    t(
      `${zhB} 与 ${zhA} 换位，看看这次调整能否打乱对方防守部署。`,
      `${enB} and ${enA} switch places — can it unsettle the opposition defence?`
    ),
    t(
      `战术换位：${zhA} 移到 ${zhB} 的位置，两人互换角色继续比赛。`,
      `Tactical rotation: ${enA} moves into ${enB}'s spot as the pair exchange roles.`
    )
  ];
}

function commentaryTeamTalkEffect(sentiment: 'positive' | 'negative' | 'neutral'): string[] {
  if (sentiment === 'positive') {
    return [
      t('全队眼神坚毅，更衣室士气大振，斗志昂扬！', 'The squad look fired up and full of belief!'),
      t('球员们握拳怒吼，更衣室气氛被彻底点燃！', 'Fists pump around the dressing room — the fire is lit!'),
      t('全队士气高涨，个个摩拳擦掌，迫不及待要上场拼杀！', 'Morale surges as every player itches to get out there and fight!'),
      t('这番话说到了球员心坎里，更衣室斗志空前高涨！', 'The words hit home and belief courses through the squad!'),
      t('球员们眼中燃起火焰，纷纷点头，决心大干一场！', 'Eyes blaze around the room as the players nod in determination!'),
      t('更衣室群情激昂，全队上下拧成一股绳！', 'The dressing room is united and roaring with intent!')
    ];
  }
  if (sentiment === 'negative') {
    return [
      t('更衣室气氛略显凝重，数名主力神情紧绷、稍有抵触情绪。', 'The mood turns tense—several key players seem frustrated.'),
      t('几名球员低头不语，气氛有些尴尬，讲话效果适得其反。', 'Heads drop around the room; the talk has backfired somewhat.'),
      t('更衣室一片沉默，有球员明显对这番话不太买账。', 'Silence greets the talk, with some players clearly unconvinced.'),
      t('气氛骤然降温，球员们神情紧绷，士气受到打击。', 'The temperature drops as tension replaces belief.'),
      t('数名主力面露不悦，更衣室弥漫着抵触情绪。', 'Several key men look displeased as frustration simmers.'),
      t('讲话收效不佳，球员们带着压力走出更衣室。', 'The talk lands poorly and the squad head out under a cloud.')
    ];
  }
  return [
    t('球员们安静听完了你的部署，神情平静，保持专注备战。', 'The players listen calmly and remain focused on the task.'),
    t('更衣室波澜不惊，球员们点头领会，专注准备比赛。', 'A calm dressing room as the players take in the message and focus.'),
    t('球员们神情平静，既不亢奋也不低落，按部就班备战。', 'Neither fired up nor flat, the squad prepare in a businesslike mood.'),
    t('讲话平稳收尾，全队保持专注，等待哨声响起。', 'The talk ends steadily with the team focused and ready.'),
    t('更衣室气氛如常，球员们默默整理装备，蓄势待发。', 'Business as usual in the dressing room as players ready themselves.'),
    t('球员们安静领会战术部署，情绪平稳地走出更衣室。', 'The squad absorb the instructions quietly and head out composed.')
  ];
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
    pace: inPlayer.attributes.pace,
    acceleration: inPlayer.attributes.acceleration,
    agility: inPlayer.attributes.agility,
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

  // REQ-G2 touchline handover staging: fourth-official board, the pair
  // meet at halfway (renderers animate it in 2D and 3D).
  state.matchCue = {
    kind: 'sub',
    clubId,
    playerId: inPlayerId,
    inPlayerId,
    outPlayerId,
    x: 50,
    y: 2,
    minute: state.minute,
    startedAt: Date.now()
  };

  addEvent(state, {
    minute: state.minute,
    type: 'sub',
    clubId,
    playerId: inPlayerId,
    text: pickCommentary(
      'sub',
      commentarySubstitution(
        inPlayer.name,
        outMp.name,
        displayPlayerName(inPlayer),
        displayPlayerName(players[outMp.playerId] ?? outMp)
      )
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
    text: pickCommentary(
      'swap_positions',
      commentarySwapPositions(a.name, b.name, displayPlayerName(a), displayPlayerName(b))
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

  // Injured players come off first (REQ-G2), then tired legs.
  const candidatesOut = team
    .filter(
      (p) =>
        !p.redCard &&
        !p.subbedOut &&
        p.position !== 'GK' &&
        (p.injuredInMatch || p.stamina < 64)
    )
    .sort(
      (a, b) =>
        Number(b.injuredInMatch ?? false) - Number(a.injuredInMatch ?? false) ||
        a.stamina - b.stamina
    );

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
    if (rng() < homeProb) h++;
    if (rng() < awayProb) a++;
  }
  while (h === a) {
    if (rng() < homeProb) h++;
    if (rng() < awayProb) a++;
  }

  const winnerId = h > a ? state.homeClubId : state.awayClubId;
  const winnerClub = winnerId === state.homeClubId ? homeClub : awayClub;

  state.penaltiesResult = { home: h, away: a, winnerId };
  state.phase = 'fulltime';
  addEvent(state, {
    minute: state.minute,
    type: 'fulltime',
    clubId: winnerId,
    text: pickCommentary(
      'penalties_result',
      commentaryPenaltiesResult(homeClub, awayClub, winnerClub, h, a)
    ),
    isHighlight: true
  });
}

function ensureSim(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>
): SimCtx {
  if (!state.sim) {
    // REQ-A3: per-match seed forked from the world stream, so the same
    // world seed replays this match identically and different worlds differ.
    const seed = (forkSeed(state.fixtureId) ^ Math.floor(rng() * 4294967296)) >>> 0;
    state.simSeed = seed;
    state.sim = createMatchSim(state, players, seed);
    if (state.minute === 0 && state.phase === 'first_half') {
      beginKickoffRestart({ state, clubs, players, sim: state.sim }, 'home');
    }
  }
  syncSimPlayers(state.sim, state, players);
  return { state, clubs, players, sim: state.sim };
}

/**
 * Live match driver (v3 rebuild): advances the continuous 20 Hz simulation
 * by `dtVisual` visual seconds (default = one match minute, for headless /
 * quick-sim callers). Phase transitions, stamina and AI subs stay here.
 */
export function stepLiveMatch(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  fixture: Fixture,
  userClubId?: string,
  managerAttrs?: { tactical?: number; fitnessCoaching?: number },
  dtVisual = 4 / 3
): void {
  if (state.phase === 'fulltime' || state.phase === 'halftime' || state.phase === 'pre_match' || state.phase === 'penalties') {
    return;
  }
  const homeClub = clubs[state.homeClubId];
  const awayClub = clubs[state.awayClubId];
  const ctx = ensureSim(state, clubs, players);
  const shout = state.phase === 'second_half' || state.phase === 'extra_time'
    ? state.userHalftimeShout ?? state.userPreMatchShout
    : state.userPreMatchShout;
  const userSide = userClubId === state.homeClubId ? 'home' : userClubId === state.awayClubId ? 'away' : null;
  // Small home edge (REQ-F6 calibration: home win% was level with away).
  ctx.sim.buff = { home: { attack: 0.045, defense: 0.045 }, away: { attack: 0, defense: 0 } };
  if (shout && userSide) {
    ctx.sim.buff[userSide] = {
      attack: ctx.sim.buff[userSide].attack + shout.attackBuff,
      defense: ctx.sim.buff[userSide].defense + shout.defenseBuff
    };
  }
  const h1Stop = state.stoppageMinutes?.firstHalf ?? 2;
  const h2Stop = state.stoppageMinutes?.secondHalf ?? 3;
  let remaining = dtVisual;
  while (remaining > 0.0001) {
    const chunk = Math.min(remaining, 0.25);
    const prevMinute = state.minute;
    advanceSim(ctx, chunk);
    remaining -= chunk;
    if (state.minute !== prevMinute) {
      drainStaminaMinute(state, clubs, players, userClubId, managerAttrs);
      if (state.minute === 60 || state.minute === 73 || state.minute === 83) {
        if (homeClub.id !== userClubId) maybeAISubstitute(state, homeClub, players);
        if (awayClub.id !== userClubId) maybeAISubstitute(state, awayClub, players);
        syncSimPlayers(ctx.sim, state, players);
      }
    }
    const clock = ctx.sim.clockMin;
    if (state.phase === 'first_half' && clock >= 45 + h1Stop) {
      state.phase = 'halftime';
      addEvent(state, {
        minute: state.minute,
        type: 'halftime',
        text: pickCommentary('halftime', commentaryHalftime(homeClub, awayClub, state.homeScore, state.awayScore)),
        isHighlight: true
      });
      return;
    }
    if (state.phase === 'second_half' && clock >= 90 + h2Stop) {
      const canGoExtraTime = fixture.competitionType === 'cup' || (Boolean(fixture.tieId) && fixture.round === 99);
      if (canGoExtraTime && state.homeScore === state.awayScore) {
        state.phase = 'extra_time';
        addEvent(state, {
          minute: state.minute,
          type: 'kickoff',
          text: pickCommentary('extra_time_start', commentaryExtraTimeStart()),
          isHighlight: true
        });
        beginKickoffRestart(ctx, 'home');
      } else {
        state.phase = 'fulltime';
        addEvent(state, {
          minute: state.minute,
          type: 'fulltime',
          text: pickCommentary('fulltime', commentaryFulltime(homeClub, awayClub, state.homeScore, state.awayScore)),
          isHighlight: true
        });
        appendPostMatchReaction(state, homeClub, awayClub);
      }
      return;
    }
    if (state.phase === 'extra_time' && clock >= 120 + h2Stop) {
      if (state.homeScore === state.awayScore) {
        state.phase = 'penalties';
        resolvePenaltyShootout(state, clubs, players);
      } else {
        state.phase = 'fulltime';
        addEvent(state, {
          minute: state.minute,
          type: 'fulltime',
          text: pickCommentary('extra_time_fulltime', commentaryExtraTimeFulltime(homeClub, awayClub, state.homeScore, state.awayScore)),
          isHighlight: true
        });
        appendPostMatchReaction(state, homeClub, awayClub);
      }
      return;
    }
  }
}

/** REQ-G2: stakes-scaled post-match reaction lines in the commentary. */
function appendPostMatchReaction(state: LiveMatchState, homeClub: Club, awayClub: Club) {
  if (!state.matchday || state.matchday.stakesLevel < 2) return;
  for (const line of postMatchReaction(
    state.matchday,
    homeClub,
    awayClub,
    state.homeScore,
    state.awayScore
  )) {
    addEvent(state, {
      minute: state.minute,
      type: 'fulltime',
      text: line,
      isHighlight: true
    });
  }
}

function drainStaminaMinute(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  userClubId?: string,
  managerAttrs?: { tactical?: number; fitnessCoaching?: number }
) {
  const drainTeam = (team: MatchPlayerState[], club: Club) => {
    const tempoMult = club.tactics.tempo === 'fast' ? 1.25 : club.tactics.tempo === 'slow' ? 0.8 : 1.0;
    const pressMult = club.tactics.pressing === 'high' ? 1.28 : club.tactics.pressing === 'low' ? 0.8 : 1.0;
    const fitnessCoachBonus = club.id === userClubId
      ? 1 - clamp(((managerAttrs?.fitnessCoaching ?? 10) - 10) * 0.015, -0.1, 0.18)
      : 1.0;
    for (const mp of team) {
      if (mp.redCard || mp.subbedOut) continue;
      const stamAttr = getAttr(players[mp.playerId], 'stamina', 11);
      const gkFactor = mp.position === 'GK' ? 0.22 : 1.0;
      const drain = clamp((0.54 - stamAttr * 0.017) * tempoMult * pressMult * gkFactor * fitnessCoachBonus, 0.08, 0.74);
      mp.stamina = clamp(mp.stamina - drain, 15, 100);
    }
  };
  drainTeam(state.homePlayers, clubs[state.homeClubId]);
  drainTeam(state.awayPlayers, clubs[state.awayClubId]);
}

/** Legacy 3-ticks-per-minute engine, retained only as reference; not used. */
export function stepLiveMatchLegacy(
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
        text: pickCommentary('stoppage_first', commentaryStoppage(h1Stop, true))
      });
    }

    if (state.phase === 'first_half' && state.minute >= 45 + h1Stop) {
      state.phase = 'halftime';
      addEvent(state, {
        minute: state.minute,
        type: 'halftime',
        text: pickCommentary(
          'halftime',
          commentaryHalftime(homeClub, awayClub, state.homeScore, state.awayScore)
        ),
        isHighlight: true
      });
      return;
    }

    if (state.phase === 'second_half' && state.minute === 90 && h2Stop > 0) {
      addEvent(state, {
        minute: 90,
        type: 'shot_saved',
        text: pickCommentary('stoppage_second', commentaryStoppage(h2Stop, false))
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
          text: pickCommentary('extra_time_start', commentaryExtraTimeStart()),
          isHighlight: true
        });
        return;
      }
      state.phase = 'fulltime';
      addEvent(state, {
        minute: state.minute,
        type: 'fulltime',
        text: pickCommentary(
          'fulltime',
          commentaryFulltime(homeClub, awayClub, state.homeScore, state.awayScore)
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
          text: pickCommentary(
            'extra_time_fulltime',
            commentaryExtraTimeFulltime(homeClub, awayClub, state.homeScore, state.awayScore)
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
          text: pickCommentary(
            'goal',
            commentaryGoal(
              gd.atkClubName,
              gd.scorerName,
              gd.assisterName,
              gdClubEn,
              gdScorerEn,
              gdAssistEn,
              state.homeScore,
              state.awayScore
            )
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
    if (rng() < stealProb) {
      const atkGoalDist = isHomeAtk ? 100 - carrier.x : carrier.x;
      // Box foul -> rare Penalty Kick event!
      const boxFoulBase = oppMark?.tackleHard ? 0.044 : 0.032;
      if (atkGoalDist < 15 && rng() < boxFoulBase) {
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
        if (rng() < penProb) {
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
            text: pickCommentary(
              'penalty_scored',
              commentaryPenaltyScored(
                nearestDef.mp.name,
                taker.name,
                displayPlayerName(defPlayer ?? nearestDef.mp),
                displayPlayerName(players[taker.playerId] ?? taker),
                state.homeScore,
                state.awayScore
              )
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
            text: pickCommentary(
              'penalty_missed',
              commentaryPenaltyMissed(
                taker.name,
                gk?.name ?? '',
                displayPlayerName(players[taker.playerId] ?? taker),
                displayPlayerName(players[gk?.playerId ?? ''] ?? gk)
              )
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

      if (rng() < (defClub.tactics.pressing === 'high' ? 0.11 : 0.065)) {
        if (isHomeAtk) state.awayFouls += 1;
        else state.homeFouls += 1;
        state.shotCooldownTicks = Math.max(state.shotCooldownTicks ?? 0, 3);

        // Occasional graded matchday knock/injury (low realistic incidence)
        if (rng() < 0.011 && carrier.position !== 'GK') {
          carrier.injuredInMatch = true;
          state.lastEventFlash = { type: 'card', timestamp: Date.now(), clubId: atkClub.id };
          addEvent(state, {
            minute: state.minute,
            type: 'injury',
            clubId: atkClub.id,
            playerId: carrier.playerId,
            text: pickCommentary(
              'injury',
              commentaryInjury(carrier.name, displayPlayerName(carrierPlayer ?? carrier))
            ),
            isHighlight: true
          });
          carrier.stamina = clamp(carrier.stamina - 28, 18, 100);
        }

        if (rng() < 0.16) {
          if (nearestDef.mp.yellowCard || rng() < 0.03) {
            nearestDef.mp.redCard = true;
            nearestDef.mp.rating = clamp(nearestDef.mp.rating - 1.1, 4, 10);
            state.lastEventFlash = { type: 'card', timestamp: Date.now(), clubId: defClub.id };
            addEvent(state, {
              minute: state.minute,
              type: 'red',
              clubId: defClub.id,
              playerId: nearestDef.mp.playerId,
              text: pickCommentary(
                'red',
                commentaryRed(
                  defClub.shortName,
                  nearestDef.mp.name,
                  displayClubName(defClub, true),
                  displayPlayerName(defPlayer ?? nearestDef.mp)
                )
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
              text: pickCommentary(
                'yellow',
                commentaryYellow(
                  defClub.shortName,
                  nearestDef.mp.name,
                  displayClubName(defClub, true),
                  displayPlayerName(defPlayer ?? nearestDef.mp)
                )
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
    (atkClub.tactics.width === 'wide' || rng() < 0.35) &&
    (state.shotCooldownTicks ?? 0) <= 0;

  if (inFlankCrossZone && rng() < 0.34) {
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
      if (rng() < winHeaderProb) {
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

  if (inShootingRange && rng() < shootChance) {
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
    if (rng() < 0.05) {
      state.lastEventFlash = { type: 'woodwork', timestamp: Date.now(), clubId: atkClub.id };
      addEvent(state, {
        minute: state.minute,
        type: 'woodwork',
        clubId: atkClub.id,
        playerId: carrier.playerId,
        text: pickCommentary(
          'woodwork',
          commentaryWoodwork(carrier.name, displayPlayerName(carrierPlayer ?? carrier))
        ),
        isHighlight: true
      });
      state.possessionSide = isHomeAtk ? 'away' : 'home';
      state.ballCarrierId = gk?.playerId ?? null;
      return;
    }

    // Realistic shot on-target (~45%)
    const onTargetProb = clamp(0.43 + (finishSkill - 10) * 0.016 - anglePenalty, 0.34, 0.6);
    const isOnTarget = rng() < onTargetProb;

    if (!isOnTarget) {
      addEvent(state, {
        minute: state.minute,
        type: 'shot_wide',
        clubId: atkClub.id,
        playerId: carrier.playerId,
        text: pickCommentary(
          'shot_wide',
          commentaryShotWide(carrier.name, displayPlayerName(carrierPlayer ?? carrier))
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
    if (rng() < goalProb) {
      // Random Football Drama #2: VAR Offside Disallowed (~8%)
      if (rng() < 0.08) {
        addEvent(state, {
          minute: state.minute,
          type: 'offside',
          clubId: atkClub.id,
          playerId: carrier.playerId,
          text: pickCommentary(
            'offside',
            commentaryOffsideVar(carrier.name, displayPlayerName(carrierPlayer ?? carrier))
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
      const creditedAssister = assister && rng() < 0.76 ? assister : undefined;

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
        isLofted: rng() < 0.35,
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
      const isCorner = rng() < 0.42;
      if (isCorner) {
        if (isHomeAtk) state.homeCorners += 1;
        else state.awayCorners += 1;
        addEvent(state, {
          minute: state.minute,
          type: 'shot_saved',
          clubId: atkClub.id,
          playerId: carrier.playerId,
          text: pickCommentary(
            'shot_saved_corner',
            commentaryShotSavedCorner(
              carrier.name,
              gk?.name ?? '',
              displayPlayerName(carrierPlayer ?? carrier),
              displayPlayerName(gkPlayer ?? gk)
            )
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
          toY: rng() < 0.5 ? 6 : 62,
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
          text: pickCommentary(
            'shot_saved_held',
            commentaryShotSavedHeld(
              carrier.name,
              gk?.name ?? '门将',
              displayPlayerName(carrierPlayer ?? carrier),
              displayPlayerName(gkPlayer ?? gk)
            )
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
  if (rng() < passTendency) {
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

      const isPassSuccess = rng() < successProb;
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

export function kickoffPreMatch(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player> = {}
): void {
  if (state.phase !== 'pre_match') return;
  state.phase = 'first_half';
  state.possessionSide = 'home';
  const ctx = ensureSim(state, clubs, players);
  ctx.sim.clockMin = 0;
  beginKickoffRestart(ctx, 'home');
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
  const r = rng();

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
      effectText: pickCommentary('team_talk_positive', commentaryTeamTalkEffect('positive'))
    };
  } else if (r < posProb + negProb) {
    outcome = {
      shoutId,
      label,
      sentiment: 'negative',
      attackBuff: -0.07,
      defenseBuff: -0.06,
      moraleMatchMod: -10,
      effectText: pickCommentary('team_talk_negative', commentaryTeamTalkEffect('negative'))
    };
  } else {
    outcome = {
      shoutId,
      label,
      sentiment: 'neutral',
      attackBuff: 0,
      defenseBuff: 0,
      moraleMatchMod: 0,
      effectText: pickCommentary('team_talk_neutral', commentaryTeamTalkEffect('neutral'))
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

export function resumeSecondHalf(
  state: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player> = {}
): void {
  if (state.phase !== 'halftime') return;
  state.phase = 'second_half';
  state.minute = 45;
  state.tickInMinute = 0;
  state.possessionSide = 'away';
  const ctx = ensureSim(state, clubs, players);
  ctx.sim.clockMin = 45;
  beginKickoffRestart(ctx, 'away');
  addEvent(state, {
    minute: 45,
    type: 'kickoff',
    text: pickCommentary('second_half', commentarySecondHalf()),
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
 * THE single source of truth for Player of the Match: the highest-rated
 * player across BOTH teams (ties broken by goals, assists, then fewer
 * cards, then playerId for determinism). The match report, the board
 * briefing, the ledger and the motmCount bookkeeping must all quote
 * this pick — picking "best of the user team" for one surface and
 * "best of the match" for another produced two different winners for
 * the same game in the news feed.
 */
export function pickMatchMvp(match: LiveMatchState): MatchPlayerState | undefined {
  return [...match.homePlayers, ...match.awayPlayers].sort(
    (a, b) =>
      b.rating - a.rating ||
      b.goals - a.goals ||
      b.assists - a.assists ||
      Number(a.redCard) - Number(b.redCard) ||
      Number(a.yellowCard) - Number(b.yellowCard) ||
      a.playerId.localeCompare(b.playerId)
  )[0];
}

/**
 * Build structured visual analytics & phase narrative report from any completed match.
 */
export function buildMatchReportData(
  match: LiveMatchState,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  userClubId?: string
): MatchReportData {
  const homeClub = clubs[match.homeClubId];
  const awayClub = clubs[match.awayClubId];
  const totalPoss = Math.max(1, match.homePossessionTicks + match.awayPossessionTicks);
  const homePoss = Math.round((match.homePossessionTicks / totalPoss) * 100);

  const mvp = pickMatchMvp(match);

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
  const winnerClub =
    match.homeScore > match.awayScore
      ? homeClub
      : match.awayScore > match.homeScore
        ? awayClub
        : null;
  const winnerName = winnerClub?.name ?? null;
  const winnerNameEn = winnerClub ? displayClubName(winnerClub, false) : '';

  // The headline/body already carry the score; the narrative's job is
  // to characterise the game from its numbers, not to restate the
  // result three ways ("双方战平。双方均无进球。双方 0-0 战平").
  const totalXg = match.homeXG + match.awayXG;
  const totalShots = match.homeShots + match.awayShots;
  const winnerXg = winnerClub === homeClub ? match.homeXG : match.awayXG;
  const loserXg = winnerClub === homeClub ? match.awayXG : match.homeXG;
  const character = (() => {
    if (!winnerClub && match.homeScore === 0) {
      return totalXg < 1.6
        ? t('一场机会寥寥的闷平，两队都没能真正撕开对方防线', 'A goalless stalemate short on clear chances; neither side truly opened the other up')
        : t('互交白卷，但场面并不沉闷，只是临门一脚都差了些火候', 'Goalless, but not for want of trying — the finishing let both sides down');
    }
    if (!winnerClub) {
      return Math.abs(match.homeXG - match.awayXG) < 0.35
        ? t('一场势均力敌的平局，数据上谁也没占到便宜', 'An even draw; the numbers gave neither side an edge')
        : t(
            `${match.homeXG > match.awayXG ? homeClub.shortName : awayClub.shortName} 创造的机会更多，却没能把优势变成胜势`,
            `${displayClubName(match.homeXG > match.awayXG ? homeClub : awayClub, true)} created the better chances but could not turn them into a win`
          );
    }
    if (winnerXg + 0.4 < loserXg) {
      return t(
        `${winnerName} 赢在效率：机会不如对手，把握住了关键的几次`,
        `${winnerNameEn} won on efficiency, taking their moments while creating less than the opposition`
      );
    }
    if (Math.abs(match.homeScore - match.awayScore) >= 3) {
      return t(`${winnerName} 赢得干脆，场面和比分一样一边倒`, `An emphatic win for ${winnerNameEn}; the performance matched the scoreline`);
    }
    return totalShots >= 26
      ? t('一场开放的对攻战，胜负就差在把握机会的那一下', 'An open, end-to-end game settled by who took their chances')
      : t(`${winnerName} 的胜利并不轻松，比赛大部分时间咬得很紧`, `${winnerNameEn} were made to work for it in a tight contest`);
  })();
  narrativeSummary.push(
    t(
      `${character}。${homeClub.shortName} 控球率 ${homePoss}%，${awayClub.shortName} ${100 - homePoss}%；射门 ${match.homeShots}-${match.awayShots}、射正 ${match.homeShotsOnTarget}-${match.awayShotsOnTarget}，预期进球 ${match.homeXG.toFixed(2)} 比 ${match.awayXG.toFixed(2)}。`,
      `${character}. ${displayClubName(homeClub, true)} had ${homePoss}% possession to ${displayClubName(awayClub, true)}'s ${100 - homePoss}%; shots ${match.homeShots}-${match.awayShots} (${match.homeShotsOnTarget}-${match.awayShotsOnTarget} on target), xG ${match.homeXG.toFixed(2)} to ${match.awayXG.toFixed(2)}.`
    )
  );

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

  const keyTurn = timeline.find((tItem) => tItem.type === 'red' || tItem.type === 'penalty_scored');
  if (keyTurn) {
    narrativeSummary.push(
      t(
        `第 ${keyTurn.minute} 分钟：${keyTurn.text}`,
        `${keyTurn.minute}': ${keyTurn.text}`
      )
    );
  }

  const mvpDisplayName = mvp ? displayPlayerName(players[mvp.playerId] ?? mvp) : undefined;
  if (mvp) {
    narrativeSummary.push(
      t(
        `${mvp.name} 当选全场最佳（评分 ${mvp.rating.toFixed(1)}）${
          mvp.goals > 0 ? `（贡献 ${mvp.goals} 球）` : ''
        }。`,
        `${mvpDisplayName} was Player of the Match (${mvp.rating.toFixed(1)})${
          mvp.goals > 0 ? ` (${mvp.goals} ${mvp.goals === 1 ? 'goal' : 'goals'})` : ''
        }.`
      )
    );
  }

  // REQ-D4: post-match analysis quotes this match's tactical execution.
  const tacticalClubId =
    userClubId && (userClubId === match.homeClubId || userClubId === match.awayClubId)
      ? userClubId
      : match.homeClubId;
  const tacticalExecutionLine = buildTacticalExecutionLine(match, clubs, tacticalClubId);
  narrativeSummary.push(tacticalExecutionLine);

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
    tacticalExecutionLine,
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
  managerAttrs?: { tactical?: number; fitnessCoaching?: number },
  historyFixtures?: Fixture[]
): LiveMatchState {
  const state = createLiveMatch(fixture, clubs, players, false, historyFixtures);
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
      p *= rng();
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
        assisters.length > 0 && rng() < 0.76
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
        text: pickCommentary(
          'fast_sim_goal',
          commentaryFastSimGoal(
            scorer.name,
            assister?.name,
            displayPlayerName(players[scorer.playerId] ?? scorer),
            assister ? displayPlayerName(players[assister.playerId] ?? assister) : ''
          )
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
      mp.tacklesWon = rng() < 0.55 ? Math.floor(randFloat(1, 4)) : 0;
      if (mp.shots === 0 && rng() < 0.4) mp.shots = 1;
    }
    const baseR = 6.3 + randFloat(-0.4, 0.9);
    const arrowDelta = p ? (getConditionArrowMeta(p.conditionArrow).perfMult - 1) * 2.5 : 0;
    const roleFitPenalty = p ? (getDetailedRoleFit(p, mp.detailedRole) - 1) * 1.4 : 0;
    mp.rating = clamp(
      Number(((mp.rating + baseR) / 2 + arrowDelta + roleFitPenalty).toFixed(1)),
      4.8,
      9.8
    );
    if (rng() < 0.08) mp.yellowCard = true;
    const fatigueRisk = p && p.fitness < 72 ? 0.0065 : 0.0022;
    const proneFactor = ((p?.injuryProneness ?? 8) / 10);
    if (mp.position !== 'GK' && rng() < fatigueRisk * proneFactor) {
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
