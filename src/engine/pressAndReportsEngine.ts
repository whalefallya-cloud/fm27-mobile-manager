import type {
  Fixture,
  GameState,
  GlobalTransferRecord,
  LiveMatchState,
  Position,
  PressConferenceSession,
  PressQuestionItem
} from '../types/game';
import {
  displayClubName,
  displayPlayerName,
  formatDateLocalized,
  t
} from '../i18n';
import {
  displayCity,
  displayLeague,
  displayStadium,
  MENTALITY_EN,
  POSITION_EN,
  SQUAD_STATUS_EN
} from '../i18n/gameLabels';
import {
  addDays,
  calculateMarketValue,
  clamp,
  formatChineseDate,
  formatMoney,
  formatWage,
  positionLabel,
  randInt,
  uid
} from './utils';
import { sortStandings } from './scheduler';
import { getTransferWindowLabel } from './transferEngine';
import { areArchRivals, refreshAgentPitches } from './rivalryAndAgentEngine';

const INJURY_TYPE_EN: Record<string, string> = {
  '硬伤挫伤': 'bruising / impact knock',
  '轻微疲劳酸痛': 'minor muscle soreness',
  '膝盖表皮擦伤': 'minor knee abrasion',
  '半月板半撕裂': 'partial meniscus tear',
  '内侧副韧带一级损伤': 'grade-1 MCL sprain',
  '跟腱深层劳损': 'deep Achilles strain',
  '大腿股二头肌拉伤': 'hamstring strain',
  '大腿肌肉拉伤': 'thigh muscle strain',
  '脚踝韧带中度扭伤': 'moderate ankle ligament sprain',
  '腹股沟拉伤': 'groin strain',
  '小腿轻微拉伤': 'minor calf strain',
  '脚踝轻度扭伤': 'mild ankle sprain',
  '肌肉僵硬微损': 'minor muscle tightness',
  '肌肉拉伤': 'muscle strain',
  '恢复训练': 'rehab training',
  '恢复中': 'recovering'
};

function injuryEn(raw?: string, fallback = 'recovering'): string {
  if (!raw) return fallback;
  return INJURY_TYPE_EN[raw] || raw;
}

function posWordEn(pos: Position): string {
  switch (pos) {
    case 'GK':
      return 'goalkeeper';
    case 'DEF':
      return 'defender';
    case 'MID':
      return 'midfielder';
    case 'FWD':
      return 'forward';
  }
}

/**
 * Generates an authentic 5-question PRE-MATCH Press Conference strictly grounded in pre-kickoff context.
 */
export function createPreMatchPressConference(
  state: GameState,
  fixture: Fixture
): PressConferenceSession {
  const userClub = state.clubs[state.userClubId];
  const isHome = fixture.homeClubId === userClub.id;
  const oppClub = state.clubs[isHome ? fixture.awayClubId : fixture.homeClubId];
  const squad = Object.values(state.players).filter((p) => p.clubId === userClub.id && !p.isYouth);
  const injuredPlayer = squad.find((p) => p.injuryDays > 0);
  const topStar = [...squad].sort((a, b) => b.ca - a.ca)[0];

  const userShortEn = displayClubName(userClub, true, 'en');
  const oppEn = displayClubName(oppClub, false, 'en');
  const oppShortEn = displayClubName(oppClub, true, 'en');
  const compEn = displayLeague(fixture.competitionName, 'en');
  const injEn = injuredPlayer ? displayPlayerName(injuredPlayer, 'en') : '';
  const starEn = topStar ? displayPlayerName(topStar, 'en') : 'your star forward';
  const userStadEn = displayStadium(userClub.stadiumName, 'en');
  const oppStadEn = displayStadium(oppClub.stadiumName, 'en');
  const oppMgrNameEn = oppClub.aiManager?.name ?? `${oppShortEn} boss`;

  const questions: PressQuestionItem[] = [
    {
      reporter: 'Alex Bell',
      outlet: 'BBC Sport',
      question: t(
        `主教练先生，本场对阵 ${oppClub.name}（${isHome ? '主场作战' : '客场挑战'}），您对本场强强对话的备战预期如何？`,
        `Boss, facing ${oppEn} ${isHome ? 'at home' : 'away from home'}, what are your expectations heading into this clash?`
      ),
      choices: [
        {
          label: t(
            '“我们尊重对手，但全队早已做好全取三分的战术准备！”',
            '"We respect them, but the squad is fully prepared to take all three points!"'
          ),
          effectText: t(
            '全队士气 +3 · 俱乐部影响力 +1',
            'Squad Morale +3 · Club Influence +1'
          ),
          moraleDelta: 3,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 1
        },
        {
          label: t(
            '“这将是一场艰难的消耗战，保持防守阵型紧凑比一切都重要。”',
            '"It will be a tough battle. Staying compact defensively matters more than anything."'
          ),
          effectText: t(
            '董事会信心 +2 · 士气 +1',
            'Board Confidence +2 · Squad Morale +1'
          ),
          moraleDelta: 1,
          confidenceDelta: 2,
          reputationDelta: 0
        },
        {
          label: t(
            '“以我们的阵容实力，只要正常踢出节奏胜利顺理成章。”',
            '"With the quality in this squad, if we play our natural game the result will follow."'
          ),
          effectText: t(
            '声望 +1 · 士气 +1（媒体热议）',
            'Reputation +1 · Morale +1 (Talking point)'
          ),
          moraleDelta: 1,
          confidenceDelta: -1,
          reputationDelta: 1,
          influenceDelta: 2
        }
      ]
    },
    {
      reporter: t('马特奥·莫雷托', 'Matteo Moretto'),
      outlet: 'Sky Sports',
      question: injuredPlayer
        ? t(
            `队内 ${injuredPlayer.name} 目前因伤缺阵（预计还需 ${injuredPlayer.injuryDays} 天），这会打乱您的首发部署吗？`,
            `${injEn} is currently out injured (around ${injuredPlayer.injuryDays} day(s) left). Does that disrupt your starting XI plans?`
          )
        : t(
            `目前全队伤病控制良好、大名单几乎全员齐整，这是否让您在排兵布阵上显得格外从容？`,
            `With almost a fully fit squad available, does that give you extra confidence heading into team selection?`
          ),
      choices: injuredPlayer
        ? [
            {
              label: t(
                `“${injuredPlayer.name} 的缺席确实是损失，但替补席上的年轻人已准备好挺身而出！”`,
                `"Missing ${injEn} is a blow, but the players waiting on the bench are ready to step up!"`
              ),
              effectText: t(
                '全队士气 +3 · 青训/替补受鼓舞',
                'Squad Morale +3 · Fringe players inspired'
              ),
              moraleDelta: 3,
              confidenceDelta: 1,
              reputationDelta: 0
            },
            {
              label: t(
                '“医疗组和教练组正密切配合，我们具备足够的战术方案填补空缺。”',
                '"Our medical and coaching staff are aligned, and we have enough tactical solutions to cover."'
              ),
              effectText: t(
                '董事会信心 +2 · 声望 +1',
                'Board Confidence +2 · Reputation +1'
              ),
              moraleDelta: 1,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
        : [
            {
              label: t(
                '“感谢队医与体能团队的辛勤付出，健康的阵容是我们冲刺的底气！”',
                '"Credit to our physios and sports scientists — a healthy squad gives us real momentum!"'
              ),
              effectText: t(
                '全队士气 +2 · 董事会信心 +1',
                'Squad Morale +2 · Board Confidence +1'
              ),
              moraleDelta: 2,
              confidenceDelta: 1,
              reputationDelta: 0
            },
            {
              label: t(
                '“竞争上岗会极其激烈，每位球员都必须在训练中拼尽全力。”',
                '"Competition for places is fierce. Every player has to earn their shirt in training."'
              ),
              effectText: t(
                '董事会信心 +2 · 声望 +1',
                'Board Confidence +2 · Reputation +1'
              ),
              moraleDelta: 0,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
    },
    {
      reporter: t('张远', 'Zhang Yuan'),
      outlet: t('懂球帝驻欧前线', 'Dongqiudi Europe Desk'),
      question: t(
        `外界非常关注 ${topStar?.name ?? '核心攻击手'} 本场的状态表现，您会围绕他设计怎样的赛前针对性战术？`,
        `All eyes are on ${starEn} today. How have you shaped your game plan around him?`
      ),
      choices: [
        {
          label: t(
            `“${topStar?.name ?? '核心球员'} 拥有决定比赛的瞬间天赋，我们会为他拉开肋部空间。”`,
            `"${starEn} has match-winning quality, and we'll look to open up the half-spaces for him."`
          ),
          effectText: t(
            '全队士气 +2 · 声望 +1',
            'Squad Morale +2 · Reputation +1'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        },
        {
          label: t(
            '“足球是 11 个人的整体艺术，我更看重全队攻防一体、不依赖单一球星。”',
            '"Football is a team game of eleven. We defend and attack as a unit without relying on one star."'
          ),
          effectText: t(
            '全队士气 +2 · 董事会信心 +1',
            'Squad Morale +2 · Board Confidence +1'
          ),
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: t('卢卡·费拉里', 'Luca Ferrari'),
      outlet: t('欧陆战术观察报', 'European Tactical Observer'),
      question: t(
        `谈谈对手主帅 ${oppClub.aiManager?.name ?? `${oppClub.shortName}教练`} 的体系吧，您认为本场破局的关键在于哪片区域？`,
        `Looking at ${oppMgrNameEn}'s setup, which zone of the pitch do you think will decide the match?`
      ),
      choices: [
        {
          label: t(
            '“中场争夺与由守转攻的 5 秒反抢将直接决定比赛走势。”',
            '"The midfield duel and the five-second counter-press in transition will swing this game."'
          ),
          effectText: t(
            '战术声望 +1 · 董事会信心 +1',
            'Reputation +1 · Board Confidence +1'
          ),
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: t(
            '“赛前不方便透露具体针对方案，答案会在开哨后球场上揭晓。”',
            '"I won\'t give away our exact plan before kick-off — you\'ll see it once the whistle blows."'
          ),
          effectText: t(
            '媒体热度 +1 · 商业影响力 +1',
            'Squad Morale +1 · Club Influence +1'
          ),
          moraleDelta: 1,
          confidenceDelta: 0,
          reputationDelta: 0,
          influenceDelta: 1
        }
      ]
    },
    {
      reporter: t('克莱尔·杜波依斯', 'Claire Dubois'),
      outlet: t('队报 / L’Équipe', 'L’Équipe'),
      question: isHome
        ? t(
            `今晚主场${userClub.stadiumName}将座无虚席，开赛前有什么话想对看台上数万名支持者说？`,
            `${userStadEn} will be packed tonight. What is your message to the supporters in the stands?`
          )
        : t(
            `客场远征 ${oppClub.stadiumName} 氛围向来狂热，球队将如何应对客场哨声与压力？`,
            `${oppStadEn} is always an intimidating away ground. How will the team handle the atmosphere and pressure?`
          ),
      choices: [
        {
          label: t(
            '“无论主客场，只要球迷始终站在我们身后，球队就会战斗到第 90 分钟最后一秒！”',
            '"Home or away, when the fans stay behind us, this team will fight until the final whistle!"'
          ),
          effectText: t(
            '全队士气 +2 · 商业影响力 +2',
            'Squad Morale +2 · Club Influence +2'
          ),
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 2
        },
        {
          label: t(
            '“球迷只需要尽情呐喊，把胜负重担交到我和场上小伙子肩上。”',
            '"The supporters just need to bring the noise — leave the pressure to me and the lads."'
          ),
          effectText: t(
            '声望 +1 · 士气 +2',
            'Reputation +1 · Squad Morale +2'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        }
      ]
    }
  ];

  return {
    id: uid('press_pre'),
    fixtureId: fixture.id,
    phase: 'pre_match',
    title: t(
      `赛前新闻发布会：${userClub.shortName} VS ${oppClub.shortName}`,
      `Pre-Match Press Conference: ${userShortEn} vs ${oppShortEn}`
    ),
    subtitle: t(
      `${fixture.competitionName} · ${formatChineseDate(fixture.date)} · 5题直击`,
      `${compEn} · ${formatDateLocalized(fixture.date, 'en')} · 5 Questions`
    ),
    questions,
    completed: false
  };
}

/**
 * Generates an authentic 5-question POST-MATCH Press Conference strictly grounded in what JUST happened.
 */
export function createPostMatchPressConference(
  state: GameState,
  fixture: Fixture,
  match: LiveMatchState
): PressConferenceSession {
  const userClub = state.clubs[state.userClubId];
  const isUserHome = fixture.homeClubId === userClub.id;
  const oppClub = state.clubs[isUserHome ? fixture.awayClubId : fixture.homeClubId];
  const userGoals = isUserHome ? match.homeScore : match.awayScore;
  const oppGoals = isUserHome ? match.awayScore : match.homeScore;
  const won = userGoals > oppGoals || match.penaltiesResult?.winnerId === userClub.id;
  const drew = userGoals === oppGoals && !match.penaltiesResult;

  const userMps = isUserHome ? match.homePlayers : match.awayPlayers;
  const mvp = [...userMps].sort((a, b) => b.rating - a.rating)[0];
  const redCardEvt = match.events.find((e) => e.type === 'red');
  const penEvt = match.events.find((e) => e.type === 'penalty_scored' || e.type === 'penalty_missed');

  const resultScoreText = `${match.homeScore}-${match.awayScore}`;
  const userShortEn = displayClubName(userClub, true, 'en');
  const oppShortEn = displayClubName(oppClub, true, 'en');
  const compEn = displayLeague(fixture.competitionName, 'en');
  const mvpPlayerObj = mvp ? state.players[mvp.playerId] : undefined;
  const mvpEn = mvpPlayerObj ? displayPlayerName(mvpPlayerObj, 'en') : mvp?.name ?? 'your standout performer';

  const questions: PressQuestionItem[] = [
    {
      reporter: 'Alex Bell',
      outlet: 'BBC Sport',
      question: won
        ? t(
            `恭喜拿到 ${resultScoreText} 的胜利！赛后更衣室气氛如何，您觉得球队今天赢在哪里？`,
            `Congratulations on the ${resultScoreText} win! What's the mood in the dressing room and where was the game won?`
          )
        : drew
          ? t(
              `${resultScoreText} 握手言和，您对这 1 分的赛果感到满意，还是觉得本有机会全取三分？`,
              `It finished ${resultScoreText}. Are you satisfied with a point, or did you feel all three were there for the taking?`
            )
          : t(
              `面对 ${resultScoreText} 的失利结果，您认为球队今天暴露出的最核心短板是什么？`,
              `After a ${resultScoreText} defeat, what do you think was the main area where your team fell short today?`
            ),
      choices: won
        ? [
            {
              label: t(
                '“功劳属于场上拼抢的每一位球员，从防线到锋线的整体性做得无可挑剔！”',
                '"All credit goes to every player on the pitch — from back to front our teamwork was spotless!"'
              ),
              effectText: t(
                '全队士气 +4 · 董事会信心 +2',
                'Squad Morale +4 · Board Confidence +2'
              ),
              moraleDelta: 4,
              confidenceDelta: 2,
              reputationDelta: 0
            },
            {
              label: t(
                '“胜利固然开心，但我们下半场还有几处机会处理可以更冷静，回去要复盘。”',
                '"Happy with the win, though we can be calmer in the final third after the break. We\'ll review it."'
              ),
              effectText: t(
                '董事会信心 +2 · 主帅声望 +1',
                'Board Confidence +2 · Reputation +1'
              ),
              moraleDelta: 1,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
        : drew
          ? [
              {
                label: t(
                  '“比赛强度很高，这一分是全队咬牙拼回来的，但我们确实配得上更多机会。”',
                  '"High intensity out there. The lads fought hard for that point, though we probably deserved more."'
                ),
                effectText: t(
                  '全队士气 +2 · 董事会信心 +1',
                  'Squad Morale +2 · Board Confidence +1'
                ),
                moraleDelta: 2,
                confidenceDelta: 1,
                reputationDelta: 0
              },
              {
                label: t(
                  '“错失了一些门前良机略显遗憾，不过防守纪律和客场韧性值得肯定。”',
                  '"Frustrating to miss a few big chances, but our defensive discipline and grit deserve credit."'
                ),
                effectText: t(
                  '董事会信心 +2 · 主帅声望 +1',
                  'Board Confidence +2 · Reputation +1'
                ),
                moraleDelta: 1,
                confidenceDelta: 2,
                reputationDelta: 1
              }
            ]
          : [
              {
                label: t(
                  '“所有战术安排的责任由我个人承担，球员们已经倾其所有，请把批评对着我来。”',
                  '"I take full responsibility for the setup. The players gave everything — aim the criticism at me."'
                ),
                effectText: t(
                  '全队士气 +3 · 声望 +1 · 董事会 -1',
                  'Squad Morale +3 · Reputation +1 · Board -1'
                ),
                moraleDelta: 3,
                confidenceDelta: -1,
                reputationDelta: 1
              },
              {
                label: t(
                  '“这场比赛敲响了警钟，我们在门前终结与专注度上必须马上加练修正。”',
                  '"That\'s a wake-up call. We have to sharpen our finishing and concentration right away on the training pitch."'
                ),
                effectText: t(
                  '董事会信心 +2 · 士气 -1',
                  'Board Confidence +2 · Squad Morale -1'
                ),
                moraleDelta: -1,
                confidenceDelta: 2,
                reputationDelta: 0
              }
            ]
    },
    {
      reporter: t('马特奥·莫雷托', 'Matteo Moretto'),
      outlet: 'Sky Sports',
      question: t(
        `本场我方最佳球员 ${mvp?.name ?? '核心队员'} 打出了 ${mvp?.rating.toFixed(1) ?? '7.5'} 分的赛后高分，您如何评价他的发挥？`,
        `Your top performer ${mvpEn} earned a ${mvp?.rating.toFixed(1) ?? '7.5'} rating today. How do you assess his display?`
      ),
      choices: [
        {
          label: t(
            `“${mvp?.name ?? '他'} 今天就是世界级水准的体现，在关键时刻带动了全队！”`,
            `"${mvpEn} delivered a world-class performance today and lifted the whole team in key moments!"`
          ),
          effectText: t(
            '全队士气 +2 · 商业影响力 +1',
            'Squad Morale +2 · Club Influence +1'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 0,
          influenceDelta: 1
        },
        {
          label: t(
            '“个人的耀眼表现离不开身后队友的掩护与支持，我更看重集体的协同。”',
            '"Individual brilliance only happens with teammates doing the hard yards behind him. Collective work comes first."'
          ),
          effectText: t(
            '全队士气 +2 · 董事会信心 +1',
            'Squad Morale +2 · Board Confidence +1'
          ),
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: t('大卫·奥恩斯坦', 'David Ornstein'),
      outlet: 'The Athletic',
      question: redCardEvt
        ? t(
            `场上出现的红牌判罚彻底改变了平衡，您对主裁判今天的尺度有何看法？`,
            `The red card completely swung the balance of the match. What did you make of the referee's decision?`
          )
        : penEvt
          ? t(
              `比赛中的点球判罚成为左右势头的关键瞬间，赛后如何看待裁判的判罚决定？`,
              `The penalty call became the turning point today. How do you view the referee's call after the whistle?`
            )
          : t(
              `全场比赛两队预期进球对比 ${match.homeXG.toFixed(2)} : ${match.awayXG.toFixed(2)}，您如何解读这个数据体现出的比赛内容？`,
              `The match finished with expected goals at ${match.homeXG.toFixed(2)} to ${match.awayXG.toFixed(2)}. What does that tell you about the performance?`
            ),
      choices: [
        {
          label: t(
            '“足球就是由细节和关键瞬间组成的，我们要学会适应任何突发局势并控制情绪。”',
            '"Football is decided by fine margins and big moments. We have to adapt and stay composed."'
          ),
          effectText: t(
            '声望 +1 · 董事会信心 +1',
            'Reputation +1 · Board Confidence +1'
          ),
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: t(
            '“有些环节确实值得赛后技术组回看复核，但我绝不找借口，只会向前看。”',
            '"A few calls are worth reviewing with the video team, but I don\'t make excuses — we move forward."'
          ),
          effectText: t(
            '全队士气 +2 · 媒体公关稳健',
            'Squad Morale +2 · Measured PR'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: t('张远', 'Zhang Yuan'),
      outlet: t('懂球帝战地记者', 'Dongqiudi Pitchside'),
      question: t(
        `今天的临场换人和下半场调整，原本是出于怎样的场上局面考虑？`,
        `What was your thinking behind the second-half substitutions and tactical adjustments today?`
      ),
      choices: [
        {
          label: t(
            '“我们需要用新鲜体力维持边路冲刺与中场拦截强度，替补登场起到了应有效果。”',
            '"We needed fresh legs to keep our wide runs and midfield pressing sharp, and the subs delivered."'
          ),
          effectText: t(
            '全队士气 +1 · 声望 +1',
            'Squad Morale +1 · Reputation +1'
          ),
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: t(
            '“对手的变阵速度很快，我们在场边也实时给出了针锋相对的对策。”',
            '"The opposition adjusted quickly, so we countered from the touchline in real time."'
          ),
          effectText: t(
            '董事会信心 +1 · 影响 +1',
            'Board Confidence +1 · Influence +1'
          ),
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 1
        }
      ]
    },
    {
      reporter: t('克莱尔·杜波依斯', 'Claire Dubois'),
      outlet: t('欧洲体育前线', 'Eurosport Frontline'),
      question: t(
        `这场 ${fixture.competitionName} 对决结束后，接下来一周您的训练重点和轮换思路会是什么？`,
        `With this ${compEn} fixture in the books, what are your training priorities and rotation plans for the week ahead?`
      ),
      choices: [
        {
          label: t(
            '“首要任务是体能康复恢复，同时有针对性地打磨射门效率与防守落位细节。”',
            '"Recovery comes first, then targeted work on finishing efficiency and defensive spacing."'
          ),
          effectText: t(
            '全队士气 +2 · 董事会信心 +1',
            'Squad Morale +2 · Board Confidence +1'
          ),
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        },
        {
          label: t(
            '“我们会立刻把目光锁定在下一轮对手身上，保持饥饿感继续前进！”',
            '"Our eyes are straight onto the next opponent. Stay hungry and keep pushing forward!"'
          ),
          effectText: t(
            '全队士气 +2 · 声望 +1',
            'Squad Morale +2 · Reputation +1'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        }
      ]
    }
  ];

  return {
    id: uid('press_post'),
    fixtureId: fixture.id,
    phase: 'post_match',
    title: t(
      `赛后新闻发布会：${userClub.shortName} ${resultScoreText} ${oppClub.shortName}`,
      `Post-Match Press Conference: ${userShortEn} ${resultScoreText} ${oppShortEn}`
    ),
    subtitle: t(
      `${fixture.competitionName} · 赛后 5 题媒体直击`,
      `${compEn} · 5 Post-Match Questions`
    ),
    questions,
    completed: false
  };
}

export function answerPressConferenceQuestion(
  state: GameState,
  sessionId: string,
  questionIdx: number,
  choiceIdx: number
): { ok: boolean; allDone: boolean; message: string } {
  const session = (state.pendingPressConferences ?? []).find((s) => s.id === sessionId);
  if (!session) {
    return { ok: false, allDone: false, message: t('发布会场次不存在。', 'Press conference session not found.') };
  }
  const q = session.questions[questionIdx];
  if (!q || q.answeredIndex !== undefined) {
    return { ok: false, allDone: false, message: t('该问题已作答。', 'This question has already been answered.') };
  }
  const choice = q.choices[choiceIdx];
  if (!choice) return { ok: false, allDone: false, message: t('无效选项。', 'Invalid choice.') };

  q.answeredIndex = choiceIdx;
  const club = state.clubs[state.userClubId];
  const mediaBonus = (state.manager.attributes.mediaHandling ?? 10) >= 13 ? 1 : 0;

  club.boardConfidence = clamp(club.boardConfidence + choice.confidenceDelta, 10, 100);
  club.influence = clamp((club.influence ?? club.reputation) + (choice.influenceDelta ?? 0) + mediaBonus, 10, 100);
  state.manager.reputation = clamp(state.manager.reputation + choice.reputationDelta, 1, 99);
  for (const p of Object.values(state.players)) {
    if (p.clubId === club.id) {
      p.morale = clamp(p.morale + choice.moraleDelta, 15, 100);
    }
  }

  const allDone = session.questions.every((item) => item.answeredIndex !== undefined);
  if (allDone) {
    session.completed = true;
    state.pendingPressConferences = (state.pendingPressConferences ?? []).filter(
      (s) => s.id !== sessionId
    );
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(`媒体纪要：${session.title}`, `Press Transcript: ${session.title}`),
      subtitle: t(
        `${state.manager.name} 完成全部 5 轮媒体提问`,
        `${state.manager.name} fielded all 5 media questions`
      ),
      senderName: t('跟队媒体联合报道', 'Press Pack Pool Report'),
      senderRole:
        session.phase === 'pre_match'
          ? t('赛前发布厅实录', 'Pre-Match Press Room')
          : t('赛后新闻发布厅实录', 'Post-Match Press Room'),
      body: t(
        `${state.manager.name} 在发布厅冷静应对了 5 家权威媒体的连续发问，展现出了成熟名帅的舆论掌控力。`,
        `${state.manager.name} handled five consecutive questions from leading outlets with composure, keeping full control of the narrative.`
      ),
      paragraphs: session.questions.map((qq, i) =>
        t(
          `Q${i + 1}[${qq.outlet}]：${qq.question} → 回应：${qq.choices[qq.answeredIndex!].label}`,
          `Q${i + 1} [${qq.outlet}]: ${qq.question} → Reply: ${qq.choices[qq.answeredIndex!].label}`
        )
      ),
      relatedClubIds: [club.id],
      relatedFixtureId: session.fixtureId,
      category: 'press',
      read: false
    });
  }

  return { ok: true, allDone, message: choice.effectText };
}

/**
 * Delegates an entire pending Pre-Match or Post-Match Press Conference to the Assistant Manager (Req #8).
 */
export function delegatePressConferenceToAssistant(
  state: GameState,
  sessionId: string
): { ok: boolean; message: string } {
  const session = (state.pendingPressConferences ?? []).find((s) => s.id === sessionId);
  if (!session) return { ok: false, message: t('该新闻发布会已结束。', 'This press conference has already ended.') };

  const club = state.clubs[state.userClubId];
  const assistant = Object.values(state.staff).find(
    (s) => s.clubId === club.id && s.role === 'assistant'
  );
  const assistantName = assistant?.name ?? t('首席助理教练', 'Assistant Manager');
  const qualityBias = assistant ? (assistant.attributes.motivating + assistant.attributes.coaching) / 2 : 11;

  let moraleNet = 0;
  let confNet = 0;
  let repNet = 0;
  const qaLog: string[] = [];

  for (let i = 0; i < session.questions.length; i++) {
    const q = session.questions[i];
    if (q.answeredIndex !== undefined) continue;
    // Assistant picks steady / constructive choice weighted by coaching quality
    const scored = q.choices.map((c, idx) => ({
      idx,
      score: c.moraleDelta * 1.2 + c.confidenceDelta * 1.3 + c.reputationDelta * 1.5
    }));
    scored.sort((a, b) => b.score - a.score);
    const chosenIdx = qualityBias >= 13 || scored.length === 1 ? scored[0].idx : scored[Math.min(1, scored.length - 1)].idx;
    q.answeredIndex = chosenIdx;
    const ch = q.choices[chosenIdx];
    moraleNet += ch.moraleDelta;
    confNet += ch.confidenceDelta;
    repNet += ch.reputationDelta;
    qaLog.push(
      t(
        `Q${i + 1}[${q.outlet}]：${q.question} → 助教回应：${ch.label}`,
        `Q${i + 1} [${q.outlet}]: ${q.question} → Assistant Reply: ${ch.label}`
      )
    );
  }

  const moraleApplied = Math.round(moraleNet * 0.7);
  const confApplied = Math.round(confNet * 0.7);
  club.boardConfidence = clamp(club.boardConfidence + confApplied, 10, 100);
  state.manager.reputation = clamp(state.manager.reputation + Math.round(repNet * 0.6), 1, 99);
  for (const p of Object.values(state.players)) {
    if (p.clubId === club.id) {
      p.morale = clamp(p.morale + moraleApplied, 15, 100);
    }
  }

  session.completed = true;
  state.pendingPressConferences = (state.pendingPressConferences ?? []).filter(
    (s) => s.id !== sessionId
  );

  const moraleSign = moraleNet >= 0 ? `+${moraleApplied}` : `${moraleApplied}`;
  const confSign = confNet >= 0 ? `+${confApplied}` : `${confApplied}`;
  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(`🎙️ 助教代为出席：${session.title}`, `🎙️ Assistant Covered: ${session.title}`),
    subtitle: t(
      `${assistantName} 替主教练完成 5 题媒体回应`,
      `${assistantName} handled all 5 questions for the manager`
    ),
    senderName: assistantName,
    senderRole: t('助理教练发布会汇报', 'Assistant Press Summary'),
    body: t(
      `按照您的委托，${assistantName} 今日代表俱乐部出席了本场${
        session.phase === 'pre_match' ? '赛前' : '赛后'
      }新闻发布会，总体基调稳健得体（全队士气 ${moraleSign} · 董事会信心 ${confSign}）。`,
      `As requested, ${assistantName} represented the club at today's ${
        session.phase === 'pre_match' ? 'pre-match' : 'post-match'
      } press conference with a measured tone (Squad Morale ${moraleSign} · Board Confidence ${confSign}).`
    ),
    paragraphs: qaLog,
    relatedClubIds: [club.id],
    relatedFixtureId: session.fixtureId,
    category: 'press',
    read: false
  });

  return {
    ok: true,
    message: t(
      `已委托 ${assistantName} 代为完成本场新闻发布会！`,
      `Delegated the press conference to ${assistantName}!`
    )
  };
}

/**
 * Generates Monthly Club Data Analytics + CA/PA Curve + Player Market Value Fluctuation Reports (1st of every month!)
 */
export function runMonthlyAnalyticsAndValuationUpdate(state: GameState): void {
  const [, month] = state.currentDate.split('-').map(Number);
  const seasonCode = `${String(state.season).slice(-2)}/${String(state.season + 1).slice(-2)}`;
  const monthTag = `${seasonCode}·${month}月`;
  // Bi-monthly valuation adjustment window (Req #7): Sep, Nov, Jan, Mar, May
  const isValuationCycle = month % 2 === 1 && month !== 7;

  const userRisers: { name: string; nameEn: string; id: string; delta: number; val: number; note: string; noteEn: string }[] = [];
  const userFallers: { name: string; nameEn: string; id: string; delta: number; val: number; note: string; noteEn: string }[] = [];

  if (isValuationCycle) {
    for (const p of Object.values(state.players)) {
      const prevVal = p.marketValue;
      const formulaVal = calculateMarketValue(
        p.ca,
        p.pa,
        p.age,
        p.seasonStats,
        p.position,
        Math.max(0, p.contractEndSeason - state.season)
      );
      // Smoothly evolve anchored real Transfermarkt market values instead of crashing to formula baseline
      const nextVal = Math.max(
        100_000,
        Math.round((prevVal * 0.75 + formulaVal * 0.25) / 50_000) * 50_000
      );
      const delta = nextVal - prevVal;
      p.valueDelta = delta;
      p.marketValue = nextVal;

      if (p.clubId === state.userClubId || Math.abs(delta) >= 500_000) {
        const last = p.valueHistory[p.valueHistory.length - 1];
        if (last && last.label.startsWith(seasonCode)) {
          if (p.valueHistory.length < 7 && Math.abs(delta) >= 400_000) {
            p.valueHistory.push({ label: monthTag, value: nextVal });
          } else {
            last.value = nextVal;
          }
        } else {
          p.valueHistory.push({ label: monthTag, value: nextVal });
        }
        if (p.valueHistory.length > 8) p.valueHistory.shift();
      }

      if (p.clubId === state.userClubId && !p.isYouth) {
        const avg = p.seasonStats.ratingCount > 0 ? (p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2) : '-';
        if (delta > 0) {
          userRisers.push({
            name: p.name,
            nameEn: displayPlayerName(p, 'en'),
            id: p.id,
            delta,
            val: nextVal,
            note: `${p.age}岁 · 均分${avg}`,
            noteEn: `Age ${p.age} · Avg ${avg}`
          });
        } else if (delta < 0) {
          userFallers.push({
            name: p.name,
            nameEn: displayPlayerName(p, 'en'),
            id: p.id,
            delta,
            val: nextVal,
            note: `${p.age}岁 · 均分${avg}`,
            noteEn: `Age ${p.age} · Avg ${avg}`
          });
        }
      }
    }

    userRisers.sort((a, b) => b.delta - a.delta);
    userFallers.sort((a, b) => a.delta - b.delta);
  }

  const userClub = state.clubs[state.userClubId];
  const userClubEn = displayClubName(userClub, false, 'en');
  const userShortEn = displayClubName(userClub, true, 'en');
  const league = state.leagues[userClub.leagueId];
  const leagueEn = displayLeague(league, 'en') || 'league';
  const monthNamesEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthEn = monthNamesEn[Math.max(0, Math.min(11, month - 1))];
  const tableRows = league ? sortStandings(Object.values(state.standings[league.id] ?? {})) : [];
  const rank = tableRows.findIndex((r) => r.clubId === userClub.id) + 1;
  const myRow = tableRows[rank - 1];

  const userSquad = Object.values(state.players).filter((p) => p.clubId === userClub.id);
  const firstTeam = userSquad.filter((p) => !p.isYouth && p.seasonStats.appearances >= 1);
  const bestForm = [...firstTeam]
    .filter((p) => p.seasonStats.ratingCount > 0)
    .sort((a, b) => b.seasonStats.ratingSum / b.seasonStats.ratingCount - a.seasonStats.ratingSum / a.seasonStats.ratingCount)
    .slice(0, 3);
  const lowForm = [...firstTeam]
    .filter((p) => p.seasonStats.ratingCount >= 2)
    .sort((a, b) => a.seasonStats.ratingSum / a.seasonStats.ratingCount - b.seasonStats.ratingSum / b.seasonStats.ratingCount)
    .slice(0, 2);
  const caGrowers = userSquad
    .filter((p) => (p.caDelta ?? 0) > 0)
    .sort((a, b) => (b.caDelta ?? 0) - (a.caDelta ?? 0))
    .slice(0, 4);

  const xgPerMatch =
    myRow && myRow.played > 0
      ? ((myRow.shotsOnTarget ?? myRow.goalsFor * 2.5) / myRow.played).toFixed(1)
      : '-';

  // Monthly Report #1: Team Performance + CA/PA Analytics Report
  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `📊 ${month}月俱乐部数据分析与战术成长月报`,
      `📊 ${monthEn} Monthly Analytics & Development Report`
    ),
    subtitle: t(
      `${userClub.name} · 联赛第${rank || '-'}名 · 战术熟练度 ${Math.round(userClub.tacticalFamiliarity)}%`,
      `${userClubEn} · #${rank || '-'} in league · Tactical Familiarity ${Math.round(userClub.tacticalFamiliarity)}%`
    ),
    senderName: t(`${userClub.shortName} 数据分析实验室`, `${userShortEn} Analytics Lab`),
    senderRole: t('首席分析师简报', 'Chief Analyst Briefing'),
    body: t(
      `本月综合数据出炉：${userClub.name} 目前在 ${league?.name ?? '联赛'} 排名第 ${
        rank || '-'
      } 位${myRow ? `（${myRow.won}胜${myRow.drawn}平${myRow.lost}负，进${myRow.goalsFor}失${myRow.goalsAgainst}）` : ''}，场均射正 ${xgPerMatch} 次。`,
      `This month's data is in: ${userClubEn} sit #${
        rank || '-'
      } in the ${leagueEn}${myRow ? ` (${myRow.won}W-${myRow.drawn}D-${myRow.lost}L, GF ${myRow.goalsFor} / GA ${myRow.goalsAgainst})` : ''}, averaging ${xgPerMatch} shots on target per match.`
    ),
    paragraphs: [
      bestForm.length > 0
        ? t(
            `【队内高光榜】表现最佳球员：${bestForm
              .map(
                (p) =>
                  `${p.name}(均分 ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)}, ${p.seasonStats.goals}球${p.seasonStats.assists}助)`
              )
              .join('、')}。`,
            `[Top Performers] Standouts: ${bestForm
              .map(
                (p) =>
                  `${displayPlayerName(p, 'en')} (avg ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)}, ${p.seasonStats.goals}G ${p.seasonStats.assists}A)`
              )
              .join(', ')}.`
          )
        : t(
            `【队内高光榜】赛事刚起步，样本持续积累中。`,
            `[Top Performers] Season is still young — sample sizes are building.`
          ),
      lowForm.length > 0
        ? t(
            `【低迷预警】近期评分偏低需关注：${lowForm
              .map(
                (p) =>
                  `${p.name}(均分 ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)})`
              )
              .join('、')}，建议针对性调整位置或训练负荷。`,
            `[Form Watch] Recent ratings to monitor: ${lowForm
              .map(
                (p) =>
                  `${displayPlayerName(p, 'en')} (avg ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)})`
              )
              .join(', ')}. Consider tweaking their role or training load.`
          )
        : t(
            `【状态监控】全队出战球员整体表现较为稳定。`,
            `[Form Watch] Overall performances across the squad remain steady.`
          ),
      caGrowers.length > 0
        ? t(
            `【CA/PA 成长曲线】近期训练及实战收获提升的新星：${caGrowers
              .map((p) => `${p.name}(CA ${p.ca} ▲+${p.caDelta})`)
              .join('、')}。`,
            `[Development Curve] Players making recent gains: ${caGrowers
              .map((p) => `${displayPlayerName(p, 'en')} (CA ${p.ca} ▲+${p.caDelta})`)
              .join(', ')}.`
          )
        : t(
            `【CA/PA 成长曲线】年轻球员持续打磨中，实战出场时间与导师传帮带将加速成长。`,
            `[Development Curve] Youngsters are continuing to progress — match minutes and mentoring will accelerate growth.`
          ),
      t(
        `【教练组建议】当前战术熟练度 ${Math.round(userClub.tacticalFamiliarity)}%，商业影响力 ${
          userClub.influence ?? userClub.reputation
        }。${userClub.tacticalFamiliarity < 70 ? '建议多安排战术演练以减少场上失误。' : '阵型配合日渐纯熟，可酌情针对强敌微调心态！'}`,
        `[Coaching Note] Tactical familiarity is ${Math.round(userClub.tacticalFamiliarity)}% and club influence is ${
          userClub.influence ?? userClub.reputation
        }. ${userClub.tacticalFamiliarity < 70 ? 'Schedule extra tactical sessions to cut down on unforced errors.' : 'Shape cohesion looks sharp — feel free to tweak mentality against tough opponents!'}`
      )
    ],
    relatedClubIds: [userClub.id],
    relatedPlayerIds: bestForm.map((p) => p.id),
    category: 'analytics',
    importance: 'normal',
    read: false
  });

  // Bi-Monthly Report #2: Squad Valuation Risers & Fallers (Every 2 Months ONLY - Req #7!)
  if (isValuationCycle) {
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `💹 ${month}月双月队内球员身价评估更新`,
        `💹 ${monthEn} Bi-Monthly Squad Valuation Update`
      ),
      subtitle: t(
        `两个月定期重估 · 升值 ${userRisers.length} 人 · 贬值 ${userFallers.length} 人`,
        `Scheduled bi-monthly review · ${userRisers.length} risers · ${userFallers.length} fallers`
      ),
      senderName: t('转会市场估值中心', 'Market Valuation Centre'),
      senderRole: t('Transfermarkt 双月评估', 'Transfermarkt Bi-Monthly Update'),
      body: t(
        `历经近两个月的赛事出场与表现考核，${userClub.shortName} 最新一期全队球员市场身价完成官方重估！`,
        `Following two months of competitive action and form evaluation, ${userShortEn}'s latest squad market valuations have been officially updated.`
      ),
      paragraphs: [
        t(
          `【📈 身价上涨榜单】${
            userRisers.length > 0
              ? userRisers
                  .slice(0, 4)
                  .map((r) => `${r.name} +${formatMoney(r.delta)} → ${formatMoney(r.val)}（${r.note}）`)
                  .join('；')
              : '本周期暂无明显涨幅球员。'
          }`,
          `[📈 Top Risers] ${
            userRisers.length > 0
              ? userRisers
                  .slice(0, 4)
                  .map((r) => `${r.nameEn} +${formatMoney(r.delta)} → ${formatMoney(r.val)} (${r.noteEn})`)
                  .join('; ')
              : 'No notable market value increases this cycle.'
          }`
        ),
        t(
          `【📉 身价回落榜单】${
            userFallers.length > 0
              ? userFallers
                  .slice(0, 4)
                  .map((f) => `${f.name} -${formatMoney(Math.abs(f.delta))} → ${formatMoney(f.val)}（${f.note}）`)
                  .join('；')
              : '本周期无人身价大幅下跌。'
          }`,
          `[📉 Top Fallers] ${
            userFallers.length > 0
              ? userFallers
                  .slice(0, 4)
                  .map((f) => `${f.nameEn} -${formatMoney(Math.abs(f.delta))} → ${formatMoney(f.val)} (${f.noteEn})`)
                  .join('; ')
              : 'No major value drops recorded this cycle.'
          }`
        )
      ],
      relatedClubIds: [userClub.id],
      relatedPlayerIds: [...userRisers.slice(0, 2).map((x) => x.id), ...userFallers.slice(0, 2).map((x) => x.id)],
      category: 'analytics',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'squad',
      actionLabel: t('查看全队最新身价', 'View Updated Squad Values')
    });
  }
}

/**
 * Generates ambient headlines & followed-club/player stories during the week (Req #20, #25, #29).
 */
export function generateFollowedAndAmbientNews(state: GameState): void {
  // 1. Followed Clubs updates
  for (const cid of (state.followedClubIds ?? []).slice(0, 3)) {
    const club = state.clubs[cid];
    if (!club || cid === state.userClubId) continue;
    const recent = state.fixtures
      .filter((f) => f.played && (f.homeClubId === cid || f.awayClubId === cid))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (recent && Math.random() < 0.45) {
      const oppId = recent.homeClubId === cid ? recent.awayClubId : recent.homeClubId;
      const opp = state.clubs[oppId];
      const clubEn = displayClubName(club, false, 'en');
      const clubShortEn = displayClubName(club, true, 'en');
      const oppShortEn = opp ? displayClubName(opp, true, 'en') : '';
      const compEn = displayLeague(recent.competitionName, 'en');
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `★ 关注动态：${club.shortName} ${recent.homeGoals}-${recent.awayGoals} ${opp?.shortName ?? ''}`,
          `★ Watchlist: ${clubShortEn} ${recent.homeGoals}-${recent.awayGoals} ${oppShortEn}`
        ),
        subtitle: t(
          `主帅 ${club.aiManager?.name ?? '教练组'} · 帅位稳固度 ${club.aiManager?.jobSecurity ?? 75}%`,
          `Manager ${club.aiManager?.name ?? 'Staff'} · Job Security ${club.aiManager?.jobSecurity ?? 75}%`
        ),
        senderName: t('关注动态雷达', 'Watchlist Radar'),
        senderRole: t('特别追踪报道', 'Followed Club Brief'),
        body: t(
          `您关注的 ${club.name} 在最近一场 ${recent.competitionName} 中以 ${recent.homeGoals}:${recent.awayGoals} 完赛。目前主教练 ${club.aiManager?.name ?? '-'} 执教稳固度为 ${club.aiManager?.jobSecurity ?? 75}%。`,
          `Followed club ${clubEn} finished ${recent.homeGoals}:${recent.awayGoals} in their latest ${compEn} outing. Manager ${club.aiManager?.name ?? '-'} holds ${club.aiManager?.jobSecurity ?? 75}% job security.`
        ),
        relatedClubIds: [cid, oppId],
        relatedFixtureId: recent.id,
        category: 'match',
        read: false
      });
    }
  }

  // 2. Followed Players updates
  for (const pid of (state.followedPlayerIds ?? []).slice(0, 3)) {
    const p = state.players[pid];
    if (!p || !p.clubId) continue;
    if (Math.random() < 0.4) {
      const c = state.clubs[p.clubId];
      const avg = p.seasonStats.ratingCount > 0 ? (p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2) : '-';
      const pEn = displayPlayerName(p, 'en');
      const cShortEn = c ? displayClubName(c, true, 'en') : '';
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `★ 关注球员近况：${p.name}（${c?.shortName ?? ''}）`,
          `★ Player Watch: ${pEn}${cShortEn ? ` (${cShortEn})` : ''}`
        ),
        subtitle: t(
          `本季 ${p.seasonStats.appearances}场 ${p.seasonStats.goals}球${p.seasonStats.assists}助 · 均分 ${avg}`,
          `Season: ${p.seasonStats.appearances} apps, ${p.seasonStats.goals}G ${p.seasonStats.assists}A · Avg ${avg}`
        ),
        senderName: t('球探追踪组', 'Scout Tracking Desk'),
        senderRole: t('重点目标档案', 'Priority Target Watch'),
        body: t(
          `您重点关注的 ${p.name} 目前市场估值 ${formatMoney(p.marketValue)}，本赛季已出场 ${p.seasonStats.appearances} 次（${p.seasonStats.goals} 球 ${p.seasonStats.assists} 助攻），状态箭头处于 ${p.conditionArrow ?? 3}/5 水平。`,
          `Tracked player ${pEn} is currently valued at ${formatMoney(p.marketValue)} with ${p.seasonStats.appearances} appearances (${p.seasonStats.goals}G, ${p.seasonStats.assists}A) this season and a ${p.conditionArrow ?? 3}/5 form arrow.`
        ),
        relatedClubIds: p.clubId ? [p.clubId] : undefined,
        relatedPlayerIds: [p.id],
        category: 'transfer',
        read: false
      });
    }
  }

  // 3. European Footy Gossip / Golden Boot / Wonderkid Headlines (~25% weekly)
  if (Math.random() < 0.35) {
    const scorers = Object.values(state.players)
      .filter((p) => p.clubId && !p.isYouth && p.seasonStats.goals > 0)
      .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals);
    const leader = scorers[0];
    if (leader && leader.clubId) {
      const lc = state.clubs[leader.clubId];
      const leaderEn = displayPlayerName(leader, 'en');
      const lcEn = lc ? displayClubName(lc, false, 'en') : '';
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `欧洲射手风云：${leader.name} 领跑五大联赛火力榜`,
          `Golden Boot Race: ${leaderEn} Leads Europe's Scoring Charts`
        ),
        subtitle: t(
          `${lc?.name ?? ''} 锋霸轰入 ${leader.seasonStats.goals} 球`,
          `${lcEn ? `${lcEn} ` : ''}striker hits ${leader.seasonStats.goals} goals`
        ),
        senderName: t('欧洲体育新闻社', 'European Sports Press'),
        senderRole: t('数据专栏', 'Data Column'),
        body: t(
          `凭借近期连续破门，效力于 ${lc?.name ?? ''} 的 ${leader.name} 已在各项正式赛事斩获 ${leader.seasonStats.goals} 球 ${leader.seasonStats.assists} 助攻，成为欧洲金靴奖与金球奖早期热门竞争者！`,
          `In red-hot scoring form, ${leaderEn}${lcEn ? ` of ${lcEn}` : ''} now boasts ${leader.seasonStats.goals} goals and ${leader.seasonStats.assists} assists across all competitions, emerging as an early Golden Boot and Ballon d'Or contender.`
        ),
        relatedClubIds: [leader.clubId],
        relatedPlayerIds: [leader.id],
        category: 'analytics',
        read: false
      });
    }
  } else if (Math.random() < 0.3) {
    const youthGems = Object.values(state.players).filter((p) => p.age <= 19 && p.pa >= 168 && p.clubId);
    if (youthGems.length > 0) {
      const gem = youthGems[randInt(0, youthGems.length - 1)];
      const gc = gem.clubId ? state.clubs[gem.clubId] : null;
      const gemEn = displayPlayerName(gem, 'en');
      const gcShortEn = gc ? displayClubName(gc, true, 'en') : 'European';
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `球探专栏：${gc?.shortName ?? '欧洲'} ${gem.age}岁新星 ${gem.name} 引多队垂涎`,
          `Scout Watch: ${gcShortEn} ${gem.age}-Year-Old ${gemEn} Draws Elite Interest`
        ),
        subtitle: t(
          `欧洲未来之星观察 · 估值 ${formatMoney(gem.marketValue)}`,
          `Next-Gen Spotlight · Valued at ${formatMoney(gem.marketValue)}`
        ),
        senderName: t('《442》球探观察网', 'FourFourTwo Scout Network'),
        senderRole: t('星探专栏作家', 'Youth Scouting Column'),
        body: t(
          `年仅 ${gem.age} 岁的 ${gem.name} 在梯队及轮换舞台展现了超出同龄人的成熟决策能力，多家欧洲俱乐部球探已在看台现身考察其动态。`,
          `Aged just ${gem.age}, ${gemEn} has shown composure and decision-making well beyond his years, with scouts from several major European clubs spotted watching closely.`
        ),
        relatedClubIds: gc ? [gc.id] : undefined,
        relatedPlayerIds: [gem.id],
        category: 'youth',
        read: false
      });
    }
  }
}

/**
 * Generates authentic FM27 PC-style daily inbox dispatches:
 * pre-match opponent dossiers (T-2 days), contract expiry warnings, transfer rumours,
 * agent pitches, training progress highlights, and milestone records.
 */
export function hasRecentNewsWithKey(
  state: GameState,
  titleSnippet: string,
  withinDays = 7
): boolean {
  const curMs = Date.parse(`${state.currentDate}T00:00:00Z`);
  return state.news.some((n) => {
    if (!n.title.includes(titleSnippet)) return false;
    const nMs = Date.parse(`${n.date}T00:00:00Z`);
    if (!Number.isFinite(curMs) || !Number.isFinite(nMs)) return true;
    return Math.abs(curMs - nMs) <= withinDays * 86_400_000;
  });
}

export function generateDailyFMInboxNews(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  const userClubEn = displayClubName(userClub, false, 'en');
  const userShortEn = displayClubName(userClub, true, 'en');
  const userStadEn = displayStadium(userClub.stadiumName, 'en');
  const userPlayers = Object.values(state.players).filter((p) => p.clubId === userClub.id);
  const [, month, day] = state.currentDate.split('-').map(Number);

  // 0. Locker room player voice / comeback pulse (deduped over 7 days!)
  const lowMoralePlayer = userPlayers.find(
    (p) => !p.isYouth && p.injuryDays === 0 && p.morale < 66 && p.ca >= 130
  );
  if (
    lowMoralePlayer &&
    Math.random() < 0.14 &&
    !hasRecentNewsWithKey(
      state,
      t(`更衣室心声：${lowMoralePlayer.name}`, `Locker Room: ${displayPlayerName(lowMoralePlayer, 'en')}`),
      7
    )
  ) {
    const lmpEn = displayPlayerName(lowMoralePlayer, 'en');
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `更衣室心声：${lowMoralePlayer.name} 期待获得更多上场机会`,
        `Locker Room: ${lmpEn} Hoping for More Minutes`
      ),
      subtitle: t('球员私下沟通 · 士气偏低', 'Private chat · Low morale'),
      senderName: t(lowMoralePlayer.name, lmpEn),
      senderRole: t(
        `${positionLabel(lowMoralePlayer.position)} · 一线队成员`,
        `${POSITION_EN[lowMoralePlayer.position]} · First-Team Squad`
      ),
      body: t(
        `教练，我觉得自己最近训练状态保持得不错，希望能在接下来的赛程里争取到更多出场时间，帮球队一起冲击赛季目标！`,
        `Gaffer, I feel sharp in training and I'm hoping to earn more pitch time in the upcoming fixtures to help push the team toward our targets.`
      ),
      quote: t(
        `“我愿意竞争首发位置，只需要一个证明自己的舞台。”`,
        `"I'm happy to fight for my shirt — I just need a fair chance to prove myself."`
      ),
      paragraphs: [
        t(
          `【球迷社媒反应】@北看台老铁：“他确实有实力，轮换给他半场试试看。” ｜ @理性战术党：“最近中前场踢得很稳，还是看训练状态说话。” ｜ @俱乐部跟队：“更衣室目前整体团结，主帅安抚好就行。”`,
          `[Fan Reaction] @NorthBankRegular: "He's got quality, give him a half in rotation." | @TacticsDesk: "Midfield has been solid lately — training form decides it." | @ClubCorrespondent: "Mood in the camp is still strong; a quick chat sorts this."`
        )
      ],
      relatedPlayerIds: [lowMoralePlayer.id],
      relatedClubIds: [userClub.id],
      category: 'manager',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'squad',
      actionLabel: t('前往一线队查看球员状态', 'Check First-Team Squad Morale')
    });
  }

  // 1. Pre-match Opposition Scout Dossier (exactly 2 days before user match)
  const dossierTargetDate = addDays(state.currentDate, 2);
  const upcomingMatch = state.fixtures.find(
    (f) =>
      f.date === dossierTargetDate &&
      !f.played &&
      (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  );
  if (upcomingMatch) {
    const oppId =
      upcomingMatch.homeClubId === userClub.id
        ? upcomingMatch.awayClubId
        : upcomingMatch.homeClubId;
    const opp = state.clubs[oppId];
    if (opp) {
      const oppPlayers = Object.values(state.players)
        .filter((p) => p.clubId === opp.id && !p.isYouth)
        .sort((a, b) => b.ca - a.ca);
      const stars = oppPlayers.slice(0, 2);
      const isHome = upcomingMatch.homeClubId === userClub.id;
      const oppLeague = state.leagues[opp.leagueId];
      const oppSorted = oppLeague
        ? sortStandings(Object.values(state.standings[oppLeague.id] ?? {}))
        : [];
      const oppRank = oppSorted.findIndex((r) => r.clubId === opp.id) + 1;
      const oppEn = displayClubName(opp, false, 'en');
      const oppShortEn = displayClubName(opp, true, 'en');
      const compEn = displayLeague(upcomingMatch.competitionName, 'en');
      const oppStadEn = displayStadium(opp.stadiumName, 'en');
      const oppMentEn = MENTALITY_EN[opp.tactics.mentality] || opp.tactics.mentality;

      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `赛前球探报告：深度拆解下轮对手 ${opp.shortName}`,
          `Opposition Dossier: Scouting ${oppShortEn}`
        ),
        subtitle: t(
          `${upcomingMatch.competitionName} · 两天后${isHome ? '主场迎战' : '客场挑战'}`,
          `${compEn} · ${isHome ? 'Home' : 'Away'} in 2 days`
        ),
        senderName: t(`${userClub.shortName} 对手分析组`, `${userShortEn} Opposition Analysts`),
        senderRole: t('首席战术分析师', 'Chief Tactical Analyst'),
        body: t(
          `距对阵 ${opp.name}（目前排名${oppRank > 0 ? `第 ${oppRank}` : '联赛中游'}）还有 48 小时，分析部门已整理完对方近期录像与站位数据供您制定战术：`,
          `48 hours out from facing ${oppEn} (${oppRank > 0 ? `currently #${oppRank}` : 'mid-table'}). Here is our full video and positional breakdown for match prep:`
        ),
        paragraphs: [
          t(
            `【常见阵型与风格】${opp.name} 惯用 ${opp.tactics.formation} 阵型，比赛中倾向于「${opp.tactics.mentality}」基调与「${opp.tactics.pressing}」压迫强度。`,
            `[Shape & Style] ${oppEn} favour a ${opp.tactics.formation} setup with a ${oppMentEn} mentality and ${opp.tactics.pressing} pressing intensity.`
          ),
          t(
            `【重点盯防球员】${stars
              .map((s) => `${s.name}（CA ${s.ca} · ${positionLabel(s.position)} · 本季 ${s.seasonStats.goals}球${s.seasonStats.assists}助）`)
              .join('；')}。建议在战术板加强重点区域包夹与肋部保护。`,
            `[Key Threats] ${stars
              .map((s) => `${displayPlayerName(s, 'en')} (CA ${s.ca} · ${POSITION_EN[s.position]} · ${s.seasonStats.goals}G ${s.seasonStats.assists}A)`)
              .join('; ')}. Consider extra cover in the half-spaces on the tactics board.`
          )
        ],
        richFacts: [
          { label: t('对手惯用阵型', 'Opponent Shape'), value: opp.tactics.formation, tone: 'sky' },
          {
            label: t('联赛实时排名', 'League Position'),
            value: oppRank > 0 ? t(`第 ${oppRank} 名`, `#${oppRank}`) : t('中游集团', 'Mid-table'),
            tone: 'amber'
          },
          {
            label: t('比赛场地', 'Venue'),
            value: isHome ? t(userClub.stadiumName, userStadEn) : t(opp.stadiumName, oppStadEn),
            tone: 'emerald'
          },
          {
            label: t('战术心态', 'Mentality / Press'),
            value: t(
              `${opp.tactics.mentality} / ${opp.tactics.pressing}`,
              `${oppMentEn} / ${opp.tactics.pressing}`
            ),
            tone: 'rose'
          }
        ],
        relatedClubIds: [opp.id],
        relatedPlayerIds: stars.map((s) => s.id),
        category: 'scouting',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'board',
        actionLabel: t('前往战术板针对布阵', 'Adjust Tactics for Match')
      });
    }
  }

  // 2. Contract Expiry Alert (once per half-season on 15th of Sep / Jan / Apr — no nagging repeats!)
  if (day === 15 && (month === 9 || month === 1 || month === 4)) {
    const halfPhase = month >= 7 ? 'H1' : 'H2';
    const notifiedMap = (state.notifiedExpiringContractKeys ??= {});
    const expiring = userPlayers
      .filter(
        (p) =>
          !p.isYouth &&
          p.contractEndSeason <= state.season &&
          !notifiedMap[`expAlert_${p.id}_${state.season}_${halfPhase}`]
      )
      .sort((a, b) => b.ca - a.ca);
    if (expiring.length > 0) {
      expiring.forEach((p) => {
        notifiedMap[`expAlert_${p.id}_${state.season}_${halfPhase}`] = true;
      });
      const topExpEn = displayPlayerName(expiring[0], 'en');
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `⏳ 合同到期预警：${expiring[0].name} 等 ${expiring.length} 名一线队合同进入最后一年`,
          `⏳ Contract Alert: ${topExpEn} & ${expiring.length - 1 > 0 ? `${expiring.length - 1} Other(s)` : 'Squad'} Entering Final Year`
        ),
        subtitle: t(
          `半程专项续约排查 · 防范自由转会流失`,
          `Half-season contract review · Prevent free departures`
        ),
        senderName: t(`${userClub.shortName} 足球总监办公室`, `${userShortEn} DoF Office`),
        senderRole: t('法务与合约主管', 'Contracts & Legal Lead'),
        body: t(
          `目前队内共有 ${expiring.length} 名一线队成员合同将于本赛季结束时到期，其中核心资产包括 ${expiring
            .slice(0, 3)
            .map((p) => `${p.name}(身价 ${formatMoney(p.marketValue)})`)
            .join('、')}。建议尽早评估续约或挂牌出售方案。`,
          `${expiring.length} first-team player(s) have contracts expiring at the end of this season, led by ${expiring
            .slice(0, 3)
            .map((p) => `${displayPlayerName(p, 'en')} (${formatMoney(p.marketValue)})`)
            .join(', ')}. Review renewal or sale options early.`
        ),
        paragraphs: [
          t(
            `根据博斯曼法案规则，合同年最后 6 个月未续约的球员将有权与其他海外俱乐部直接商签预备合同。请主教练结合阵容规划一次性统筹处理。`,
            `Under Bosman rules, players inside the final 6 months of their contract can negotiate pre-contract agreements with foreign clubs. Please plan renewals or listings accordingly.`
          )
        ],
        richFacts: [
          {
            label: t('待处理人数', 'Expiring Count'),
            value: t(`${expiring.length} 名球员`, `${expiring.length} player(s)`),
            tone: 'amber'
          },
          {
            label: t('最高身价资产', 'Highest Value'),
            value: t(
              `${expiring[0].name} (${formatMoney(expiring[0].marketValue)})`,
              `${topExpEn} (${formatMoney(expiring[0].marketValue)})`
            ),
            tone: 'rose'
          },
          { label: t('当前周薪', 'Current Wage'), value: `${formatWage(expiring[0].wage)}`, tone: 'sky' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: expiring.slice(0, 4).map((p) => p.id),
        category: 'contract',
        importance: expiring[0].ca >= 150 ? 'breaking' : 'normal',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'squad',
        actionLabel: t('查看一线队合约状态', 'Review Squad Contracts')
      });
    }
  }

  // 3. Global Multi-League AI Transfer Activity (Req #2: all 14 leagues make real AI transfers!)
  if (state.transferWindowOpen) {
    simulateGlobalAIMarketActivity(state);
  }

  // 4. FM Transfer Rumours & Agent Pitches across ALL 14 leagues (Req #1: never stuck on one club!)
  const rumourChance = state.transferWindowOpen ? 0.36 : 0.16;
  if (Math.random() < rumourChance) {
    const elitePool = Object.values(state.players).filter(
      (p) => p.clubId && p.clubId !== userClub.id && !p.isYouth && p.ca >= 132 && p.age <= 30
    );
    const allClubs = Object.values(state.clubs).filter((c) => c.id !== userClub.id);
    if (elitePool.length > 0 && allClubs.length >= 2) {
      const target = elitePool[randInt(0, elitePool.length - 1)];
      const curClub = target.clubId ? state.clubs[target.clubId] : null;
      const targetEn = displayPlayerName(target, 'en');
      const curClubEn = curClub ? displayClubName(curClub, false, 'en') : '';
      const curShortEn = curClub ? displayClubName(curClub, true, 'en') : '';
      // Pick diverse suitor: strong reputation proportional to target CA across ANY league (never arch-rivals!)
      const minSuitorRep = target.ca >= 165 ? 81 : target.ca >= 145 ? 73 : 62;
      const suitorCandidates = allClubs.filter(
        (c) =>
          c.id !== target.clubId &&
          c.reputation >= minSuitorRep &&
          !areArchRivals(state.clubs, c.id, target.clubId)
      );
      const suitorPool =
        suitorCandidates.length > 0
          ? suitorCandidates
          : allClubs.filter((c) => c.id !== target.clubId && !areArchRivals(state.clubs, c.id, target.clubId));
      const suitor = suitorPool.length > 0 ? suitorPool[randInt(0, suitorPool.length - 1)] : undefined;

      if (
        state.transferWindowOpen &&
        !areArchRivals(state.clubs, userClub.id, target.clubId) &&
        Math.random() < 0.35
      ) {
        if ((state.agentPitches ?? []).length < 4 || Math.random() < 0.25) {
          refreshAgentPitches(state);
        }
        const askEst = Math.round((target.marketValue * 1.1) / 50_000) * 50_000;
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            `💼 经纪人推荐：${target.name}（${curClub?.shortName ?? ''}）愿考虑加盟我队`,
            `💼 Agent Pitch: ${targetEn}${curShortEn ? ` (${curShortEn})` : ''} Open to Joining`
          ),
          subtitle: t(
            `转会中介主动接洽 · 参考要价 ${formatMoney(askEst)}`,
            `Intermediary outreach · Est. fee ${formatMoney(askEst)}`
          ),
          senderName: t('知名体育经纪团队', 'Football Agency Group'),
          senderRole: t('国际经纪人来信', 'Licensed Agent Inquiry'),
          body: t(
            `主教练您好，我方代理的 ${target.age} 岁 ${positionLabel(target.position)} ${target.name}（周薪 ${formatWage(target.wage)}）目前正在评估新的职业规划。若 ${userClub.shortName} 开出约 ${formatMoney(askEst)} 左右诚意方案，球员对登陆${userClub.stadiumName}持积极态度。`,
            `Dear Manager, our client ${target.age}-year-old ${posWordEn(target.position)} ${targetEn} (${formatWage(target.wage)}) is exploring a new challenge. Should ${userShortEn} table a serious bid around ${formatMoney(askEst)}, he would welcome a move to ${userStadEn}.`
          ),
          relatedClubIds: curClub ? [curClub.id] : undefined,
          relatedPlayerIds: [target.id],
          category: 'transfer',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'agent',
          actionLabel: t('前往经纪人推销栏查看', 'View Agent Offers')
        });
      } else if (suitor) {
        const suitorLeague = state.leagues[suitor.leagueId]?.name ?? suitor.country;
        const curLeague = curClub ? (state.leagues[curClub.leagueId]?.name ?? curClub.country) : '欧洲联赛';
        const suitorEn = displayClubName(suitor, false, 'en');
        const suitorLeagueEn = displayLeague(state.leagues[suitor.leagueId] ?? suitor.country, 'en');
        const curLeagueEn = curClub
          ? displayLeague(state.leagues[curClub.leagueId] ?? curClub.country, 'en')
          : 'Europe';
        const crossLeagueNote =
          curClub && suitor.leagueId === curClub.leagueId
            ? t(
                `${suitorLeague}内部重磅挖角传闻`,
                `${suitorLeagueEn} intra-league transfer rumour`
              )
            : t(
                `跨联赛转会追踪（${curLeague} → ${suitorLeague}）`,
                `Cross-league rumour (${curLeagueEn} → ${suitorLeagueEn})`
              );
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            `📰 欧洲足坛流言：${suitor.name} 正在密切关注 ${curClub?.shortName ?? ''} 的 ${target.name}`,
            `📰 Transfer Rumour: ${suitorEn} Monitoring ${curShortEn ? `${curShortEn}'s ` : ''}${targetEn}`
          ),
          subtitle: t(
            `${crossLeagueNote} · 估值 ${formatMoney(target.marketValue)}`,
            `${crossLeagueNote} · Est. ${formatMoney(target.marketValue)}`
          ),
          senderName: t('《转会市场前线》', 'Transfer Market Wire'),
          senderRole: t('流言追踪栏', 'Rumour Mill'),
          body: t(
            `据《The Athletic》与欧洲多国体育媒体交叉报道，来自${suitorLeague}的 ${suitor.name} 球探主管近期多次现场考察了 ${curClub?.name ?? ''} 阵中的 ${target.name}（${target.age}岁 ${positionLabel(target.position)}），双方团队已展开初步试探接触。`,
            `Reports from The Athletic and European outlets indicate ${suitorLeagueEn} side ${suitorEn} have scouted ${target.age}-year-old ${posWordEn(target.position)} ${targetEn}${curClubEn ? ` (${curClubEn})` : ''} multiple times recently, with early informal contact underway.`
          ),
          relatedClubIds: curClub ? [suitor.id, curClub.id] : [suitor.id],
          relatedPlayerIds: [target.id],
          category: 'rumour',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'chronicle',
          actionLabel: t('查看转会专栏动态', 'Open Transfer Chronicle')
        });
      }
    }
  }

  // 4. Training Standout & Form Surge Update (~18% daily, rotate among top 5 so it's not always the same player)
  if (Math.random() < 0.18) {
    const topTrainers = userPlayers
      .filter((p) => !p.isYouth && p.injuryDays === 0)
      .sort((a, b) => (b.conditionArrow ?? 3) * 10 + b.morale - ((a.conditionArrow ?? 3) * 10 + a.morale))
      .slice(0, 5);
    const standout =
      topTrainers.length > 0 ? topTrainers[randInt(0, topTrainers.length - 1)] : undefined;
    if (standout) {
      const stEn = displayPlayerName(standout, 'en');
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `🏋️ 训练场观察：${standout.name} 近期训练状态尤为抢眼`,
          `🏋️ Training Standout: ${stEn} Impressing on the Pitch`
        ),
        subtitle: t(
          `教练组训练评估 · 体能 ${standout.fitness}% · 士气 ${standout.morale}`,
          `Staff assessment · Fitness ${standout.fitness}% · Morale ${standout.morale}`
        ),
        senderName: t(`${userClub.shortName} 教练组`, `${userShortEn} Coaching Staff`),
        senderRole: t('首席助教日报', 'Assistant Daily Brief'),
        body: t(
          `${standout.name} 本周在分组对抗与战术跑位练习中展现出极佳专注度${standout.trainingTargetRole ? `，目前正在专攻新位置「${standout.trainingTargetRole}」(${Math.round(standout.positionTrainingProgress ?? 0)}%)` : ''}，教练组建议下场比赛给予充足表现时间。`,
          `${stEn} showed outstanding sharpness in small-sided games and tactical drills this week${standout.trainingTargetRole ? `, currently retraining as a ${standout.trainingTargetRole} (${Math.round(standout.positionTrainingProgress ?? 0)}%)` : ''}. Staff recommend rewarding him with minutes next match.`
        ),
        richFacts: [
          { label: t('当前体能', 'Fitness'), value: `${standout.fitness}%`, tone: 'emerald' },
          { label: t('竞技士气', 'Morale'), value: `${standout.morale}/100`, tone: 'sky' },
          { label: t('赛前状态箭头', 'Form Arrow'), value: `${standout.conditionArrow ?? 3} / 5`, tone: 'amber' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [standout.id],
        category: 'training',
        read: false
      });
    }
  }

  // 4b. Rich FM Daily Storylines: Dressing room morale, Medical rehab progress, Title/Rank trend, Club pulse
  const storyRoll = Math.random();
  if (storyRoll < 0.12) {
    const captain = state.players[userClub.tactics.captainId ?? ''] ?? userPlayers.find((p) => !p.isYouth);
    const unhappySub = userPlayers.find(
      (p) => !p.isYouth && !userClub.tactics.lineup.includes(p.id) && p.morale < 62 && p.ca >= 120
    );
    if (unhappySub) {
      const uhEn = displayPlayerName(unhappySub, 'en');
      const capEn = captain ? displayPlayerName(captain, 'en') : '';
      const statusEn = SQUAD_STATUS_EN[unhappySub.squadStatus] || unhappySub.squadStatus;
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `🗣️ 更衣室动向：${unhappySub.name} 渴望获得更多首发登场机会`,
          `🗣️ Squad Mood: ${uhEn} Wants More Starting Chances`
        ),
        subtitle: t(
          `更衣室沟通提醒 · 当前士气 ${unhappySub.morale}`,
          `Dressing-room check · Morale ${unhappySub.morale}`
        ),
        senderName: t(
          captain?.name ?? `${userClub.shortName} 助教团队`,
          capEn || `${userShortEn} Assistant Staff`
        ),
        senderRole: t('更衣室情绪联络官', 'Squad Liaison'),
        body: t(
          `近几轮担任替补的 ${unhappySub.name} 在训练后私下向教练组表达了渴望出战的诉求。若连续轮空，球员士气恐进一步滑落。`,
          `After starting on the bench recently, ${uhEn} privately voiced his desire for more game time. Leaving him out much longer risks a further drop in morale.`
        ),
        paragraphs: [
          t(
            `主教练可在球员详情页点击「更衣室私聊」进行沟通安抚，或在未来杯赛/联赛适时轮换首发予以回应。`,
            `You can speak with him via the private chat option on his profile, or rotate him into an upcoming league or cup lineup.`
          )
        ],
        richFacts: [
          { label: t('球员士气', 'Morale'), value: `${unhappySub.morale}/100`, tone: 'rose' },
          {
            label: t('本季出场', 'Appearances'),
            value: t(`${unhappySub.seasonStats.appearances} 场`, `${unhappySub.seasonStats.appearances}`),
            tone: 'amber'
          },
          { label: t('队内定位', 'Squad Role'), value: t(unhappySub.squadStatus, statusEn), tone: 'sky' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [unhappySub.id],
        category: 'manager',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'squad',
        actionLabel: t('前往更衣室阵容协调', 'Manage Squad Morale')
      });
    } else if (captain && userClub.tacticalFamiliarity >= 65) {
      const capEn = displayPlayerName(captain, 'en');
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `🤝 更衣室凝聚力报告：${captain.name} 领衔全队氛围昂扬`,
          `🤝 Team Spirit: ${capEn} Leads Strong Dressing-Room Unity`
        ),
        subtitle: t(
          `战术熟练度 ${Math.round(userClub.tacticalFamiliarity)}% · 团队和谐度良好`,
          `Familiarity ${Math.round(userClub.tacticalFamiliarity)}% · High cohesion`
        ),
        senderName: t(`${userClub.shortName} 首席助教`, `${userShortEn} Assistant Manager`),
        senderRole: t('一线队更衣室观察', 'Dressing-Room Report'),
        body: t(
          `队长 ${captain.name} 在队内日常训练中起到了极佳的表率作用，核心主力与年轻梯队球员之间关系融洽，全队战术磨合已步入正轨。`,
          `Skipper ${capEn} is setting a great standard in daily sessions. Senior leaders and academy prospects are clicking well as our tactical model beds in.`
        ),
        richFacts: [
          { label: t('战术熟练度', 'Familiarity'), value: `${Math.round(userClub.tacticalFamiliarity)}%`, tone: 'emerald' },
          { label: t('团队凝聚力', 'Cohesion'), value: `${Math.round(userClub.teamCohesion ?? 72)}%`, tone: 'sky' },
          { label: t('董事会信心', 'Board Conf.'), value: `${userClub.boardConfidence}%`, tone: 'amber' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [captain.id],
        category: 'manager',
        read: false
      });
    }
  } else if (storyRoll < 0.21) {
    const recovering = userPlayers.find((p) => p.injuryDays > 0 && p.injuryDays <= 4);
    if (recovering) {
      const recEn = displayPlayerName(recovering, 'en');
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `🏥 医疗室康复利好：${recovering.name} 进入恢复冲刺阶段`,
          `🏥 Injury Boost: ${recEn} Enters Final Stage of Recovery`
        ),
        subtitle: t(
          `${recovering.injuryType ?? '恢复训练'} · 预计剩余 ${recovering.injuryDays} 天`,
          `${injuryEn(recovering.injuryType, 'rehab training')} · Est. ${recovering.injuryDays} day(s) left`
        ),
        senderName: t(`${userClub.shortName} 首席队医`, `${userShortEn} Head Physio`),
        senderRole: t('俱乐部医疗中心', 'Club Medical Centre'),
        body: t(
          `${recovering.name} 今日已获准参加恢复性跑动与有球适应训练，只要未来 ${recovering.injuryDays} 天无反复反应，即可重新进入大名单备战。`,
          `${recEn} returned to light running and ball work today. Barring any setback over the next ${recovering.injuryDays} day(s), he will be cleared for matchday selection.`
        ),
        richFacts: [
          {
            label: t('伤情诊断', 'Diagnosis'),
            value: t(recovering.injuryType ?? '恢复中', injuryEn(recovering.injuryType)),
            tone: 'amber'
          },
          {
            label: t('预计复出', 'Est. Return'),
            value: t(`${recovering.injuryDays} 天后`, `${recovering.injuryDays} day(s)`),
            tone: 'emerald'
          },
          {
            label: t('训练与康复设施', 'Facilities'),
            value: `Lv.${userClub.facilities.trainingLevel}`,
            tone: 'sky'
          }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [recovering.id],
        category: 'injury',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'medical',
        actionLabel: t('查看医疗中心详情', 'Open Medical Centre')
      });
    }
  } else if (day % 8 === 0) {
    const lg = state.leagues[userClub.leagueId];
    const sorted = lg ? sortStandings(Object.values(state.standings[lg.id] ?? {})) : [];
    const idx = sorted.findIndex((r) => r.clubId === userClub.id);
    if (lg && idx >= 0 && sorted[idx].played >= 3) {
      const rank = idx + 1;
      const leaderPts = sorted[0]?.points ?? 0;
      const myPts = sorted[idx].points;
      const gap = leaderPts - myPts;
      const fourthPts = sorted[Math.min(3, sorted.length - 1)]?.points ?? myPts;
      const lgEn = displayLeague(lg, 'en');
      const gd = sorted[idx].goalsFor - sorted[idx].goalsAgainst;
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `📊 联赛风向标：${userClub.shortName} 暂列第 ${rank} 名（${myPts}分）`,
          `📊 League Check: ${userShortEn} Sit #${rank} (${myPts} pts)`
        ),
        subtitle: t(
          `${lg.name} 积分走势简报 · 距榜首 ${gap === 0 ? '领跑中' : `${gap} 分`}`,
          `${lgEn} form snapshot · ${gap === 0 ? 'Leading the table' : `${gap} pt(s) off the top`}`
        ),
        senderName: t(`${lg.name} 专栏编辑部`, `${lgEn} Editorial Desk`),
        senderRole: t('积分与数据深评', 'Standings & Data Desk'),
        body: t(
          `${lg.name} 战罢 ${sorted[idx].played} 轮，${userClub.name} 取得 ${sorted[idx].won}胜${sorted[idx].drawn}平${sorted[idx].lost}负（净胜球 ${gd}）。${
            rank <= 4 ? '目前占据欧战/冲超有利卡位，需稳住主客场拿分效率！' : `距离欧冠/前四门槛相差 ${Math.max(0, fourthPts - myPts)} 分，后续直接对话尤为关键。`
          }`,
          `After ${sorted[idx].played} matches in the ${lgEn}, ${userClubEn} hold a ${sorted[idx].won}W-${sorted[idx].drawn}D-${sorted[idx].lost}L record (GD ${gd >= 0 ? `+${gd}` : gd}). ${
            rank <= 4 ? 'Well positioned inside the top four — keep the points rolling home and away.' : `Currently ${Math.max(0, fourthPts - myPts)} point(s) adrift of the top four, making upcoming head-to-heads decisive.`
          }`
        ),
        richFacts: [
          {
            label: t('当前排名', 'Position'),
            value: t(`第 ${rank} 名`, `#${rank}`),
            tone: rank <= 4 ? 'emerald' : 'amber'
          },
          {
            label: t('联赛积分', 'Points'),
            value: t(`${myPts} 分`, `${myPts} pts`),
            tone: 'sky'
          },
          {
            label: t('距榜首分差', 'Gap to Top'),
            value: gap === 0 ? t('积分榜领跑', 'Table Leader') : t(`-${gap} 分`, `-${gap} pts`),
            tone: gap <= 4 ? 'emerald' : 'rose'
          }
        ],
        relatedClubIds: sorted[0] ? [userClub.id, sorted[0].clubId] : [userClub.id],
        category: 'analytics',
        read: false,
        actionTab: 'competitions',
        actionSubTab: 'league',
        actionLabel: t('查看完整联赛积分榜', 'View Full Standings')
      });
    }
  }

  // 5. Milestone / Record Check
  if (day % 10 === 0) {
    const milestonePlayer = userPlayers.find((p) => {
      const apps = p.careerTotals?.appearances ?? 0;
      return apps > 0 && (apps === 50 || apps === 100 || apps === 200);
    });
    if (
      milestonePlayer &&
      milestonePlayer.careerTotals &&
      !hasRecentNewsWithKey(
        state,
        t(
          `${milestonePlayer.name} 迎来职业生涯第 ${milestonePlayer.careerTotals.appearances} 场`,
          `${displayPlayerName(milestonePlayer, 'en')} Reaches ${milestonePlayer.careerTotals.appearances} Career Appearances`
        ),
        365
      )
    ) {
      const mpEn = displayPlayerName(milestonePlayer, 'en');
      const apps = milestonePlayer.careerTotals.appearances;
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `🎖️ 俱乐部里程碑之夜：${milestonePlayer.name} 迎来职业生涯第 ${apps} 场`,
          `🎖️ Milestone Night: ${mpEn} Reaches ${apps} Career Appearances`
        ),
        subtitle: t(
          `累计 ${milestonePlayer.careerTotals.goals} 球 · ${milestonePlayer.careerTotals.assists} 助攻`,
          `Career tally: ${milestonePlayer.careerTotals.goals} goals · ${milestonePlayer.careerTotals.assists} assists`
        ),
        senderName: t(`${userClub.shortName} 官方统计室`, `${userShortEn} Club Statistician`),
        senderRole: t('俱乐部档案官', 'Official Club Archivist'),
        body: t(
          `恭喜 ${milestonePlayer.name} 达成职业生涯重要出场里程碑！球迷协会赛前将为其制作纪念横幅，这也将进一步稳固更衣室凝聚力。`,
          `Congratulations to ${mpEn} on reaching a major career appearance milestone! Supporters' groups plan a tribute banner before kick-off, giving the dressing room an extra lift.`
        ),
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [milestonePlayer.id],
        category: 'record',
        read: false
      });
    }
  }

  if (state.news.length > 220) {
    state.news = state.news.slice(0, 220);
  }
}

/**
 * Simulates real AI-to-AI transfers across ALL 14 European leagues during open windows (Req #2).
 * Updates club rosters, finances, club transferLogs, globalTransfers chronicle, and publishes headlines!
 */
export function simulateGlobalAIMarketActivity(state: GameState): void {
  if (!state.transferWindowOpen) return;
  const userClub = state.clubs[state.userClubId];
  const aiClubs = Object.values(state.clubs).filter((c) => c.id !== userClub.id && c.transferBudget >= 2_500_000);
  if (aiClubs.length < 4) return;

  // Run 1-2 AI market moves ~55% of open-window days across varied leagues
  if (Math.random() > 0.58) return;
  state.globalTransfers ??= [];
  const dealsToTry = Math.random() < 0.35 ? 2 : 1;
  const winLabel = getTransferWindowLabel(state.currentDate, state.season);

  const pendingDealIds = new Set(
    (state.pendingTransfers ?? [])
      .filter((d) => d.stage !== 'completed' && d.stage !== 'collapsed')
      .map((d) => d.playerId)
  );
  const movedThisWindowIds = new Set<string>();
  const seasonMoveCounts = new Map<string, Set<string>>();
  for (const t of state.globalTransfers ?? []) {
    if (t.season === state.season) {
      if (t.windowLabel === winLabel && t.kind !== 'free') movedThisWindowIds.add(t.playerId);
      if (t.kind === 'transfer') {
        let s = seasonMoveCounts.get(t.playerId);
        if (!s) {
          s = new Set();
          seasonMoveCounts.set(t.playerId, s);
        }
        s.add(`${t.fromClubId}->${t.toClubId}`);
      }
    }
  }
  for (const club of Object.values(state.clubs)) {
    for (const r of club.transferLog ?? []) {
      if (r.season === state.season && r.windowLabel === winLabel && (r.kind === 'in' || r.kind === 'out') && r.playerId) {
        movedThisWindowIds.add(r.playerId);
      }
    }
  }
  const candidates = Object.values(state.players).filter(
    (p) =>
      p.clubId &&
      p.clubId !== userClub.id &&
      !p.isYouth &&
      !p.loanFromClubId &&
      p.age <= 31 &&
      p.ca >= 115 &&
      p.marketValue >= 1_200_000 &&
      !pendingDealIds.has(p.id) &&
      !movedThisWindowIds.has(p.id) &&
      (seasonMoveCounts.get(p.id)?.size ?? 0) < 2
  );
  if (candidates.length === 0) return;

  for (let i = 0; i < dealsToTry; i++) {
    const target = candidates[randInt(0, candidates.length - 1)];
    if (!target.clubId || movedThisWindowIds.has(target.id)) continue;
    const seller = state.clubs[target.clubId];
    if (!seller) continue;

    // Require buyer club to have enough budget, appropriate reputation, and NEVER arch-rival direct deal
    const eligibleBuyers = aiClubs.filter(
      (b) =>
        b.id !== seller.id &&
        !areArchRivals(state.clubs, seller.id, b.id) &&
        b.transferBudget >= target.marketValue * 1.05 &&
        b.balance >= target.marketValue * 0.9 &&
        b.reputation >= seller.reputation - 8
    );
    if (eligibleBuyers.length === 0) continue;

    const buyer = eligibleBuyers[randInt(0, eligibleBuyers.length - 1)];
    const fee = Math.round((target.marketValue * (0.94 + Math.random() * 0.24)) / 50_000) * 50_000;
    if (fee <= 0 || buyer.transferBudget < fee) continue;

    // Ensure seller still keeps >= 17 players after sale
    const sellerSquadCount = Object.values(state.players).filter((p) => p.clubId === seller.id && !p.isYouth).length;
    if (sellerSquadCount <= 17) continue;

    seller.balance += fee;
    seller.transferBudget += Math.round(fee * 0.75);
    buyer.balance -= fee;
    buyer.transferBudget -= fee;

    // Clean seller lineup cleanly using an eligible healthy club replacement
    const replacement = Object.values(state.players)
      .filter(
        (p) =>
          p.clubId === seller.id &&
          p.id !== target.id &&
          !p.isYouth &&
          p.injuryDays === 0 &&
          p.suspendedMatches === 0 &&
          p.position === target.position &&
          !seller.tactics.lineup.includes(p.id)
      )
      .sort((a, b) => b.ca - a.ca)[0];
    seller.tactics.lineup = seller.tactics.lineup.map((id) =>
      id === target.id ? replacement?.id ?? '' : id
    );
    seller.tactics.bench = seller.tactics.bench.filter((id) => id !== target.id && id !== replacement?.id);
    if (seller.tactics.captainId === target.id) {
      seller.tactics.captainId = seller.tactics.lineup.find(Boolean) ?? null;
    }
    if (seller.tactics.setPieceTakers) {
      const sp = seller.tactics.setPieceTakers;
      if (sp.penaltyTakerId === target.id) sp.penaltyTakerId = null;
      if (sp.freeKickTakerId === target.id) sp.freeKickTakerId = null;
      if (sp.cornerLeftTakerId === target.id) sp.cornerLeftTakerId = null;
      if (sp.cornerRightTakerId === target.id) sp.cornerRightTakerId = null;
    }

    const buyerLeague = state.leagues[buyer.leagueId];
    const sellerLeague = state.leagues[seller.leagueId];
    const posStr = positionLabel(target.position);

    (seller.transferLog ??= []).unshift({
      id: uid('tr'),
      season: state.season,
      windowLabel: winLabel,
      kind: 'out',
      playerName: target.name,
      playerId: target.id,
      age: target.age,
      posLabel: posStr,
      nationality: target.nationality,
      otherClubName: buyer.shortName,
      feeText: formatMoney(fee),
      feeAmount: fee
    });
    (buyer.transferLog ??= []).unshift({
      id: uid('tr'),
      season: state.season,
      windowLabel: winLabel,
      kind: 'in',
      playerName: target.name,
      playerId: target.id,
      age: target.age,
      posLabel: posStr,
      nationality: target.nationality,
      otherClubName: seller.shortName,
      feeText: formatMoney(fee),
      feeAmount: fee
    });

    target.clubId = buyer.id;
    target.transferListed = false;
    target.morale = 86;
    movedThisWindowIds.add(target.id);

    const buyerEn = displayClubName(buyer, false, 'en');
    const buyerShortEn = displayClubName(buyer, true, 'en');
    const sellerEn = displayClubName(seller, false, 'en');
    const sellerShortEn = displayClubName(seller, true, 'en');
    const targetEn = displayPlayerName(target, 'en');
    const buyerLeagueEn = displayLeague(buyerLeague ?? buyer.country, 'en');
    const sellerLeagueEn = displayLeague(sellerLeague ?? seller.country, 'en');

    const storyHeadline =
      fee >= 45_000_000
        ? t(
            `官宣！${buyer.name} 豪掷 ${formatMoney(fee)} 从 ${seller.shortName} 签下 ${target.name}`,
            `Done Deal! ${buyerEn} Splash ${formatMoney(fee)} to Sign ${targetEn} from ${sellerShortEn}`
          )
        : t(
            `转会速递：${buyer.shortName} ${formatMoney(fee)} 引进 ${seller.shortName} ${posStr} ${target.name}`,
            `Transfer News: ${buyerShortEn} Sign ${POSITION_EN[target.position]} ${targetEn} from ${sellerShortEn} (${formatMoney(fee)})`
          );

    const record: GlobalTransferRecord = {
      id: uid('gtr'),
      date: state.currentDate,
      season: state.season,
      windowLabel: winLabel,
      playerId: target.id,
      playerName: target.name,
      age: target.age,
      posLabel: posStr,
      ca: target.ca,
      fromClubId: seller.id,
      fromClubName: seller.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      leagueId: buyer.leagueId,
      leagueName: buyerLeague?.name ?? buyer.country,
      fee,
      kind: 'transfer',
      storyHeadline
    };
    state.globalTransfers.unshift(record);
    if (state.globalTransfers.length > 250) {
      state.globalTransfers = state.globalTransfers.slice(0, 250);
    }

    // Publish major/user-league/followed AI deals to News Inbox!
    const isFollowed =
      (state.followedClubIds ?? []).includes(buyer.id) ||
      (state.followedClubIds ?? []).includes(seller.id) ||
      (state.followedPlayerIds ?? []).includes(target.id);
    if (fee >= 25_000_000 || buyer.leagueId === userClub.leagueId || seller.leagueId === userClub.leagueId || isFollowed) {
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `✍️ ${storyHeadline}`,
        subtitle: t(
          `${sellerLeague?.name ?? seller.country} → ${buyerLeague?.name ?? buyer.country} · CA ${target.ca}`,
          `${sellerLeagueEn} → ${buyerLeagueEn} · CA ${target.ca}`
        ),
        senderName: t('全球转会专栏社', 'Global Transfer Desk'),
        senderRole: t('转会市场官宣速递', 'Official Transfer Wire'),
        body: t(
          `今日国际足坛迎来重磅交易：${buyerLeague?.name ?? ''} 劲旅 ${buyer.name} 正式以 ${formatMoney(fee)} 转会费从 ${seller.name} 签下 ${target.age} 岁${posStr} ${target.name}。球员预计将在新东家扮演重要战术角色！`,
          `Confirmed move on the market: ${buyerLeagueEn} outfit ${buyerEn} have completed the ${formatMoney(fee)} signing of ${target.age}-year-old ${posWordEn(target.position)} ${targetEn} from ${sellerEn}. He is expected to play a key role under his new side's tactical setup.`
        ),
        relatedClubIds: [buyer.id, seller.id],
        relatedPlayerIds: [target.id],
        category: 'transfer',
        importance: fee >= 50_000_000 ? 'breaking' : 'normal',
        read: false,
        actionTab: 'transfers',
        actionSubTab: 'chronicle',
        actionLabel: t('进入足坛转会专栏', 'Open Transfer Chronicle')
      });
    }
  }
}

export function maybeGeneratePreMatchHumanInterestNews(
  state: GameState,
  upcomingFixture: Fixture
): void {
  const userClub = state.clubs[state.userClubId];
  const oppId =
    upcomingFixture.homeClubId === userClub.id
      ? upcomingFixture.awayClubId
      : upcomingFixture.homeClubId;
  const oppClub = state.clubs[oppId];
  if (!oppClub) return;

  const userClubEn = displayClubName(userClub, false, 'en');
  const userShortEn = displayClubName(userClub, true, 'en');
  const oppClubEn = displayClubName(oppClub, false, 'en');
  const oppShortEn = displayClubName(oppClub, true, 'en');
  const compEn = displayLeague(upcomingFixture.competitionName, 'en');
  const cityEn = displayCity(userClub.city, 'en');

  // Derby or high-stakes city rivalry story
  const isDerby =
    userClub.country === oppClub.country &&
    (userClub.city === oppClub.city ||
      (userClub.leagueId === oppClub.leagueId && Math.abs(userClub.reputation - oppClub.reputation) <= 4 && userClub.reputation >= 84));
  const derbyKey = `derby_${upcomingFixture.id}`;
  if (isDerby && !state.news.some((n) => n.id === derbyKey)) {
    state.news.unshift({
      id: derbyKey,
      date: state.currentDate,
      season: state.season,
      title: t(
        `🔥 焦点战预热：${userClub.city === oppClub.city ? `${userClub.city}德比` : '强强对话'}倒计时！${oppClub.shortName} 主帅隔空喊话`,
        `🔥 Build-Up: ${userClub.city === oppClub.city ? `${cityEn} Derby` : 'Blockbuster Clash'} Countdown! ${oppShortEn} Boss Fires Warning`
      ),
      subtitle: t(
        `${upcomingFixture.competitionName} · 赛前 72 小时舆论造势`,
        `${compEn} · 72-hour pre-match build-up`
      ),
      senderName: t('FourFourTwo 特约前方记者', 'FourFourTwo Matchday Correspondent'),
      senderRole: t('赛前德比专访', 'Pre-Match Derby Feature'),
      body: t(
        `距离 ${userClub.name} 对阵 ${oppClub.name} 仅剩 3 天！对方主帅在今日公开采访中直言「我们非常熟悉对手的攻防节奏，已准备好在客场或主场掀翻他们」，本场火药味持续升温。`,
        `Just three days remain until ${userClubEn} face ${oppClubEn}. The opposition manager turned up the heat today, insisting his side know how to disrupt your rhythm and are ready to claim a statement win.`
      ),
      quote: t(
        `“德比大战没有平局概念，细节纪律和核心球员关键时刻的决断将决定三分归属。”`,
        `"There's no settling for a draw in games like this — discipline and big-moment composure will decide all three points."`
      ),
      relatedClubIds: [userClub.id, oppClub.id],
      category: 'press',
      importance: 'breaking',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'tactics',
      actionLabel: t('调整针对性战术与盯防', 'Fine-Tune Match Tactics')
    });
  }

  // Former player reunion narrative
  const formerStar = Object.values(state.players).find(
    (p) =>
      p.clubId === userClub.id &&
      !p.isYouth &&
      p.careerHistory.some((h) => h.clubName === oppClub.name)
  ) ??
  Object.values(state.players).find(
    (p) =>
      p.clubId === oppClub.id &&
      !p.isYouth &&
      p.careerHistory.some((h) => h.clubName === userClub.name)
  );
  const reunionKey = `reunion_${upcomingFixture.id}`;
  if (formerStar && !state.news.some((n) => n.id === reunionKey)) {
    const fsEn = displayPlayerName(formerStar, 'en');
    state.news.unshift({
      id: reunionKey,
      date: state.currentDate,
      season: state.season,
      title: t(
        `🤝 昔日重逢：${formerStar.name} 将在三天后反戈老东家`,
        `🤝 Emotional Reunion: ${fsEn} Set to Face Former Club`
      ),
      subtitle: t(
        `${userClub.shortName} vs ${oppClub.shortName} · 故事线聚焦`,
        `${userShortEn} vs ${oppShortEn} · Matchday Storyline`
      ),
      senderName: t('Sky Sports 故事线专栏', 'Sky Sports Features'),
      senderRole: t('情感专题编辑', 'Feature Desk'),
      body: t(
        `赛前最大看点落在 ${formerStar.name} 身上——他曾长期效力于本场对手，如今各为其主。媒体普遍关注他登场后会收到主场球迷的掌声还是嘘声，以及主教练是否会在关键时刻安排他首发冲阵。`,
        `The big talking point centers on ${fsEn}, who spent key years with the opposition before switching sides. Eyes will be on the crowd's reception — and whether he gets the nod from the start.`
      ),
      relatedClubIds: [userClub.id, oppClub.id],
      relatedPlayerIds: [formerStar.id],
      category: 'press',
      importance: 'normal',
      read: false
    });
  }
}
