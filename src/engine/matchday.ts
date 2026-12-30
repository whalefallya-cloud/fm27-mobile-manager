/**
 * REQ-G2 matchday ceremony & stakes layering + REQ-G4 signature tendencies.
 *
 * Everything here is derived deterministically from the real fixture
 * (clubs, competition, standings, lineups), so the pre-match briefing —
 * stakes banner, referee, weather, key matchups, head-to-head — always
 * describes the match that is actually about to be played. A routine
 * league game and a derby must feel different from the first screen.
 */
import { displayClubName, displayPlayerName, t } from '../i18n';
import type {
  Club,
  Fixture,
  LiveMatchState,
  Player,
  StandingsRow
} from '../types/game';
import { areArchRivals } from './rivalryAndAgentEngine';

export type StakesKind = NonNullable<LiveMatchState['matchday']>['stakesKind'];
export type WeatherKind = NonNullable<LiveMatchState['matchday']>['weatherKind'];
export type RefereeStrictness = NonNullable<LiveMatchState['matchday']>['refereeStrictness'];

export interface MatchdayContext {
  stakesKind: StakesKind;
  stakesLevel: number; // 0 routine .. 3 derby/final/relegation decider
  refereeName: string;
  refereeStrictness: RefereeStrictness;
  weatherKind: WeatherKind;
  weatherTempC: number;
  windKph: number;
}

/** Stable string hash (FNV-1a) — same fixture, same referee & weather. */
export function fixtureHash(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const REFEREE_POOL: [string, string][] = [
  ['迈克尔·奥利弗', 'Michael Oliver'],
  ['安东尼·泰勒', 'Anthony Taylor'],
  ['克莱芒·蒂尔潘', 'Clément Turpin'],
  ['丹尼·马克列', 'Danny Makkelie'],
  ['西蒙·马齐尼亚克', 'Szymon Marciniak'],
  ['伊斯特万·科瓦奇', 'István Kovács'],
  ['费利克斯·茨瓦尔', 'Felix Zwayer'],
  ['赫苏斯·希尔·曼萨诺', 'Jesús Gil Manzano'],
  ['达尼埃莱·奥尔萨托', 'Daniele Orsato'],
  ['斯拉夫科·温契奇', 'Slavko Vinčić'],
  ['弗朗索瓦·勒泰西耶', 'François Letexier'],
  ['桑德罗·舍雷尔', 'Sandro Schärer']
];

function isFinalFixture(fixture: Fixture): boolean {
  if (fixture.round === 99 && fixture.tieId) return true;
  const name = fixture.competitionName;
  if (/半决赛|1\/4决赛|四分之一/.test(name)) return false;
  if (/决赛/.test(name)) return true;
  if (/\bSemi-?Final\b|\bQuarter-?Final\b/i.test(name)) return false;
  return /\bFinal\b/i.test(name);
}

export interface StakesInput {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  /** League table rows for this competition, when available. */
  standings?: Record<string, StandingsRow>;
  relegationSpots?: number;
}

/**
 * Classify how much this match matters. Derby (arch-rivals or same city),
 * cup/European final and late-season relegation battles sit at the top;
 * title-race and European nights in the middle; routine league at 0.
 */
export function classifyStakes(input: StakesInput): { kind: StakesKind; level: number } {
  const { fixture, homeClub, awayClub } = input;
  if (fixture.competitionType === 'friendly') return { kind: 'friendly', level: 0 };
  if (isFinalFixture(fixture)) return { kind: 'final', level: 3 };

  const archRivals = areArchRivals({}, homeClub.id, awayClub.id);
  const sameCity = homeClub.city && homeClub.city === awayClub.city;
  if (archRivals) return { kind: 'derby', level: 3 };
  if (sameCity) return { kind: 'derby', level: 2 };

  if (fixture.competitionType === 'league' && input.standings) {
    const rows = Object.values(input.standings).sort(
      (a, b) =>
        b.points - a.points ||
        b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst)
    );
    const n = rows.length;
    const homeRow = input.standings[homeClub.id];
    const awayRow = input.standings[awayClub.id];
    if (n >= 10 && homeRow && awayRow) {
      const played = Math.max(homeRow.played, awayRow.played);
      const totalRounds = (n - 1) * 2;
      const remaining = totalRounds - played;
      const dropSpots = input.relegationSpots ?? 3;
      const safetyLine = rows[n - dropSpots - 1];
      const rankOf = (id: string) => rows.findIndex((r) => r.clubId === id) + 1;
      const homeRank = rankOf(homeClub.id);
      const awayRank = rankOf(awayClub.id);
      // Relegation battle: late season, at least one side in/near the drop
      // zone and within touching distance of safety.
      const nearDrop = (rank: number, row: StandingsRow) =>
        rank > n - dropSpots - 3 &&
        safetyLine !== undefined &&
        row.points >= safetyLine.points - 6;
      if (
        remaining <= 12 &&
        played >= totalRounds - 12 &&
        (nearDrop(homeRank, homeRow) || nearDrop(awayRank, awayRow))
      ) {
        const bothInIt = nearDrop(homeRank, homeRow) && nearDrop(awayRank, awayRow);
        return { kind: 'relegation', level: bothInIt || remaining <= 4 ? 3 : 2 };
      }
      // Title race: both in the top four, close on points, late season.
      if (
        remaining <= 10 &&
        homeRank <= 4 &&
        awayRank <= 4 &&
        Math.abs(homeRow.points - awayRow.points) <= 6
      ) {
        return { kind: 'league', level: 2 };
      }
    }
  }

  if (fixture.competitionType === 'ucl' || fixture.competitionType === 'uel' || fixture.competitionType === 'uecl') {
    return { kind: 'europe', level: fixture.round >= 90 ? 2 : 1 };
  }
  if (fixture.competitionType === 'cup') return { kind: 'cup', level: 1 };
  return { kind: 'league', level: 0 };
}

/** Deterministic referee + weather for a fixture (date + venue seeded). */
export function matchdayConditions(fixture: Fixture, homeClub: Club): {
  refereeName: string;
  refereeStrictness: RefereeStrictness;
  weatherKind: WeatherKind;
  weatherTempC: number;
  windKph: number;
} {
  const h = fixtureHash(`${fixture.id}|${fixture.date}|${homeClub.id}`);
  const ref = REFEREE_POOL[h % REFEREE_POOL.length];
  const strictRoll = (h >> 5) % 10;
  const refereeStrictness: RefereeStrictness =
    strictRoll < 3 ? 'lenient' : strictRoll < 7 ? 'balanced' : 'strict';
  const month = Number(fixture.date.slice(5, 7)) || 9;
  const weatherRoll = (h >> 9) % 100;
  let weatherKind: WeatherKind;
  if (weatherRoll < 42) weatherKind = 'clear';
  else if (weatherRoll < 66) weatherKind = 'overcast';
  else if (weatherRoll < 82) weatherKind = 'light_rain';
  else if (weatherRoll < 88) weatherKind = 'heavy_rain';
  else if (weatherRoll < 95) weatherKind = 'windy';
  else weatherKind = month >= 11 || month <= 2 ? 'cold' : 'overcast';
  const seasonalBase =
    month >= 6 && month <= 8 ? 24 : month >= 11 || month <= 2 ? 5 : month >= 9 ? 15 : 13;
  const weatherTempC =
    seasonalBase + ((h >> 13) % 7) - 3 - (weatherKind === 'heavy_rain' ? 3 : 0);
  const windKph =
    weatherKind === 'windy' ? 28 + ((h >> 17) % 18) : 4 + ((h >> 17) % 14);
  return {
    refereeName: t(ref[0], ref[1]),
    refereeStrictness,
    weatherKind,
    weatherTempC,
    windKph
  };
}

/** Full matchday context stored on the live match state at creation. */
export function buildMatchdayContext(input: StakesInput): MatchdayContext {
  const stakes = classifyStakes(input);
  const cond = matchdayConditions(input.fixture, input.homeClub);
  return {
    stakesKind: stakes.kind,
    stakesLevel: stakes.level,
    ...cond
  };
}

export function weatherLabel(kind: WeatherKind): string {
  switch (kind) {
    case 'clear': return t('晴朗', 'Clear');
    case 'overcast': return t('多云', 'Overcast');
    case 'light_rain': return t('小雨 · 湿滑草皮', 'Light rain · slick surface');
    case 'heavy_rain': return t('大雨 · 场地沉重', 'Heavy rain · heavy pitch');
    case 'windy': return t('大风 · 高空球受扰', 'Windy · aerial balls drift');
    case 'cold': return t('寒冷干燥', 'Cold and dry');
  }
}

export function strictnessLabel(s: RefereeStrictness): string {
  switch (s) {
    case 'lenient': return t('尺度宽松，鼓励对抗', 'lets the game flow');
    case 'balanced': return t('尺度均衡', 'balanced approach');
    case 'strict': return t('判罚严厉，出牌果断', 'strict, quick with cards');
  }
}

/** Banner headline for the stakes tier — routine and derby read differently. */
export function stakesBanner(
  ctx: MatchdayContext,
  homeClub: Club,
  awayClub: Club
): { title: string; subtitle: string } {
  const home = displayClubName(homeClub, true);
  const away = displayClubName(awayClub, true);
  switch (ctx.stakesKind) {
    case 'derby':
      return {
        title: t(`🔥 ${homeClub.city}德比之夜`, `🔥 Derby Night in ${homeClub.city}`),
        subtitle: t(
          `${home} 与 ${away} 狭路相逢——这座城市今晚只属于胜者。`,
          `${home} vs ${away}: the city belongs to the winners tonight.`
        )
      };
    case 'final':
      return {
        title: t('🏆 决赛之夜', '🏆 Cup Final Night'),
        subtitle: t(
          `一场比赛定冠军，${home} 与 ${away} 只能有一个人捧杯。`,
          `One match for the trophy — only one of ${home} and ${away} lifts it.`
        )
      };
    case 'relegation':
      return {
        title: t('⚠️ 保级生死战', '⚠️ Relegation Six-Pointer'),
        subtitle: t(
          '积分榜下半区的直接对话，输球的一方将滑向深渊。',
          'A direct clash at the wrong end of the table — defeat drags a side towards the drop.'
        )
      };
    case 'europe':
      return {
        title: t('✨ 欧战之夜', '✨ European Night'),
        subtitle: t(
          `${home} 主场迎战 ${away}，欧冠/欧联的灯光下没有容错空间。`,
          `${home} host ${away} under the European lights — no margin for error.`
        )
      };
    case 'cup':
      return {
        title: t('🥊 杯赛淘汰战', '🥊 Cup Tie'),
        subtitle: t('单场定胜负，冷门永远在路上。', 'Winner takes all — an upset is always possible.')
      };
    case 'friendly':
      return {
        title: t('🤝 热身赛', '🤝 Friendly'),
        subtitle: t('以赛代练，考察阵容与状态。', 'Minutes in legs and a look at the squad.')
      };
    default:
      return ctx.stakesLevel >= 2
        ? {
            title: t('⭐ 争冠焦点战', '⭐ Title-Race Showdown'),
            subtitle: t(
              '积分榜前列的直接对话，每一分都可能决定冠军归属。',
              'A top-of-the-table clash where every point could decide the title.'
            )
          }
        : {
            title: t('⚽ 联赛比赛日', '⚽ League Matchday'),
            subtitle: t(
              `${home} 坐镇主场迎战 ${away}。`,
              `${home} welcome ${away} in league action.`
            )
          };
  }
}

export interface KeyMatchup {
  label: string;
  homePlayerId: string;
  awayPlayerId: string;
  note: string;
}

function bestOf(
  state: LiveMatchState,
  players: Record<string, Player>,
  side: 'home' | 'away',
  positions: string[],
  score: (p: Player) => number
): Player | undefined {
  const list = side === 'home' ? state.homePlayers : state.awayPlayers;
  let best: Player | undefined;
  let bestScore = -Infinity;
  for (const mp of list) {
    if (!positions.includes(mp.position)) continue;
    const p = players[mp.playerId];
    if (!p) continue;
    const s = score(p);
    if (s > bestScore) {
      bestScore = s;
      best = p;
    }
  }
  return best;
}

/**
 * Key duels from the actual starting XIs: each side's spearhead against
 * the other's defensive leader, and the midfield engine against the
 * opposing screen. Names always come from the real lineups.
 */
export function keyMatchups(
  state: LiveMatchState,
  players: Record<string, Player>
): KeyMatchup[] {
  const out: KeyMatchup[] = [];
  const homeFwd = bestOf(state, players, 'home', ['FWD'], (p) => p.ca);
  const awayDef = bestOf(state, players, 'away', ['DEF'], (p) => p.ca);
  const awayFwd = bestOf(state, players, 'away', ['FWD'], (p) => p.ca);
  const homeDef = bestOf(state, players, 'home', ['DEF'], (p) => p.ca);
  const homeMid = bestOf(state, players, 'home', ['MID'], (p) => p.attributes.vision + p.attributes.passing);
  const awayMid = bestOf(state, players, 'away', ['MID'], (p) => p.attributes.tackling + p.attributes.positioning);
  if (homeFwd && awayDef) {
    out.push({
      label: t('矛与盾', 'Spear vs Shield'),
      homePlayerId: homeFwd.id,
      awayPlayerId: awayDef.id,
      note: t(
        `${displayPlayerName(homeFwd)} 的跑位对上 ${displayPlayerName(awayDef)} 的盯防。`,
        `${displayPlayerName(homeFwd)}'s movement against ${displayPlayerName(awayDef)}'s marking.`
      )
    });
  }
  if (awayFwd && homeDef) {
    out.push({
      label: t('客队尖刀', 'Away Spearhead'),
      homePlayerId: homeDef.id,
      awayPlayerId: awayFwd.id,
      note: t(
        `${displayPlayerName(awayFwd)} 冲击 ${displayPlayerName(homeDef)} 镇守的防线。`,
        `${displayPlayerName(awayFwd)} tests the line marshalled by ${displayPlayerName(homeDef)}.`
      )
    });
  }
  if (homeMid && awayMid) {
    out.push({
      label: t('中场绞杀', 'Midfield Battle'),
      homePlayerId: homeMid.id,
      awayPlayerId: awayMid.id,
      note: t(
        `${displayPlayerName(homeMid)} 的调度要过 ${displayPlayerName(awayMid)} 这一关。`,
        `${displayPlayerName(homeMid)} must play through ${displayPlayerName(awayMid)}'s screen.`
      )
    });
  }
  return out;
}

/**
 * Media warm-up lines, scaled by stakes: one routine line for a league
 * game, a full build-up for derbies / finals / relegation battles.
 */
export function mediaWarmup(
  ctx: MatchdayContext,
  homeClub: Club,
  awayClub: Club,
  state: LiveMatchState,
  players: Record<string, Player>
): string[] {
  const home = displayClubName(homeClub, true);
  const away = displayClubName(awayClub, true);
  const h2h = state.commentaryContext?.headToHead;
  const lines: string[] = [];
  if (ctx.stakesKind === 'derby') {
    lines.push(
      t(
        `📺 德比周特辑：${home} 与 ${away} 的恩怨又添新章，球迷组织已经在球场外集结。`,
        `📺 Derby-week special: another chapter of ${home} vs ${away}, with fans gathering outside the ground.`
      )
    );
  } else if (ctx.stakesKind === 'final') {
    lines.push(
      t(
        '📺 决赛前瞻：两队主帅出席联合发布会，奖杯已经摆在球员通道口。',
        '📺 Final preview: both managers faced the media together, and the trophy waits in the tunnel.'
      )
    );
  } else if (ctx.stakesKind === 'relegation') {
    lines.push(
      t(
        '📺 保级形势分析：这一场的结果可能直接改写降级区的格局。',
        '📺 Relegation watch: this result could redraw the bottom of the table.'
      )
    );
  } else if (ctx.stakesLevel >= 1) {
    lines.push(
      t(
        `📺 焦点战预热：${home} 对 ${away}，转播方把镜头对准了两队核心。`,
        `📺 Build-up: ${home} vs ${away}, with the cameras on both star men.`
      )
    );
  } else {
    lines.push(
      t(
        `📺 赛前简报：${home} 主场迎战 ${away}，双方首发已经公布。`,
        `📺 Pre-match briefing: ${home} host ${away}, line-ups confirmed.`
      )
    );
  }
  if (ctx.stakesLevel >= 2) {
    const star = bestOf(state, players, 'home', ['FWD', 'MID'], (p) => p.ca);
    if (star) {
      lines.push(
        t(
          `🎙️ 记者追问：${displayPlayerName(star)} 能否在这种大场面里再次成为主角？`,
          `🎙️ The big question: can ${displayPlayerName(star)} own the occasion again?`
        )
      );
    }
    if (h2h && h2h.meetings > 0) {
      lines.push(
        t(
          `📊 历史交锋：近 ${h2h.meetings} 次碰面 ${home} ${h2h.homeWins} 胜 ${h2h.draws} 平 ${h2h.awayWins} 负${h2h.lastScore ? `，上次交手 ${h2h.lastScore}` : ''}。`,
          `📊 Head-to-head: ${h2h.meetings} meetings, ${home} ${h2h.homeWins}W ${h2h.draws}D ${h2h.awayWins}L${h2h.lastScore ? `, last time ${h2h.lastScore}` : ''}.`
        )
      );
    }
  }
  return lines;
}

/**
 * Post-match reaction, upgraded with stakes: routine games get one line,
 * derbies/finals/relegation battles get the full fallout.
 */
export function postMatchReaction(
  ctx: MatchdayContext,
  homeClub: Club,
  awayClub: Club,
  homeScore: number,
  awayScore: number
): string[] {
  const home = displayClubName(homeClub, true);
  const away = displayClubName(awayClub, true);
  const winner = homeScore > awayScore ? home : awayScore > homeScore ? away : null;
  const loser = homeScore > awayScore ? away : awayScore > homeScore ? home : null;
  const score = `${homeScore}-${awayScore}`;
  const lines: string[] = [];
  if (ctx.stakesKind === 'derby') {
    lines.push(
      winner
        ? t(
            `🔥 德比落幕：${winner} ${score} 笑到最后，今晚整座城市都是他们的颜色；${loser} 球迷则要熬过漫长的一周。`,
            `🔥 Derby settled: ${winner} take it ${score} and own the city tonight; ${loser} fans face a long week.`
          )
        : t(
            `🔥 德比战平 ${score}：谁都没能带走这座城市的面子，更衣室里火药味未散。`,
            `🔥 Derby honours even at ${score}: nobody takes the bragging rights, and tempers are still simmering.`
          )
    );
    lines.push(
      t(
        '📰 本地媒体连夜赶制特刊，球迷论坛的帖子刷了上万条。',
        '📰 Local media rush out special editions as fan forums melt down.'
      )
    );
  } else if (ctx.stakesKind === 'final') {
    lines.push(
      winner
        ? t(
            `🏆 ${winner} ${score} 捧起奖杯！队长高举奖杯的画面将成为这个赛季的封面。`,
            `🏆 ${winner} lift the trophy ${score}! The captain's lift becomes the image of the season.`
          )
        : t(`🏆 决赛战成 ${score}，悬念留到了最后。`, `🏆 The final finishes ${score} — drama to the very end.`)
    );
    lines.push(
      t(
        '🎉 夺冠庆典已经在主场外开始，俱乐部商店的纪念衫连夜上架。',
        '🎉 Celebrations spill outside the ground as commemorative shirts hit the club shop.'
      )
    );
  } else if (ctx.stakesKind === 'relegation') {
    lines.push(
      winner
        ? t(
            `⚠️ 保级战：${winner} ${score} 拿下救命三分，${loser} 的保级形势骤然严峻。`,
            `⚠️ Survival battle: ${winner} grab three priceless points ${score}; ${loser} are staring at the drop.`
          )
        : t(
            `⚠️ 保级战 ${score} 战平：两队都没能喘口气，降级区的绞杀继续。`,
            `⚠️ Survival battle drawn ${score}: neither side can breathe yet.`
          )
    );
    lines.push(
      t(
        '📉 赛后积分榜更新，保级区的每一分都被放大审视。',
        '📉 The updated table puts every point at the bottom under the microscope.'
      )
    );
  } else if (ctx.stakesLevel >= 2) {
    lines.push(
      winner
        ? t(
            `⭐ 焦点战：${winner} ${score} 占得先机，争冠格局被改写。`,
            `⭐ Showdown: ${winner} edge it ${score} and reshape the title race.`
          )
        : t(`⭐ 焦点战 ${score}：两强握手言和，格局未变。`, `⭐ Showdown drawn ${score}: the race stays wide open.`)
    );
  } else {
    lines.push(
      winner
        ? t(
            `📰 ${winner} ${score} 全取三分，赛后发布会气氛轻松。`,
            `📰 ${winner} take the points ${score}; a relaxed press conference follows.`
          )
        : t(`📰 ${home} 与 ${away} ${score} 握手言和。`, `📰 ${home} and ${away} share the points, ${score}.`)
    );
  }
  return lines;
}

// ---------------------------------------------------------------------------
// REQ-G4 signature tendencies & celebration personality
// ---------------------------------------------------------------------------

export type SignatureTendency =
  | 'cut_inside'
  | 'speedster'
  | 'playmaker'
  | 'target_man'
  | 'poacher'
  | 'long_shot'
  | 'sweeper_keeper'
  | 'shot_stopper'
  | 'none';

export interface TendencyInput {
  position: string;
  /** Formation anchor Y (0..68): <22 left flank, >46 right flank. */
  anchorY: number;
  preferredFoot: 'L' | 'R' | 'Both';
  attrs: Record<string, number>;
}

/**
 * A star's trademark move, derived from attributes: the inverted winger
 * who cuts inside onto his strong foot, the speedster who knocks it past
 * and goes, the playmaker threading through balls, the target man
 * pinning centre-backs. The sim biases decisions toward the tendency.
 */
export function signatureTendency(input: TendencyInput): SignatureTendency {
  const a = input.attrs;
  const wide = input.anchorY < 22 || input.anchorY > 46;
  const inverted =
    (input.anchorY < 22 && input.preferredFoot === 'R') ||
    (input.anchorY > 46 && input.preferredFoot === 'L');
  if (input.position === 'GK') {
    return (a.pace ?? 10) >= 13 && (a.passing ?? 10) >= 13
      ? 'sweeper_keeper'
      : 'shot_stopper';
  }
  if (
    wide &&
    inverted &&
    (a.dribbling ?? 10) >= 14 &&
    Math.max(a.finishing ?? 10, a.longShots ?? 10) >= 14
  ) {
    return 'cut_inside';
  }
  if ((a.pace ?? 10) >= 16 && (a.dribbling ?? 10) >= 13) return 'speedster';
  if ((a.vision ?? 10) >= 16 && (a.passing ?? 10) >= 15) return 'playmaker';
  if (
    input.position === 'FWD' &&
    (a.strength ?? 10) >= 16 &&
    (a.heading ?? 10) >= 14
  ) {
    return 'target_man';
  }
  if (
    input.position === 'FWD' &&
    (a.offTheBall ?? 10) >= 16 &&
    (a.finishing ?? 10) >= 15
  ) {
    return 'poacher';
  }
  if ((a.longShots ?? 10) >= 16) return 'long_shot';
  return 'none';
}

export function tendencyLabel(tendency: SignatureTendency): string {
  switch (tendency) {
    case 'cut_inside': return t('标志性内切射门', 'trademark cut-inside shot');
    case 'speedster': return t('趟球生吃边路', 'knock-and-run pace');
    case 'playmaker': return t('手术刀直塞', 'threading through balls');
    case 'target_man': return t('支点做球', 'target-man hold-up play');
    case 'poacher': return t('门前嗅觉', 'poacher instincts');
    case 'long_shot': return t('远程重炮', 'long-range shooting');
    case 'sweeper_keeper': return t('清道夫门将', 'sweeper-keeper');
    case 'shot_stopper': return t('门线反应', 'shot-stopping');
    default: return t('全面型', 'all-round game');
  }
}

export type CelebrationStyle =
  | 'knee_slide'
  | 'arms_wide'
  | 'fist_pump'
  | 'dance'
  | 'point_to_fans'
  | 'calm';

/**
 * Consistent per-player celebration personality: the same scorer
 * celebrates the same way every time, derived from who he is.
 */
export function celebrationStyle(player: {
  id: string;
  age?: number;
  ca?: number;
  attrs: Record<string, number>;
}): CelebrationStyle {
  const a = player.attrs;
  const flair = (a.agility ?? 10) + (a.dribbling ?? 10);
  const leader = a.leadership ?? 10;
  const h = fixtureHash(player.id) % 100;
  if ((player.age ?? 26) >= 33 && leader >= 14) return 'calm';
  if (flair >= 34 && h < 55) return 'dance';
  if ((a.pace ?? 10) >= 16 && h < 60) return 'knee_slide';
  if (leader >= 16) return 'point_to_fans';
  if ((a.determination ?? 10) >= 16) return 'fist_pump';
  if ((player.ca ?? 120) >= 165) return 'arms_wide';
  return h < 40 ? 'arms_wide' : h < 70 ? 'fist_pump' : 'point_to_fans';
}
