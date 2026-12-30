/**
 * REQ-B5 player persona layer.
 *
 * One sentence on the player page first screen: who he is (personality)
 * plus what just happened to him (ledger / status). Interactions carry
 * that same context, and their consequences go back into the ledger so
 * later systems can quote them. Irrelevant attributes are hidden by
 * position (outfielders never see goalkeeping numbers and vice versa).
 */
import type { GameState, Player, PlayerAttributes, Position } from '../types/game';
import { displayPlayerName } from '../i18n';
import { daysBetween } from './utils';
import { recentWorldEvents } from './worldMemory';

type Lang = 'zh' | 'en';
const pick = (lang: Lang, zh: string, en: string) => (lang === 'en' ? en : zh);

/** Personality trait label derived from the hidden personality fields. */
export function personalityTraitLabel(player: Player, lang: Lang): string {
  const p = player.personality;
  const leadership = player.attributes.leadership;
  if (p) {
    if (p.professionalism >= 16 && p.consistency >= 14)
      return pick(lang, '职业态度与稳定性都出色', 'professional and consistent');
    if (p.ambition >= 16 && p.importantMatches >= 15)
      return pick(lang, '野心强，关键比赛发挥好', 'ambitious, and performs in big matches');
    if (p.loyalty >= 16) return pick(lang, '对俱乐部忠诚度高', 'highly loyal to the club');
    if (p.professionalism <= 7) return pick(lang, '自律性偏弱，需要教练组盯紧', 'short on self-discipline; needs managing');
    if (p.consistency <= 7) return pick(lang, '状态起伏较大', 'form fluctuates from match to match');
    if (p.ambition >= 15) return pick(lang, '野心强，不满足于现状', 'ambitious and restless');
    if (p.importantMatches >= 15) return pick(lang, '关键比赛发挥出色', 'performs well in important matches');
    if (p.professionalism >= 14) return pick(lang, '训练态度职业', 'professional in training');
  }
  if (leadership >= 16) return pick(lang, '领导力出色', 'a strong leader');
  if (player.attributes.workRate >= 16)
    return pick(lang, '跑动投入度高', 'covers a lot of ground');
  if (player.attributes.composure >= 16)
    return pick(lang, '压力下保持冷静', 'composed under pressure');
  if (player.age <= 20) return pick(lang, '年轻球员，比赛经验还在积累', 'a young player still gaining experience');
  if (player.age >= 32) return pick(lang, '经验丰富的老将', 'an experienced veteran');
  return pick(lang, '性格沉稳', 'level-headed');
}

/** The freshest thing that happened to this player, as a clause. */
function recentEventClause(state: GameState, player: Player, lang: Lang): string | null {
  const club = player.clubId ? state.clubs[player.clubId] : undefined;
  if (club && club.tactics.captainId === player.id) {
    return pick(lang, '现任队长', 'current club captain');
  }
  if (player.unhappiness) {
    return pick(
      lang,
      player.unhappiness.kind === 'squad_status'
        ? '对队内定位不满'
        : '对出场时间不满',
      player.unhappiness.kind === 'squad_status'
        ? 'unhappy with his squad role'
        : 'frustrated by his minutes'
    );
  }
  if (player.injuryDays > 0) {
    return pick(
      lang,
      `正从伤病中恢复，预计还需约 ${player.injuryDays} 天`,
      `recovering from injury, around ${player.injuryDays} day(s) from a return`
    );
  }
  // Ledger beats: interaction / promotion / transfer inside the last month.
  for (const ev of recentWorldEvents(state, { playerId: player.id, limit: 12 })) {
    const age = daysBetween(ev.date, state.currentDate);
    if (age < 0 || age > 30) continue;
    if (ev.type === 'interaction') {
      return pick(
        lang,
        age <= 7 ? '主帅这周刚和他单独谈过心' : '不久前刚和主帅单独谈过',
        age <= 7 ? 'had a one-to-one with the manager this week' : 'spoke one-to-one with the manager recently'
      );
    }
    if (ev.type === 'youth' && ev.data?.kind === 'promotion') {
      return pick(lang, '刚从青训升入一线队', 'just promoted from the academy');
    }
    if (ev.type === 'transfer' && ev.data?.direction === 'in') {
      return pick(lang, '本赛季新加盟', 'signed this season');
    }
    if (ev.type === 'contract') {
      return pick(lang, '刚签下新合同', 'recently signed a new contract');
    }
  }
  if (player.clubTrained || (player.isYouth && player.age <= 21)) {
    return pick(lang, '青训出身', 'academy product');
  }
  if (player.contractEndSeason <= state.season + 1 && player.clubId) {
    return pick(
      lang,
      `合同 ${player.contractEndSeason} 年到期，续约前景未明`,
      `contract runs to ${player.contractEndSeason} with his future unresolved`
    );
  }
  const s = player.seasonStats;
  if (s.appearances >= 5 && s.ratingCount > 0) {
    const avg = s.ratingSum / s.ratingCount;
    if (avg >= 7.4)
      return pick(
        lang,
        `本季场均评分 ${avg.toFixed(2)}（${s.appearances} 场 ${s.goals} 球 ${s.assists} 助攻）`,
        `averaging ${avg.toFixed(2)} this season (${s.appearances} apps, ${s.goals}G ${s.assists}A)`
      );
    if (avg <= 6.4)
      return pick(lang, `本季场均评分 ${avg.toFixed(2)}，低于队内平均水平`, `averaging ${avg.toFixed(2)} this season, below the squad standard`);
  }
  if (player.morale >= 85) return pick(lang, '士气高涨', 'morale is high');
  if (player.morale <= 45) return pick(lang, '士气低落', 'morale is low');
  if (s.appearances > 0) {
    return pick(
      lang,
      `本季已出场 ${s.appearances} 次（${s.goals} 球 ${s.assists} 助攻）`,
      `${s.appearances} appearances this season (${s.goals}G ${s.assists}A)`
    );
  }
  return pick(lang, '本赛季尚未出场', 'yet to appear this season');
}

/** First-screen one-liner: personality + recent event. Always non-empty. */
export function playerPersonaLine(state: GameState, player: Player, lang: Lang): string {
  const trait = personalityTraitLabel(player, lang);
  const recent = recentEventClause(state, player, lang);
  const name = displayPlayerName(player, lang);
  return recent
    ? pick(lang, `${name}：${trait}；${recent}。`, `${name}: ${trait}; ${recent}.`)
    : pick(lang, `${name}：${trait}。`, `${name}: ${trait}.`);
}

export interface TalkContext {
  praiseLabel: string;
  praiseHint: string;
  encourageLabel: string;
  encourageHint: string;
  promiseLabel: string;
  promiseHint: string;
}

/** Interaction buttons labelled with this player's actual situation. */
export function talkContext(_state: GameState, player: Player, lang: Lang): TalkContext {
  const s = player.seasonStats;
  const avg = s.ratingCount > 0 ? (s.ratingSum / s.ratingCount).toFixed(2) : null;
  const lastLog = (player.playingTimeLog ?? []).slice(-3);
  const benched = lastLog.filter((e) => e.kind === 'bench' || e.kind === 'out').length;
  const praiseHint =
    s.goals >= 5
      ? pick(lang, `本季已进 ${s.goals} 球`, `${s.goals} goals this season`)
      : avg && Number(avg) >= 7.2
        ? pick(lang, `本季场均评分 ${avg}`, `averaging ${avg} this season`)
        : s.appearances > 0
          ? pick(lang, `本季出场 ${s.appearances} 次`, `${s.appearances} apps this season`)
          : pick(lang, '肯定他的训练态度', 'recognise his training attitude');
  const encourageHint =
    player.injuryDays > 0
      ? pick(lang, `伤缺中，预计约 ${player.injuryDays} 天复出`, `injured, back in ~${player.injuryDays} day(s)`)
      : player.morale <= 50
        ? pick(lang, '近期情绪低落', 'confidence is low right now')
        : avg && Number(avg) <= 6.5 && s.appearances >= 3
          ? pick(lang, '近期状态起伏', 'form has dipped lately')
          : pick(lang, '激励他冲击首发', 'push him towards the starting XI');
  const promiseHint = player.unhappiness
    ? pick(lang, '他已对出场时间表达不满', 'he has already voiced frustration over minutes')
    : benched >= 2
      ? pick(lang, `近 ${lastLog.length} 个比赛日多次未获出场`, 'unused in recent matchdays')
      : pick(lang, `当前定位与出场安排`, 'his role and upcoming minutes');
  return {
    praiseLabel: pick(lang, '表扬表现', 'Praise Form'),
    praiseHint,
    encourageLabel:
      player.injuryDays > 0
        ? pick(lang, '慰问伤情', 'Check In On Injury')
        : player.morale <= 50
          ? pick(lang, '安抚情绪', 'Lift His Spirits')
          : pick(lang, '鼓励训练', 'Encourage'),
    encourageHint,
    promiseLabel: player.unhappiness
      ? pick(lang, '安抚落选情绪', 'Soothe Selection Frustration')
      : pick(lang, '承诺轮换', 'Promise Time'),
    promiseHint
  };
}

// ---------------------------------------------------------------------------
// Attribute visibility by position (REQ-B5: hide irrelevant attributes)
// ---------------------------------------------------------------------------

export interface AttrGroupDef {
  title: string;
  titleEn: string;
  items: { key: keyof PlayerAttributes; label: string; labelEn: string }[];
}

export const ATTR_GROUPS: AttrGroupDef[] = [
  {
    title: '技术属性',
    titleEn: 'Technical',
    items: [
      { key: 'finishing', label: '射门', labelEn: 'Finishing' },
      { key: 'longShots', label: '远射', labelEn: 'Long Shots' },
      { key: 'passing', label: '传球', labelEn: 'Passing' },
      { key: 'dribbling', label: '盘带', labelEn: 'Dribbling' },
      { key: 'firstTouch', label: '停球', labelEn: 'First Touch' },
      { key: 'tackling', label: '抢断', labelEn: 'Tackling' },
      { key: 'marking', label: '盯人', labelEn: 'Marking' },
      { key: 'heading', label: '头球', labelEn: 'Heading' },
      { key: 'crossing', label: '传中', labelEn: 'Crossing' }
    ]
  },
  {
    title: '精神属性',
    titleEn: 'Mental',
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
    title: '身体与门将',
    titleEn: 'Physical & GK',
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

const GK_ONLY: (keyof PlayerAttributes)[] = ['reflexes', 'handling'];
const OUTFIELD_ONLY: (keyof PlayerAttributes)[] = [
  'finishing',
  'longShots',
  'dribbling',
  'crossing',
  'offTheBall'
];

/** Attribute groups with position-irrelevant rows removed. */
export function visibleAttrGroups(position: Position): AttrGroupDef[] {
  const hidden = new Set<keyof PlayerAttributes>(position === 'GK' ? OUTFIELD_ONLY : GK_ONLY);
  return ATTR_GROUPS.map((g) => ({
    ...g,
    title: g.title === '身体与门将' && position !== 'GK' ? '身体属性' : g.title,
    titleEn: g.titleEn === 'Physical & GK' && position !== 'GK' ? 'Physical' : g.titleEn,
    items: g.items.filter((i) => !hidden.has(i.key))
  })).filter((g) => g.items.length > 0);
}
