/**
 * REQ-D4 tactical expectation feedback.
 *
 * Every instruction carries one line of expected effect + risk, shown when
 * the instruction is selected; tactical familiarity is displayed with a
 * qualitative label; and the post-match analysis quotes how this match's
 * instructions actually played out (grounded in the match stats).
 */
import type { Club, LiveMatchState, Tactics } from '../types/game';
import { displayClubName, t } from '../i18n';

type Lang = 'zh' | 'en';
const pick = (lang: Lang, zh: string, en: string) => (lang === 'en' ? en : zh);

export interface InstructionFeedback {
  expected: string;
  risk: string;
}

type Dimension = 'mentality' | 'passing' | 'tempo' | 'pressing' | 'defensiveLine' | 'width';

const FEEDBACK: Record<Dimension, Record<string, { zh: [string, string]; en: [string, string] }>> = {
  mentality: {
    defensive: {
      zh: ['预期：阵型回收、反击空间更大，弱队保平抢分的经典选择', '风险：长时间被压在本方半场，解围后球权立刻回来'],
      en: ['Expect: a compact block and bigger counter-attacking space — the classic underdog plan', 'Risk: long spells pinned in your own half, clearances come straight back']
    },
    balanced: {
      zh: ['预期：攻守投入均衡，靠中场人数与站位赢下对位', '风险：没有鲜明武器，强强对话容易被对方的极端打法带偏'],
      en: ['Expect: balanced commitment, winning duels through midfield numbers and spacing', 'Risk: no distinct weapon; extreme opponents can drag the game their way']
    },
    attacking: {
      zh: ['预期：更多人压进禁区，射门与二点球机会明显增加', '风险：身后空当变大，对手一次直塞就能打穿防线'],
      en: ['Expect: more bodies in the box, more shots and second balls', 'Risk: big spaces behind — one through ball can split the defence']
    },
    gegenpress: {
      zh: ['预期：丢球立刻围抢，夺回球权的位置更靠前', '风险：体能消耗极快，逼抢被一脚打穿时防线直接暴露'],
      en: ['Expect: instant counter-pressing, regains high up the pitch', 'Risk: huge stamina cost; one pass through the press exposes the back line']
    }
  },
  passing: {
    short: {
      zh: ['预期：控球率上升，用传导把对手防线拉出空当', '风险：本方半场被逼抢时容易自乱阵脚，推进偏慢'],
      en: ['Expect: more possession, passing the block out of shape', 'Risk: vulnerable to a press in your own third; progression can crawl']
    },
    mixed: {
      zh: ['预期：短传与长传结合，球员按局面自行选择', '风险：风格不够统一，熟练度积累慢于单一打法'],
      en: ['Expect: a blend of short and long, players choose by situation', 'Risk: less coherent identity; familiarity builds slower than a single style']
    },
    direct: {
      zh: ['预期：快速把球送到前场，绕过中场绞杀', '风险：球权频繁易手，前锋若争不到第一点就全程挨打'],
      en: ['Expect: the ball reaches the front line fast, bypassing midfield traffic', 'Risk: possession flips constantly; lose the first contact and you defend all game']
    }
  },
  tempo: {
    slow: {
      zh: ['预期：控制节奏、减少失误，领先时拖住比赛', '风险：进攻缺乏突然性，对手防线从容落位'],
      en: ['Expect: controlled rhythm, fewer errors, kill the game when ahead', 'Risk: no suddenness in attack; the defence sets comfortably']
    },
    normal: {
      zh: ['预期：攻守转换速度适中，体能分配均衡', '风险：面对极端节奏的对手时容易被带偏'],
      en: ['Expect: measured transitions and even stamina distribution', 'Risk: extreme-tempo opponents can pull you out of your rhythm']
    },
    fast: {
      zh: ['预期：快速推进打对手立足未稳，机会数量上升', '风险：传球失误与体能崩盘风险同步上升'],
      en: ['Expect: rapid progression against an unset defence, more chances', 'Risk: passing errors and late stamina collapse rise together']
    }
  },
  pressing: {
    low: {
      zh: ['预期：低位回收保护禁区，节省体能等反击', '风险：对方后卫从容出球，中场被持续压制'],
      en: ['Expect: a low block protecting the box, saving legs for counters', 'Risk: their defenders build up unhurried; midfield gets squeezed']
    },
    medium: {
      zh: ['预期：中场开始施压，逼抢与站位兼顾', '风险：压上时机不统一时会被传切打穿肋部'],
      en: ['Expect: pressure from midfield, balancing bite and shape', 'Risk: uncoordinated jumps get played through in the half-spaces']
    },
    high: {
      zh: ['预期：全场紧逼制造高位抢断与慌乱解围', '风险：犯规与黄牌增多，身后大片空当留给速度型前锋'],
      en: ['Expect: full-pitch pressure forcing high regains and hurried clearances', 'Risk: more fouls and bookings; acres behind for pacey forwards']
    }
  },
  defensiveLine: {
    deep: {
      zh: ['预期：禁区前沿人墙密集，封死直塞与身后球', '风险：二点球与远射机会全给对手，解围距离太短'],
      en: ['Expect: bodies packed at the box edge, through balls smothered', 'Risk: second balls and long shots all fall to the opponent']
    },
    standard: {
      zh: ['预期：防线与中场距离合理，攻守转换不脱节', '风险：没有极端收益，造越位与回追都要靠个人能力'],
      en: ['Expect: sensible spacing between defence and midfield', 'Risk: no extreme upside; offside traps and recovery runs rely on individuals']
    },
    high: {
      zh: ['预期：压缩对手活动空间，造越位并把战火推过半场', '风险：一次反越位成功就是单刀，门将必须当清道夫'],
      en: ['Expect: squeeze the pitch, spring the offside trap, play in their half', 'Risk: one timed run is a one-on-one; the keeper must sweep']
    }
  },
  width: {
    narrow: {
      zh: ['预期：肋部人数占优，中路渗透与撞墙配合更顺', '风险：边路无人拉开，对手可以放心收缩中路'],
      en: ['Expect: overloads in the half-spaces, slick central combinations', 'Risk: nobody stretches the flanks; opponents can clog the middle']
    },
    balanced: {
      zh: ['预期：边中结合，进攻路线不被提前预判', '风险：任何一侧都形不成人数碾压'],
      en: ['Expect: inside-outside balance, attacks stay unpredictable', 'Risk: no numerical crush on either flank']
    },
    wide: {
      zh: ['预期：边路一对一与传中机会大增，拉扯对方防线', '风险：中路接应点变少，传中质量决定一切'],
      en: ['Expect: wide one-v-ones and crossing volume stretch the defence', 'Risk: fewer central targets; everything rides on cross quality']
    }
  }
};

/** Expected-effect + risk line for one instruction value. */
export function instructionFeedback(
  dimension: Dimension,
  value: string,
  lang: Lang
): InstructionFeedback | null {
  const entry = FEEDBACK[dimension]?.[value];
  if (!entry) return null;
  const [expected, risk] = lang === 'en' ? entry.en : entry.zh;
  return { expected, risk };
}

/** Every dimension/value pair — used by acceptance tests. */
export function allInstructionFeedback(lang: Lang): { dimension: Dimension; value: string; fb: InstructionFeedback }[] {
  const out: { dimension: Dimension; value: string; fb: InstructionFeedback }[] = [];
  for (const dim of Object.keys(FEEDBACK) as Dimension[]) {
    for (const value of Object.keys(FEEDBACK[dim])) {
      const fb = instructionFeedback(dim, value, lang);
      if (fb) out.push({ dimension: dim, value, fb });
    }
  }
  return out;
}

/** Qualitative familiarity label (the % is shown alongside in the panel). */
export function tacticalFamiliarityLabel(value: number, lang: Lang): string {
  return pick(
    lang,
    value >= 85 ? '如臂使指' : value >= 70 ? '运转流畅' : value >= 55 ? '基本成型' : value >= 40 ? '仍在磨合' : '生疏混乱',
    value >= 85
      ? 'Second nature'
      : value >= 70
        ? 'Fluent'
        : value >= 55
          ? 'Taking shape'
          : value >= 40
            ? 'Still gelling'
            : 'Raw and disjointed'
  );
}

const MENTALITY_ZH: Record<string, string> = {
  defensive: '稳守反击',
  balanced: '攻守平衡',
  attacking: '全力进攻',
  gegenpress: '高位逼抢'
};
const MENTALITY_EN: Record<string, string> = {
  defensive: 'defensive counter-attacking',
  balanced: 'balanced',
  attacking: 'all-out attacking',
  gegenpress: 'gegenpressing'
};

/**
 * REQ-D4 post-match analysis: at least one line quoting how the chosen
 * instructions actually executed, grounded in this match's stats. Picks
 * the most salient instruction/evidence pairing; always returns a line.
 */
export function buildTacticalExecutionLine(
  match: LiveMatchState,
  clubs: Record<string, Club>,
  clubId: string
): string {
  const club = clubs[clubId];
  const isHome = match.homeClubId === clubId;
  const opp = clubs[isHome ? match.awayClubId : match.homeClubId];
  const tac: Tactics = club.tactics;
  const goalsFor = isHome ? match.homeScore : match.awayScore;
  const goalsAgainst = isHome ? match.awayScore : match.homeScore;
  const shotsFor = isHome ? match.homeShots : match.awayShots;
  const shotsAgainst = isHome ? match.awayShots : match.homeShots;
  const cornersFor = isHome ? match.homeCorners : match.awayCorners;
  const foulsFor = isHome ? match.homeFouls : match.awayFouls;
  const totalPoss = Math.max(1, match.homePossessionTicks + match.awayPossessionTicks);
  const poss = Math.round(((isHome ? match.homePossessionTicks : match.awayPossessionTicks) / totalPoss) * 100);
  const xgFor = isHome ? match.homeXG : match.awayXG;
  const xgAgainst = isHome ? match.awayXG : match.homeXG;
  const nameZh = club.shortName;
  const nameEn = displayClubName(club, true, 'en');
  const oppZh = opp?.shortName ?? '对手';
  const oppEn = opp ? displayClubName(opp, true, 'en') : 'the opposition';

  const candidates: { salience: number; zh: string; en: string }[] = [];

  if (tac.pressing === 'high' || tac.mentality === 'gegenpress') {
    // Only claim the press "worked" when the opponent really was
    // starved of shots; only claim a foul cost when fouls piled up.
    if (foulsFor >= 14) {
      candidates.push({
        salience: 9,
        zh: `${nameZh} 的高位逼抢付出了代价：全场 ${foulsFor} 次犯规不断打断节奏，逼抢上抢的时机需要更克制。`,
        en: `${nameEn}'s high press came at a cost: ${foulsFor} fouls kept breaking the rhythm — the jumps need more restraint.`
      });
    } else if (shotsAgainst <= 9) {
      candidates.push({
        salience: 8,
        zh: `${nameZh} 的高位逼抢奏效了：${oppZh} 全场只有 ${shotsAgainst} 次射门，出球始终被压在后场。`,
        en: `${nameEn}'s high press worked: ${oppEn} managed only ${shotsAgainst} shots and could never build out cleanly.`
      });
    } else if (shotsAgainst >= 16) {
      candidates.push({
        salience: 8,
        zh: `${nameZh} 的逼抢没能锁住 ${oppZh}：对方全场 ${shotsAgainst} 次射门，多次一脚打穿第一道压迫。`,
        en: `${nameEn}'s press never locked ${oppEn} down: ${shotsAgainst} shots against, played through the first line again and again.`
      });
    }
  }
  if (tac.defensiveLine === 'high') {
    candidates.push({
      salience: goalsAgainst >= 2 ? 9 : goalsAgainst === 0 ? 7 : 4,
      zh:
        goalsAgainst >= 2
          ? `高位防线被打穿了：${nameZh} 丢掉 ${goalsAgainst} 球，身后空当正是赛前预期的风险。`
          : `${nameZh} 的高位防线压缩了空间，${oppZh} 的预期进球只有 ${xgAgainst.toFixed(2)}。`,
      en:
        goalsAgainst >= 2
          ? `The high line was breached: ${nameEn} conceded ${goalsAgainst}, the space behind proving exactly the pre-match risk.`
          : `${nameEn}'s high line squeezed the pitch, holding ${oppEn} to ${xgAgainst.toFixed(2)} xG.`
    });
  }
  if (tac.width === 'wide') {
    candidates.push({
      salience: cornersFor >= 7 ? 8 : 5,
      zh: `${nameZh} 拉开边路进攻，全场赢得 ${cornersFor} 个角球。`,
      en: `${nameEn} attacked down the flanks and won ${cornersFor} corners.`
    });
  }
  if (tac.passing === 'short' && (poss >= 58 || poss <= 42)) {
    candidates.push({
      salience: poss >= 58 ? 8 : 7,
      zh:
        poss >= 58
          ? `${nameZh} 短传控球，控球率 ${poss}%。`
          : `${nameZh} 试图短传出球，但控球率只有 ${poss}%，出球多次被 ${oppZh} 截断。`,
      en:
        poss >= 58
          ? `${nameEn} kept the ball with short passing (${poss}% possession).`
          : `${nameEn} tried to build with short passes but saw only ${poss}% of the ball, with ${oppEn} cutting out passes repeatedly.`
    });
  }
  if (tac.passing === 'direct' || tac.tempo === 'fast') {
    candidates.push({
      salience: shotsFor >= 16 ? 8 : 5,
      zh: `快速直接的推进制造了 ${shotsFor} 次射门（预期进球 ${xgFor.toFixed(2)}），${goalsFor >= 2 ? '前场冲击力得到了回报' : '但临门一脚的效率对不起这么多机会'}。`,
      en: `Fast, direct progression produced ${shotsFor} shots (${xgFor.toFixed(2)} xG)${goalsFor >= 2 ? ' and the front line got its reward' : ', but the finishing did not match the volume'}.`
    });
  }
  if (tac.mentality === 'defensive' || tac.pressing === 'low' || tac.defensiveLine === 'deep') {
    if (goalsAgainst === 0) {
      candidates.push({
        salience: 8,
        zh: `低位防守的纪律性值得肯定：${nameZh} 零封 ${oppZh}，禁区前沿的保护正是赛前部署的样子。`,
        en: `The low block's discipline paid off: ${nameEn} shut out ${oppEn}, protecting the box exactly as planned.`
      });
    } else if (shotsAgainst >= 16) {
      candidates.push({
        salience: 7,
        zh: `回收防守让 ${oppZh} 围攻了整场（${shotsAgainst} 次射门），${nameZh} 解围后始终拿不回球权。`,
        en: `Sitting deep invited a siege (${shotsAgainst} shots for ${oppEn}); ${nameEn} could never keep the ball after clearing.`
      });
    }
  }
  // Fallback: judge the chosen mentality against what it actually
  // produced. Naming the mentality next to unrelated stats ("全力进攻，
  // 射门 9-11，双方互有牵制") reads as collage; the sentence must say
  // whether the plan delivered what it promises.
  const mentalityZh = MENTALITY_ZH[tac.mentality] ?? tac.mentality;
  const mentalityEn = MENTALITY_EN[tac.mentality] ?? tac.mentality;
  const fallback = ((): { zh: string; en: string } => {
    if (tac.mentality === 'attacking' || tac.mentality === 'gegenpress') {
      if (goalsFor === 0 && shotsFor <= 10)
        return {
          zh: `${nameZh} 摆出了「${mentalityZh}」的姿态，却只换来 ${shotsFor} 次射门、颗粒无收——压上的人数没有转化成真正的威胁。`,
          en: `${nameEn} set up ${mentalityEn} yet produced only ${shotsFor} shots and no goals; the extra bodies never became real threat.`
        };
      if (goalsFor === 0)
        return {
          zh: `${nameZh} 的「${mentalityZh}」制造了 ${shotsFor} 次射门（预期进球 ${xgFor.toFixed(2)}），唯独没换来进球，问题出在最后一击。`,
          en: `${nameEn}'s ${mentalityEn} approach created ${shotsFor} shots (${xgFor.toFixed(2)} xG) but no goal; the final touch was the problem.`
        };
      if (goalsAgainst >= 2 && goalsFor <= goalsAgainst)
        return {
          zh: `「${mentalityZh}」的代价写在比分里：${nameZh} 打进 ${goalsFor} 球，却也让 ${oppZh} 打进 ${goalsAgainst} 球，身后空当被反复利用。`,
          en: `The cost of going ${mentalityEn} is in the scoreline: ${goalsFor} scored, ${goalsAgainst} conceded, the space behind used again and again.`
        };
      if (goalsFor >= 2 || (goalsFor >= 1 && goalsFor > goalsAgainst)) {
        return {
          zh: `${nameZh} 的「${mentalityZh}」兑现了预期：${shotsFor} 次射门打进 ${goalsFor} 球，进攻投入得到了回报。`,
          en: `${nameEn}'s ${mentalityEn} setup delivered: ${goalsFor} goals from ${shotsFor} shots.`
        };
      }
      return {
        zh: `${nameZh} 的「${mentalityZh}」只换来 ${goalsFor} 个进球（${shotsFor} 次射门），压上的人数没有转化成足够的威胁。`,
        en: `${nameEn}'s ${mentalityEn} setup produced only ${goalsFor} goal(s) from ${shotsFor} shots; the extra bodies did not become enough threat.`
      };
    }
    if (tac.mentality === 'defensive') {
      return goalsAgainst === 0
        ? {
            zh: `${nameZh} 的「${mentalityZh}」守住了想要的结果：零封 ${oppZh}，反击也制造了 ${shotsFor} 次射门。`,
            en: `${nameEn}'s ${mentalityEn} plan held: a clean sheet against ${oppEn} and ${shotsFor} shots on the break.`
          }
        : {
            zh: `${nameZh} 想靠「${mentalityZh}」守住局面，但丢了 ${goalsAgainst} 球后反击也打不出来，全场只有 ${shotsFor} 次射门。`,
            en: `${nameEn} tried to sit in and counter, but after conceding ${goalsAgainst} the break never came — only ${shotsFor} shots all game.`
          };
    }
    // Balanced: report which side of the ball decided it.
    if (xgFor >= xgAgainst + 0.6 && goalsFor <= goalsAgainst)
      return {
        zh: `${nameZh} 机会占优（预期进球 ${xgFor.toFixed(2)} 比 ${xgAgainst.toFixed(2)}）却没赢下来，差的是把机会变成进球的那一下。`,
        en: `${nameEn} had the better chances (${xgFor.toFixed(2)} xG to ${xgAgainst.toFixed(2)}) without winning; conversion was the difference.`
      };
    if (poss >= 58 && goalsFor <= goalsAgainst)
      return {
        zh: `${nameZh} 控球率 ${poss}% 却没能撕开 ${oppZh}，球权大多停留在安全区域。`,
        en: `${nameEn} had ${poss}% of the ball without opening ${oppEn} up; possession stayed in safe areas.`
      };
    return {
      zh: `这是一场由细节决定的比赛：射门 ${shotsFor}-${shotsAgainst}、预期进球 ${xgFor.toFixed(2)} 比 ${xgAgainst.toFixed(2)}，${goalsFor > goalsAgainst ? `${nameZh} 把握住了属于自己的那几次` : goalsFor < goalsAgainst ? `${oppZh} 把握住了属于自己的那几次` : '两队都没能把机会变成胜势'}。`,
      en: `A game of fine margins: shots ${shotsFor}-${shotsAgainst}, xG ${xgFor.toFixed(2)} to ${xgAgainst.toFixed(2)} — ${goalsFor > goalsAgainst ? `${nameEn} took their moments` : goalsFor < goalsAgainst ? `${oppEn} took theirs` : 'neither side turned chances into a win'}.`
    };
  })();
  candidates.push({ salience: 1, ...fallback });

  candidates.sort((a, b) => b.salience - a.salience);
  const top = candidates[0];
  return t(top.zh, top.en);
}
