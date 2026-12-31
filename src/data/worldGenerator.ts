import { commitRngToState, freshWorldSeed, rng as engineRng, seedRng } from '../engine/rng';
import { FORMATIONS } from './formations';
import { t, displayClubName } from '../i18n';
import { displayCity, displayLeague, displayStadium } from '../i18n/gameLabels';
import { lookupRealContractEndSeason } from './realContracts';
import { anchoredStarsForClub } from './leagues/englandSupplement';
import { REAL_CLUB_HONOURS } from './leagues/clubHonours';
import { CHAMPIONSHIP_CLUBS, PREMIER_LEAGUE_CLUBS } from './leagues/england';
import { LA_LIGA_CLUBS, SEGUNDA_CLUBS } from './leagues/spain';
import { SERIE_A_CLUBS, SERIE_B_CLUBS } from './leagues/italy';
import { BUNDESLIGA_2_CLUBS, BUNDESLIGA_CLUBS } from './leagues/germany';
import { LIGUE_1_CLUBS, LIGUE_2_CLUBS } from './leagues/france';
import {
  EERSTE_DIVISIE_CLUBS,
  EREDIVISIE_CLUBS,
  LIGA_PORTUGAL_2_CLUBS,
  OTHER_EURO_CLUBS,
  PRIMEIRA_LIGA_CLUBS
} from './leagues/netherlandsPortugal';
import { SUPER_LIG_CLUBS } from './leagues/turkey';
import { PRO_LEAGUE_CLUBS } from './leagues/belgium';
import { SCOTTISH_PREM_CLUBS } from './leagues/scotland';
import { AUSTRIAN_BL_CLUBS } from './leagues/austria';
import { SWISS_SUPER_CLUBS } from './leagues/switzerland';
import { SAUDI_PRO_CLUBS } from './leagues/saudi';
import type { RealClubSeed, RealPlayerSeed } from './leagues/types';
import type {
  Club,
  ClubPastManagerRecord,
  ClubPastRankPoint,
  ClubTransferRecord,
  ClubTrophyGroup,
  DetailedRole,
  FormationId,
  GameState,
  League,
  ManagerCreationConfig,
  ManagerProfile,
  Player,
  PlayerAttributes,
  PlayerCareerSeason,
  PlayerValuePoint,
  Position,
  RoleDuty,
  SandboxConfig,
  StaffMember,
  StaffRole,
  Tactics,
  YouthLeagueState
} from '../types/game';
import {
  calculateCA,
  calculateFairWage,
  calculateMarketValue,
  clamp,
  createEmptyPeriodStats,
  defaultPersonalityFromSeed,
  generateAvatarConfig,
  generateRoleProficiency,
  getDetailedRoleFit,
  getPositionFitScore,
  getSquadTier,
  hashString,
  randInt,
  rollPlayerConditionArrow,
  scaleDownAttributesV21,
  uid
} from '../engine/utils';
import {
  createInitialStandings,
  cupEntryBracket,
  generateDomesticCupRound1Fixtures,
  generateLeagueSchedule,
  generatePreseasonFriendlies,
  SEASON_END_DATE,
  SEASON_START_DATE
} from '../engine/scheduler';
import { createInitialEuropeanCompetitions } from '../engine/uefaEngine';
import { createFreeAgentStaffPool, createStaffMember } from '../engine/staffEngine';
import { CLUB_ANCHORS } from './clubAnchors';
import { NAME_POOLS, drawPairedName } from './namePools';
import { computeInitialManagerProfileStats } from '../engine/managerEngine';
import { refreshAgentPitches } from '../engine/rivalryAndAgentEngine';
import { assignDerivedSquadStatuses, deriveSquadStatus } from '../engine/squadStatusEngine';
import { seedInitialScoutBriefings } from '../engine/scoutingEngine';
import { seedInitialStaffBriefings } from '../engine/staffBriefingsEngine';
import { createDomesticCupDraw, seedCupPool, triggerBoardMeeting } from '../engine/boardAndCupDrawEngine';
import { getLatestRealMarketValue, lookupRealCareerHistory } from './realCareerHistory';

const EURO_FIRST = [
  'Lucas', 'Oliver', 'Mateo', 'Hugo', 'Liam', 'Noah', 'Leo', 'Ethan',
  'Julian', 'Marco', 'Luka', 'Alex', 'Thomas', 'Daniel', 'David', 'Max',
  'Gabriel', 'Theo', 'Enzo', 'Diogo', 'Bram', 'Kilian', 'Rafael', 'Sander',
  'Felix', 'Timo', 'Nils', 'Mathis', 'Lorenzo', 'Tomas', 'Adrian', 'Oscar',
  'Benjamin', 'Samuel', 'Sebastian', 'Christian', 'Henrik', 'Soren', 'Emil', 'Milos',
  'Filip', 'Jakub', 'Matej', 'Ivan', 'Stefan', 'Viktor', 'Yusuf', 'Tarik'
];
const CN_FIRST = [
  '卢卡斯', '奥利弗', '马特奥', '雨果', '利亚姆', '诺亚', '莱奥', '伊桑',
  '朱利安', '马尔科', '卢卡', '亚历克斯', '托马斯', '丹尼尔', '大卫', '马克斯',
  '加布里埃尔', '西奥', '恩佐', '迪奥戈', '布拉姆', '基利安', '拉斐尔', '桑德',
  '费利克斯', '蒂莫', '尼尔斯', '马蒂斯', '洛伦佐', '托马什', '阿德里安', '奥斯卡',
  '本杰明', '萨缪尔', '塞巴斯蒂安', '克里斯蒂安', '亨里克', '索伦', '埃米尔', '米洛什',
  '菲利普', '雅库布', '马泰', '伊万', '斯特凡', '维克托', '尤素夫', '塔里克'
];
const EURO_LAST = [
  'Silva', 'Smith', 'Müller', 'García', 'Rossi', 'Dubois', 'Jansen', 'Kowalski',
  'Taylor', 'Brown', 'López', 'Moreau', 'Weber', 'Bakker', 'Hansen', 'Santos',
  'Ferreira', 'Costa', 'Bianchi', 'Fischer', 'Laurent', 'De Vries', 'Almeida', 'Navarro',
  'Romano', 'Simon', 'Van Dijk', 'Ribeiro', 'Meier', 'Lindqvist', 'Nowak', 'Martins',
  'Keller', 'Vidal', 'Pellegrini', 'Sánchez', 'Kovac', 'Popovic', 'Horvat', 'Zielinski',
  'Bauer', 'Eriksen', 'Nystrom', 'Solberg', 'Petrovic', 'Babic', 'Dragovic', 'Demir'
];
const CN_LAST = [
  '席尔瓦', '史密斯', '穆勒', '加西亚', '罗西', '杜波依斯', '扬森', '科瓦尔斯基',
  '泰勒', '布朗', '洛佩斯', '莫罗', '韦伯', '巴克尔', '汉森', '桑托斯',
  '费雷拉', '科斯塔', '比安奇', '菲舍尔', '洛朗', '德弗里斯', '阿尔梅达', '纳瓦罗',
  '罗马诺', '西蒙', '范戴克', '里贝罗', '迈尔', '林德奎斯特', '诺瓦克', '马丁斯',
  '凯勒', '比达尔', '佩莱格里尼', '桑切斯', '科瓦奇', '波波维奇', '霍瓦特', '泽林斯基',
  '鲍尔', '埃里克森', '尼斯特伦', '索尔贝格', '佩特罗维奇', '巴比奇', '德拉戈维奇', '德米尔'
];

const NATION_POOLS: Record<
  string,
  { cnFirst: string[]; enFirst: string[]; cnLast: string[]; enLast: string[] }
> = {
  英格兰: {
    cnFirst: ['奥利弗', '哈里', '杰克', '乔治', '诺亚', '利奥', '亚瑟', '查理', '埃利奥特', '阿尔菲', '奥斯卡', '芬利', '卡勒姆', '哈维', '本杰明', '梅森', '利亚姆', '迪伦', '康纳', '科尔', '泰勒', '摩根', '托比', '瑞安'],
    enFirst: ['Oliver', 'Harry', 'Jack', 'George', 'Noah', 'Leo', 'Arthur', 'Charlie', 'Elliot', 'Alfie', 'Oscar', 'Finley', 'Callum', 'Harvey', 'Benjamin', 'Mason', 'Liam', 'Dylan', 'Connor', 'Cole', 'Tyler', 'Morgan', 'Toby', 'Ryan'],
    cnLast: ['泰勒', '布朗', '埃文斯', '沃克', '赖特', '罗宾逊', '汤普森', '怀特', '休斯', '爱德华兹', '哈里斯', '克拉克', '刘易斯', '沃森', '布鲁克斯', '格林', '贝克', '贝内特', '福斯特', '卡特', '墨菲', '库珀', '格雷', '摩根'],
    enLast: ['Taylor', 'Brown', 'Evans', 'Walker', 'Wright', 'Robinson', 'Thompson', 'White', 'Hughes', 'Edwards', 'Harris', 'Clarke', 'Lewis', 'Watson', 'Brooks', 'Green', 'Baker', 'Bennett', 'Foster', 'Carter', 'Murphy', 'Cooper', 'Gray', 'Morgan']
  },
  西班牙: {
    cnFirst: ['马特奥', '卢卡斯', '巴勃罗', '雨果', '达尼', '伊克尔', '塞尔吉', '哈维', '乌奈', '马克', '阿尔瓦罗', '亚历克斯', '阿德里安', '劳尔', '赫苏斯', '奥伊尔', '贝尼亚特', '贡萨洛', '罗德里', '佩德里', '博尔哈', '埃里克', '伊尼戈', '巴斯'],
    enFirst: ['Mateo', 'Lucas', 'Pablo', 'Hugo', 'Dani', 'Iker', 'Sergi', 'Javi', 'Unai', 'Marc', 'Álvaro', 'Álex', 'Adrián', 'Raúl', 'Jesús', 'Oier', 'Beñat', 'Gonzalo', 'Rodri', 'Pedri', 'Borja', 'Eric', 'Iñigo', 'Brais'],
    cnLast: ['加西亚', '罗德里格斯', '洛佩斯', '马丁内斯', '桑切斯', '佩雷斯', '戈麦斯', '纳瓦罗', '托雷斯', '鲁伊斯', '莫雷诺', '卡斯特罗', '多明格斯', '埃尔南德斯', '拉莫斯', '吉尔', '塞尔达', '门德斯', '奥尔蒂斯', '瓦莱斯', '布拉沃', '维加', '加里多', '科尔多瓦'],
    enLast: ['García', 'Rodríguez', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Navarro', 'Torres', 'Ruiz', 'Moreno', 'Castro', 'Domínguez', 'Hernández', 'Ramos', 'Gil', 'Cerdá', 'Méndez', 'Ortiz', 'Vallés', 'Bravo', 'Vega', 'Garrido', 'Córdoba']
  },
  意大利: {
    cnFirst: ['洛伦佐', '莱昂纳多', '马泰奥', '弗朗切斯科', '亚历山德罗', '安德烈亚', '加布里埃尔', '尼科洛', '托马索', '大卫', '费德里科', '马尔科', '西蒙尼', '斯特凡诺', '卢卡', '马蒂亚', '菲利波', '贾科莫', '里卡多', '埃多阿尔多', '皮耶罗', '瓦伦蒂诺', '达里奥', '克里斯蒂安'],
    enFirst: ['Lorenzo', 'Leonardo', 'Matteo', 'Francesco', 'Alessandro', 'Andrea', 'Gabriele', 'Nicolò', 'Tommaso', 'Davide', 'Federico', 'Marco', 'Simone', 'Stefano', 'Luca', 'Mattia', 'Filippo', 'Giacomo', 'Riccardo', 'Edoardo', 'Piero', 'Valentino', 'Dario', 'Christian'],
    cnLast: ['罗西', '比安奇', '里奇', '马里诺', '格雷科', '布鲁诺', '加洛', '孔蒂', '德卢卡', '莫雷蒂', '隆巴尔迪', '巴尔巴里', '费拉里', '埃斯波西托', '科斯塔', '丰塔纳', '圣托罗', '卡鲁索', '马蒂尼', '莱昂内', '隆戈', '帕里西', '里纳尔迪', '维塔莱'],
    enLast: ['Rossi', 'Bianchi', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Moretti', 'Lombardi', 'Barbieri', 'Ferrari', 'Esposito', 'Costa', 'Fontana', 'Santoro', 'Caruso', 'Martini', 'Leone', 'Longo', 'Parisi', 'Rinaldi', 'Vitale']
  },
  德国: {
    cnFirst: ['卢卡斯', '莱昂', '芬恩', '保罗', '约纳斯', '费利克斯', '蒂姆', '扬', '马克斯', '尼克拉斯', '朱利安', '莫里茨', '马里乌斯', '帕斯卡尔', '弗洛里安', '托比亚斯', '塞巴斯蒂安', '法比安', '扬尼斯', '莱纳德', '伦纳特', '亨德里克', '菲利普', '马文'],
    enFirst: ['Lukas', 'Leon', 'Finn', 'Paul', 'Jonas', 'Felix', 'Tim', 'Jan', 'Max', 'Niklas', 'Julian', 'Moritz', 'Marius', 'Pascal', 'Florian', 'Tobias', 'Sebastian', 'Fabian', 'Jannis', 'Lennard', 'Lennart', 'Hendrik', 'Philipp', 'Marvin'],
    cnLast: ['穆勒', '施密特', '韦伯', '菲舍尔', '迈尔', '瓦格纳', '贝克尔', '霍夫曼', '鲍尔', '科赫', '里希特', '克莱因', '施奈德', '沃尔夫', '施罗德', '诺伊曼', '施瓦茨', '齐默尔曼', '布劳恩', '克吕格尔', '克拉夫特', '莱曼', '克劳泽', '哈特曼'],
    enLast: ['Müller', 'Schmidt', 'Weber', 'Fischer', 'Meier', 'Wagner', 'Becker', 'Hoffmann', 'Bauer', 'Koch', 'Richter', 'Klein', 'Schneider', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Kraft', 'Lehmann', 'Krause', 'Hartmann']
  },
  法国: {
    cnFirst: ['卢卡斯', '雨果', '恩佐', '加布里埃尔', '拉斐尔', '路易', '西奥', '朱尔斯', '阿蒂尔', '诺亚', '伊桑', '马蒂斯', '基利安', '保罗', '安托万', '亚历克西', '马修', '雷米', '巴蒂斯特', '罗曼', '伊莱亚斯', '穆萨', '阿马杜', '优素福'],
    enFirst: ['Lucas', 'Hugo', 'Enzo', 'Gabriel', 'Raphaël', 'Louis', 'Théo', 'Jules', 'Arthur', 'Noah', 'Ethan', 'Mathis', 'Kylian', 'Paul', 'Antoine', 'Alexis', 'Matthieu', 'Rémi', 'Baptiste', 'Romain', 'Ilyas', 'Moussa', 'Amadou', 'Youssouf'],
    cnLast: ['杜波依斯', '莫罗', '洛朗', '西蒙', '米歇尔', '勒费夫尔', '勒鲁', '富尼耶', '吉拉尔', '博内', '弗朗索瓦', '卢瓦', '贝尔纳', '马丁', '托马', '罗贝尔', '理查德', '佩蒂特', '迪朗', '莫兰', '戈捷', '梅西耶', '贝特朗', '文森特'],
    enLast: ['Dubois', 'Moreau', 'Laurent', 'Simon', 'Michel', 'Lefèvre', 'Leroux', 'Fournier', 'Girard', 'Bonnet', 'François', 'Roy', 'Bernard', 'Martin', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Morin', 'Gautier', 'Mercier', 'Bertrand', 'Vincent']
  },
  荷兰: {
    cnFirst: ['布拉姆', '桑德', '丹', '塞姆', '鲁本', '蒂斯', '芬恩', '卢克', '斯文', '耶伦', '诺亚', '尤里', '博特', '基斯', '梅斯', '泰斯', '昆滕', '尤里安', '斯泰恩', '瓦乌特', '马尔滕', '巴斯', '约斯特', '尼尔斯'],
    enFirst: ['Bram', 'Sander', 'Daan', 'Sem', 'Ruben', 'Thijs', 'Finn', 'Luuk', 'Sven', 'Jeroen', 'Noah', 'Youri', 'Bart', 'Kees', 'Mees', 'Teun', 'Quinten', 'Jurriën', 'Stijn', 'Wout', 'Maarten', 'Bas', 'Joost', 'Niels'],
    cnLast: ['德弗里斯', '扬森', '巴克尔', '范戴克', '菲瑟', '斯密特', '梅耶尔', '德容', '穆尔德', '博斯', '亨德里克斯', '范登贝尔赫', '范德贝克', '科克', '范莱文', '德克尔', '布鲁因', '费尔梅尔', '沃斯', '斯豪滕', '德维特', '范埃克', '范赫克', '布洛克'],
    enLast: ['De Vries', 'Jansen', 'Bakker', 'Van Dijk', 'Visser', 'Smit', 'Meijer', 'De Jong', 'Mulder', 'Bos', 'Hendriks', 'Van den Berg', 'Van de Beek', 'Kok', 'Van Leeuwen', 'Dekker', 'Brouwer', 'Vermeer', 'Vos', 'Schouten', 'De Wit', 'Van Eck', 'Van Hecke', 'Blok']
  },
  葡萄牙: {
    cnFirst: ['若昂', '迪奥戈', '蒂亚戈', '托马斯', '罗德里戈', '阿方索', '贡萨洛', '佩德罗', '贝尔纳多', '马丁', '努诺', '弗朗西斯科', '鲁本', '拉斐尔', '丹尼尔', '安东尼奥', '维托尔', '杜阿尔特', '马特乌斯', '布鲁诺', '米格尔', '菲利佩', '热奥瓦尼', '雷纳托'],
    enFirst: ['João', 'Diogo', 'Tiago', 'Tomás', 'Rodrigo', 'Afonso', 'Gonçalo', 'Pedro', 'Bernardo', 'Martim', 'Nuno', 'Francisco', 'Rúben', 'Rafael', 'Daniel', 'António', 'Vítor', 'Duarte', 'Mateus', 'Bruno', 'Miguel', 'Filipe', 'Geovany', 'Renato'],
    cnLast: ['席尔瓦', '桑托斯', '费雷拉', '科斯塔', '佩雷拉', '奥利维拉', '马丁斯', '里贝罗', '阿尔梅达', '费尔南德斯', '卡瓦略', '门德斯', '罗德里格斯', '戈麦斯', '苏亚雷斯', '泰谢拉', '平托', '维埃拉', '努内斯', '莫雷拉', '卡多索', '蒙泰罗', '洛佩斯', '达席尔瓦'],
    enLast: ['Silva', 'Santos', 'Ferreira', 'Costa', 'Pereira', 'Oliveira', 'Martins', 'Ribeiro', 'Almeida', 'Fernandes', 'Carvalho', 'Mendes', 'Rodrigues', 'Gomes', 'Soares', 'Teixeira', 'Pinto', 'Vieira', 'Nunes', 'Moreira', 'Cardoso', 'Monteiro', 'Lopes', 'Da Silva']
  },
  巴西: {
    cnFirst: ['加布里埃尔', '马特乌斯', '维尼修斯', '佩德罗', '卡约', '卢卡斯', '拉斐尔', '古斯塔沃', '布鲁诺', '费利佩', '蒂亚戈', '伊戈尔', '考阿', '恩德里克', '埃斯特旺', '萨维奥'],
    enFirst: ['Gabriel', 'Matheus', 'Vinícius', 'Pedro', 'Caio', 'Lucas', 'Rafael', 'Gustavo', 'Bruno', 'Felipe', 'Thiago', 'Igor', 'Kauã', 'Endrick', 'Estêvão', 'Savinho'],
    cnLast: ['席尔瓦', '桑托斯', '奥利维拉', '索萨', '利马', '佩雷拉', '费雷拉', '科斯塔', '阿尔维斯', '卡瓦略', '吉马良斯', '帕奎塔', '热苏斯', '里贝罗', '罗查', '巴博萨'],
    enLast: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Lima', 'Pereira', 'Ferreira', 'Costa', 'Alves', 'Carvalho', 'Guimarães', 'Paquetá', 'Jesus', 'Ribeiro', 'Rocha', 'Barbosa']
  },
  尼日利亚: {
    cnFirst: ['维克托', '萨缪尔', '阿德莫拉', '奥拉', '威弗雷德', '亚历克斯', '卡莱布', '奇迪', '塔伊沃', '凯莱奇', '摩西', '奥比'],
    enFirst: ['Victor', 'Samuel', 'Ademola', 'Ola', 'Wilfred', 'Alex', 'Caleb', 'Chidi', 'Taiwo', 'Kelechi', 'Moses', 'Obi'],
    cnLast: ['奥斯梅恩', '伊沃比', '恩迪迪', '巴锡', '阿伊纳', '西蒙', '卢克曼', '阿沃尼伊', '奥涅卡', '萨迪克', '埃尤克', '巴洛贡'],
    enLast: ['Osimhen', 'Iwobi', 'Ndidi', 'Bassey', 'Aina', 'Simon', 'Lookman', 'Awoniyi', 'Onyeka', 'Sadiq', 'Ejuke', 'Balogun']
  }
};

export function generateUniqueNames(
  usedNames?: Set<string>,
  country?: string
): { name: string; englishName: string } {
  if (country && NAME_POOLS[country]) {
    return drawPairedName(country, usedNames, engineRng);
  }
  const pool = (country && NATION_POOLS[country]) || null;
  const cnF = pool ? pool.cnFirst : CN_FIRST;
  const enF = pool ? pool.enFirst : EURO_FIRST;
  const cnL = pool ? pool.cnLast : CN_LAST;
  const enL = pool ? pool.enLast : EURO_LAST;

  for (let attempt = 0; attempt < 96; attempt++) {
    const fIdx = Math.floor(engineRng() * cnF.length);
    const lIdx = Math.floor(engineRng() * cnL.length);
    const cn = `${cnF[fIdx]}·${cnL[lIdx]}`;
    if (!usedNames || !usedNames.has(cn)) {
      usedNames?.add(cn);
      return { name: cn, englishName: `${enF[fIdx]} ${enL[lIdx]}` };
    }
  }
  for (let attempt = 0; attempt < 96; attempt++) {
    const fIdx = Math.floor(engineRng() * CN_FIRST.length);
    const lIdx = Math.floor(engineRng() * CN_LAST.length);
    const cn = `${CN_FIRST[fIdx]}·${CN_LAST[lIdx]}`;
    if (!usedNames || !usedNames.has(cn)) {
      usedNames?.add(cn);
      return { name: cn, englishName: `${EURO_FIRST[fIdx]} ${EURO_LAST[lIdx]}` };
    }
  }
  const fIdx = Math.floor(engineRng() * cnF.length);
  const mIdx = Math.floor(engineRng() * cnF.length);
  const lIdx = Math.floor(engineRng() * cnL.length);
  const fallbackName = `${cnF[fIdx]}·${cnF[mIdx]}·${cnL[lIdx]}`;
  usedNames?.add(fallbackName);
  return { name: fallbackName, englishName: `${enF[fIdx]} ${enF[mIdx]} ${enL[lIdx]}` };
}

export interface LeagueConfig {
  id: string;
  name: string;
  country: string;
  tier: 1 | 2;
  promo: number;
  releg: number;
  prize: number;
  uclSpots?: number;
  uelSpots?: number;
  ueclSpots?: number;
  cupId: string;
  cupName: string;
  seeds: RealClubSeed[];
}

export const LEAGUE_CONFIGS: LeagueConfig[] = [
  { id: 'premier_league', name: '英格兰超级联赛', country: '英格兰', tier: 1, promo: 0, releg: 3, prize: 55_000_000, uclSpots: 5, uelSpots: 2, ueclSpots: 1, cupId: 'cup_eng', cupName: '英格兰足总杯', seeds: PREMIER_LEAGUE_CLUBS },
  { id: 'championship', name: '英格兰冠军联赛', country: '英格兰', tier: 2, promo: 3, releg: 0, prize: 15_000_000, cupId: 'cup_eng', cupName: '英格兰足总杯', seeds: CHAMPIONSHIP_CLUBS },
  { id: 'la_liga', name: '西班牙甲级联赛', country: '西班牙', tier: 1, promo: 0, releg: 3, prize: 48_000_000, uclSpots: 4, uelSpots: 2, ueclSpots: 1, cupId: 'cup_esp', cupName: '西班牙国王杯', seeds: LA_LIGA_CLUBS },
  { id: 'segunda', name: '西班牙乙级联赛', country: '西班牙', tier: 2, promo: 3, releg: 0, prize: 10_000_000, cupId: 'cup_esp', cupName: '西班牙国王杯', seeds: SEGUNDA_CLUBS },
  { id: 'serie_a', name: '意大利甲级联赛', country: '意大利', tier: 1, promo: 0, releg: 3, prize: 45_000_000, uclSpots: 4, uelSpots: 2, ueclSpots: 1, cupId: 'cup_ita', cupName: '意大利杯', seeds: SERIE_A_CLUBS },
  { id: 'serie_b', name: '意大利乙级联赛', country: '意大利', tier: 2, promo: 3, releg: 0, prize: 9_000_000, cupId: 'cup_ita', cupName: '意大利杯', seeds: SERIE_B_CLUBS },
  { id: 'bundesliga', name: '德国甲级联赛', country: '德国', tier: 1, promo: 0, releg: 2, prize: 46_000_000, uclSpots: 4, uelSpots: 2, ueclSpots: 1, cupId: 'cup_ger', cupName: '德国杯', seeds: BUNDESLIGA_CLUBS },
  { id: 'bundesliga_2', name: '德国乙级联赛', country: '德国', tier: 2, promo: 2, releg: 0, prize: 10_000_000, cupId: 'cup_ger', cupName: '德国杯', seeds: BUNDESLIGA_2_CLUBS },
  { id: 'ligue_1', name: '法国甲级联赛', country: '法国', tier: 1, promo: 0, releg: 2, prize: 36_000_000, uclSpots: 3, uelSpots: 2, ueclSpots: 1, cupId: 'cup_fra', cupName: '法国杯', seeds: LIGUE_1_CLUBS },
  { id: 'ligue_2', name: '法国乙级联赛', country: '法国', tier: 2, promo: 2, releg: 0, prize: 7_500_000, cupId: 'cup_fra', cupName: '法国杯', seeds: LIGUE_2_CLUBS },
  { id: 'eredivisie', name: '荷兰甲级联赛', country: '荷兰', tier: 1, promo: 0, releg: 2, prize: 18_000_000, uclSpots: 2, uelSpots: 2, ueclSpots: 1, cupId: 'cup_ned', cupName: '荷兰杯', seeds: EREDIVISIE_CLUBS },
  { id: 'eerste_divisie', name: '荷兰乙级联赛', country: '荷兰', tier: 2, promo: 2, releg: 0, prize: 4_500_000, cupId: 'cup_ned', cupName: '荷兰杯', seeds: EERSTE_DIVISIE_CLUBS },
  { id: 'primeira_liga', name: '葡萄牙超级联赛', country: '葡萄牙', tier: 1, promo: 0, releg: 2, prize: 18_000_000, uclSpots: 2, uelSpots: 2, ueclSpots: 1, cupId: 'cup_por', cupName: '葡萄牙杯', seeds: PRIMEIRA_LIGA_CLUBS },
  { id: 'liga_portugal_2', name: '葡萄牙甲级联赛', country: '葡萄牙', tier: 2, promo: 2, releg: 0, prize: 4_000_000, cupId: 'cup_por', cupName: '葡萄牙杯', seeds: LIGA_PORTUGAL_2_CLUBS },
  // v3.1 Tier-1 expansion (real Transfermarkt 2025/26 squads, no tier 2)
  { id: 'super_lig', name: '土耳其超级联赛', country: '土耳其', tier: 1, promo: 0, releg: 0, prize: 14_000_000, uclSpots: 1, uelSpots: 1, ueclSpots: 1, cupId: 'cup_tur', cupName: '土耳其杯', seeds: SUPER_LIG_CLUBS },
  { id: 'pro_league', name: '比利时甲级联赛', country: '比利时', tier: 1, promo: 0, releg: 0, prize: 12_000_000, uclSpots: 1, uelSpots: 1, ueclSpots: 1, cupId: 'cup_bel', cupName: '比利时杯', seeds: PRO_LEAGUE_CLUBS },
  { id: 'scottish_prem', name: '苏格兰超级联赛', country: '苏格兰', tier: 1, promo: 0, releg: 0, prize: 10_000_000, uclSpots: 1, uelSpots: 1, ueclSpots: 1, cupId: 'cup_sco', cupName: '苏格兰足总杯', seeds: SCOTTISH_PREM_CLUBS },
  { id: 'austrian_bl', name: '奥地利超级联赛', country: '奥地利', tier: 1, promo: 0, releg: 0, prize: 9_000_000, uclSpots: 1, uelSpots: 1, ueclSpots: 1, cupId: 'cup_aut', cupName: '奥地利杯', seeds: AUSTRIAN_BL_CLUBS },
  { id: 'swiss_super', name: '瑞士超级联赛', country: '瑞士', tier: 1, promo: 0, releg: 0, prize: 9_000_000, uclSpots: 1, uelSpots: 1, ueclSpots: 1, cupId: 'cup_sui', cupName: '瑞士杯', seeds: SWISS_SUPER_CLUBS },
  { id: 'saudi_pro_league', name: '沙特职业联赛', country: '沙特阿拉伯', tier: 1, promo: 0, releg: 0, prize: 20_000_000, uclSpots: 0, uelSpots: 0, ueclSpots: 0, cupId: 'cup_sau', cupName: '沙特国王杯', seeds: SAUDI_PRO_CLUBS }
];

const ARCHETYPE_PROFILES: Partial<Record<DetailedRole, Partial<Record<keyof PlayerAttributes, number>>>> = {
  GK: { reflexes: 1, handling: 1, positioning: 1 },
  CB: { marking: 2, heading: 2, strength: 2, jumping: 2, crossing: -3 },
  LB: { pace: 2, acceleration: 2, crossing: 3, stamina: 2, heading: -2, strength: -1 },
  RB: { pace: 2, acceleration: 2, crossing: 3, stamina: 2, heading: -2, strength: -1 },
  LWB: { pace: 2, acceleration: 2, crossing: 3, stamina: 2, dribbling: 1, heading: -2 },
  RWB: { pace: 2, acceleration: 2, crossing: 3, stamina: 2, dribbling: 1, heading: -2 },
  DM: { tackling: 3, marking: 2, positioning: 2, workRate: 2, strength: 1, finishing: -2 },
  CM: { passing: 1, vision: 1, workRate: 1, stamina: 1 },
  CAM: { vision: 3, passing: 2, dribbling: 2, firstTouch: 2, offTheBall: 2, tackling: -3, marking: -3 },
  LW: { pace: 3, acceleration: 3, dribbling: 3, crossing: 2, agility: 2, strength: -2, heading: -2 },
  RW: { pace: 3, acceleration: 3, dribbling: 3, crossing: 2, agility: 2, strength: -2, heading: -2 },
  ST: { finishing: 2, composure: 2, offTheBall: 2, heading: 1, strength: 1 }
};

// REQ-A5 anchoring: real named players are generated from a seed derived
// from club + name, so CA/PA/wage/contract/attributes are identical on every
// new game instead of being re-rolled. Generated players stay random.
function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let z = Math.imul(a ^ (a >>> 15), 1 | a);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
type Rng = () => number;
const rngInt = (rng: Rng) => (min: number, max: number) =>
  min + Math.floor(rng() * (max - min + 1));

function generateAttributesForRole(
  pos: Position,
  targetCA200: number,
  primaryRole?: DetailedRole,
  rng?: Rng
): PlayerAttributes {
  const ri = rng ? rngInt(rng) : randInt;
  // Inverse approximate W in [3..19.2] from CA in [40..200]
  const norm = clamp((targetCA200 - 35) / 165, 0.05, 0.99);
  const w = 3 + 16.2 * Math.pow(norm, 1 / 1.08);
  const base = (offset = 0) => clamp(Math.round(w + offset + ri(-1, 2)), 3, 20);
  const low = () => clamp(Math.round(w - ri(3, 7)), 2, 16);

  let rawAttrs: PlayerAttributes;
  if (pos === 'GK') {
    rawAttrs = {
      finishing: ri(1, 4),
      longShots: ri(1, 4),
      passing: base(-2),
      dribbling: ri(2, 6),
      tackling: ri(2, 5),
      marking: ri(2, 5),
      heading: ri(3, 8),
      firstTouch: base(-2),
      crossing: ri(1, 5),
      vision: base(-2),
      decisions: base(0),
      composure: base(0),
      positioning: base(1),
      offTheBall: ri(2, 6),
      workRate: base(-1),
      leadership: base(0),
      determination: base(1),
      pace: base(-4),
      acceleration: base(-3),
      stamina: base(-2),
      strength: base(0),
      jumping: base(1),
      agility: base(0),
      reflexes: base(2),
      handling: base(2)
    };
  } else if (pos === 'DEF') {
    rawAttrs = {
      finishing: low(),
      longShots: low(),
      passing: base(-1),
      dribbling: base(-2),
      tackling: base(2),
      marking: base(2),
      heading: base(2),
      firstTouch: base(-1),
      crossing: base(-1),
      vision: base(-2),
      decisions: base(0),
      composure: base(0),
      positioning: base(2),
      offTheBall: base(-2),
      workRate: base(1),
      leadership: base(0),
      determination: base(1),
      pace: base(0),
      acceleration: base(0),
      stamina: base(1),
      strength: base(2),
      jumping: base(2),
      agility: base(-1),
      reflexes: ri(1, 4),
      handling: ri(1, 4)
    };
  } else if (pos === 'MID') {
    rawAttrs = {
      finishing: base(-1),
      longShots: base(1),
      passing: base(2),
      dribbling: base(1),
      tackling: base(0),
      marking: base(0),
      heading: base(-1),
      firstTouch: base(2),
      crossing: base(0),
      vision: base(2),
      decisions: base(1),
      composure: base(1),
      positioning: base(0),
      offTheBall: base(1),
      workRate: base(1),
      leadership: base(0),
      determination: base(1),
      pace: base(0),
      acceleration: base(0),
      stamina: base(2),
      strength: base(-1),
      jumping: base(-1),
      agility: base(1),
      reflexes: ri(1, 4),
      handling: ri(1, 4)
    };
  } else {
    rawAttrs = {
      finishing: base(2),
      longShots: base(1),
      passing: base(-1),
      dribbling: base(2),
      tackling: low(),
      marking: low(),
      heading: base(0),
      firstTouch: base(1),
      crossing: base(0),
      vision: base(0),
      decisions: base(0),
      composure: base(2),
      positioning: base(1),
      offTheBall: base(2),
      workRate: base(0),
      leadership: base(-1),
      determination: base(1),
      pace: base(2),
      acceleration: base(2),
      stamina: base(0),
      strength: base(0),
      jumping: base(0),
      agility: base(2),
      reflexes: ri(1, 4),
      handling: ri(1, 4)
    };
  }

  const profile = primaryRole ? ARCHETYPE_PROFILES[primaryRole] : undefined;
  if (profile) {
    for (const [k, delta] of Object.entries(profile)) {
      const key = k as keyof PlayerAttributes;
      rawAttrs[key] = clamp(rawAttrs[key] + (delta ?? 0), 1, 20);
    }
  }
  return rawAttrs;
}

function seedPastCareer(
  pos: Position,
  ca: number,
  age: number,
  currentValue: number,
  clubName: string,
  compName: string,
  season: number,
  rng?: Rng
): { careerHistory: PlayerCareerSeason[]; valueHistory: PlayerValuePoint[] } {
  const ri = rng ? rngInt(rng) : randInt;
  const rf = rng ?? engineRng;
  const seasonsToSeed = age <= 19 ? 1 : age <= 21 ? 2 : 3;
  const careerHistory: PlayerCareerSeason[] = [];
  const valueHistory: PlayerValuePoint[] = [];

  for (let i = seasonsToSeed; i >= 1; i--) {
    const s = season - i;
    const pastAge = Math.max(17, age - i);
    const pastCA =
      age <= 23
        ? clamp(ca - i * ri(4, 9), 70, ca)
        : age >= 30
          ? clamp(ca + Math.min(10, i * ri(2, 4)), ca, 195)
          : clamp(ca - i * ri(0, 3), 75, ca);
    const pastValue = Math.max(
      100_000,
      Math.round(
        (calculateMarketValue(pastCA, Math.max(pastCA, ca), pastAge) * (0.94 + rf() * 0.12)) /
          50_000
      ) * 50_000
    );
    const apps = age <= 20 && i > 1 ? ri(6, 18) : ri(22, 37);
    const goals =
      pos === 'FWD'
        ? Math.round((pastCA / 180) * ri(8, 21))
        : pos === 'MID'
          ? Math.round((pastCA / 180) * ri(2, 9))
          : pos === 'DEF'
            ? ri(0, 3)
            : 0;
    const assists =
      pos === 'MID'
        ? Math.round((pastCA / 180) * ri(3, 12))
        : pos === 'FWD'
          ? ri(2, 7)
          : pos === 'DEF'
            ? ri(0, 4)
            : 0;
    const avgRating = Number(
      clamp(6.3 + (pastCA - 115) * 0.017 + (rf() * 0.28 - 0.14), 6.2, 8.15).toFixed(2)
    );

    careerHistory.push({
      season: s,
      clubName,
      competitionName: compName,
      appearances: apps,
      goals,
      assists,
      avgRating,
      marketValue: pastValue
    });
    valueHistory.push({
      label: `${String(s).slice(-2)}/${String(s + 1).slice(-2)}`,
      value: pastValue
    });
  }

  valueHistory.push({
    label: `${String(season).slice(-2)}/${String(season + 1).slice(-2)}`,
    value: currentValue
  });

  return { careerHistory, valueHistory };
}

export function createPlayer(opts: {
  clubId: string | null;
  clubName?: string;
  compName?: string;
  leagueId?: string;
  pos: Position;
  primaryRole?: DetailedRole;
  targetCA: number; // 1..200
  targetPA?: number; // 1..200
  age?: number;
  name?: string;
  englishName?: string;
  nationality?: string;
  preferredFoot?: 'L' | 'R' | 'Both';
  squadNumber?: number;
  isYouth?: boolean;
  squadTier?: 'first' | 'u21' | 'u18';
  clubTrained?: boolean;
  homegrownCountry?: boolean;
  registeredLeague?: boolean;
  registeredEurope?: boolean;
  season: number;
  scouted?: boolean;
  usedNames?: Set<string>;
  /** REQ-A5: real named seed player — deterministic, never re-rolled. */
  anchored?: boolean;
}): Player {
  const anchored = Boolean(opts.anchored && opts.name);
  const rng = anchored
    ? mulberry32(hashString(`anchor:${opts.clubId}:${opts.englishName ?? opts.name}`))
    : undefined;
  const ri = rng ? rngInt(rng) : randInt;
  const rf = rng ?? engineRng;
  const id = anchored
    ? `pl_real_${(opts.englishName ?? opts.name!)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')}`
    : uid('pl');
  const age = opts.age ?? (opts.isYouth ? ri(15, 18) : ri(20, 32));
  const nat = opts.nationality ?? '英格兰';
  const uniquePair = opts.name ? null : generateUniqueNames(opts.usedNames, nat);
  const genName = opts.name ?? uniquePair!.name;
  const genEng = opts.englishName ?? uniquePair!.englishName;
  const foot = opts.preferredFoot ?? (rf() < 0.24 ? 'L' : 'R');
  const prof = generateRoleProficiency(opts.pos, foot, `${genName}_${opts.pos}`);
  const finalPrimaryRole = opts.primaryRole ?? prof.primaryRole;
  const roleProficiency = { ...prof.roleProficiency, [finalPrimaryRole]: 100 };

  const rawAttrs = generateAttributesForRole(opts.pos, opts.targetCA, finalPrimaryRole, rng);
  const rawCA = calculateCA(opts.pos, rawAttrs);
  // REQ-A5: anchored real players keep their curated CA exactly on every
  // new game; generated backups obey the targetCA ceiling.
  const ca = anchored
    ? clamp(Math.round(opts.targetCA), 45, 200)
    : opts.name
      ? clamp(Math.round(opts.targetCA * 0.84 + rawCA * 0.16), 45, 200)
      : clamp(Math.round(opts.targetCA * 0.86 + rawCA * 0.14), 45, 152);
  // Apply V2.1 panel attribute scale-down AFTER CA/PA/marketValue so CA/PA/marketValue stay intact!
  const attributes = scaleDownAttributesV21(rawAttrs);

  const defaultPotGain = opts.isYouth
    ? ri(26, 54)
    : age <= 21
      ? ri(10, 24)
      : age <= 25
        ? ri(3, 10)
        : 0;
  const maxDefaultPA = opts.name ? 200 : opts.isYouth ? 168 : 158;
  // Anchored PA without a curated value: deterministic age curve (+seeded
  // jitter for youngsters) instead of a fresh roll per new game.
  const anchoredPa =
    ca +
    (age <= 17 ? 34 : age === 18 ? 30 : age === 19 ? 26 : age === 20 ? 22
      : age === 21 ? 18 : age === 22 ? 14 : age === 23 ? 10 : age === 24 ? 7
      : age === 25 ? 4 : age <= 27 ? 2 : 0) +
    (age <= 23 ? ri(-3, 3) : 0);
  const pa = clamp(
    opts.targetPA ?? (anchored ? anchoredPa : ca + defaultPotGain),
    ca,
    anchored ? 196 : maxDefaultPA
  );
  const contractEndSeason = lookupRealContractEndSeason(opts.englishName, opts.season, age);
  const formulaMarketValue = calculateMarketValue(ca, pa, age, undefined, opts.pos, contractEndSeason - opts.season);
  const realMv = getLatestRealMarketValue(opts.englishName);
  const marketValue = realMv && realMv > 0 ? realMv : formulaMarketValue;

  const secondaryMap: Record<Position, Position | undefined> = {
    GK: undefined,
    DEF: rf() < 0.35 ? 'MID' : undefined,
    MID: rf() < 0.3 ? 'FWD' : rf() < 0.3 ? 'DEF' : undefined,
    FWD: rf() < 0.35 ? 'MID' : undefined
  };

  const resolvedTier = opts.squadTier ?? (opts.isYouth ? (age >= 19 ? 'u21' : 'u18') : 'first');
  const isYouthFlag = opts.isYouth ?? resolvedTier !== 'first';

  const realCareer = lookupRealCareerHistory(
    genEng,
    opts.pos,
    ca,
    age,
    marketValue,
    opts.season
  );

  const { careerHistory, valueHistory } = realCareer
    ? realCareer
    : isYouthFlag
      ? {
          careerHistory: [],
          valueHistory: [
            { label: `${String(opts.season).slice(-2)}/${String(opts.season + 1).slice(-2)}`, value: marketValue }
          ]
        }
      : seedPastCareer(
          opts.pos,
          ca,
          age,
          marketValue,
          opts.clubName ?? '自由身',
          opts.compName ?? '欧洲联赛',
          opts.season,
          rng
        );

  // Always consume the scout roll so anchored streams do not shift with
  // which club the user picked (scouted flag).
  const scoutRoll = ri(15, 45);
  const basePlayer: Player = {
    id,
    name: genName,
    englishName: genEng,
    age,
    nationality: nat,
    position: opts.pos,
    secondaryPosition: secondaryMap[opts.pos],
    primaryRole: finalPrimaryRole,
    roleProficiency,
    preferredFoot: foot,
    squadNumber: opts.squadNumber ?? ri(1, 99),
    clubId: opts.clubId,
    isYouth: isYouthFlag,
    squadTier: resolvedTier,
    homegrownCountry: opts.homegrownCountry ?? isYouthFlag,
    registeredLeague: opts.registeredLeague ?? resolvedTier === 'first',
    registeredEurope: opts.registeredEurope ?? resolvedTier === 'first',
    attributes,
    attrDeltas: {},
    ca,
    caDelta: 0,
    attrProgress: {},
    caMonthlyGain: 0,
    caSeasonGain: 0,
    pa,
    marketValue,
    valueDelta: 0,
    wage: calculateFairWage(ca, opts.leagueId),
    contractEndSeason,
    squadStatus: '替补', // refined below / per-squad in assignDerivedSquadStatuses
    squadStatusSource: 'derived',
    playingTimeLog: [],
    playingTimeDiscontent: 0,
    morale: ri(72, 88),
    fitness: ri(88, 100),
    sharpness: ri(72, 90),
    conditionArrow: 3,
    injuryProneness: ri(4, 15),
    injuryWeeks: 0,
    injuryDays: 0,
    suspendedMatches: 0,
    yellowCards: 0,
    transferListed: false,
    loanListed: false,
    scoutProgress: opts.scouted ? 100 : scoutRoll,
    avatar: generateAvatarConfig(nat, `${genName}_${id}`),
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellows: 0,
      reds: 0,
      ratingSum: 0,
      ratingCount: 0,
      shots: 0,
      shotsOnTarget: 0,
      keyPasses: 0,
      penaltiesScored: 0,
      xgSum: 0,
      tacklesWon: 0,
      minutesPlayed: 0,
      motmCount: 0
    },
    periodWeekStats: createEmptyPeriodStats(),
    periodMonthStats: createEmptyPeriodStats(),
    careerHistory,
    valueHistory,
    careerTotals: {
      appearances: careerHistory.reduce((s, c) => s + c.appearances, 0),
      goals: careerHistory.reduce((s, c) => s + c.goals, 0),
      assists: careerHistory.reduce((s, c) => s + c.assists, 0),
      cleanSheets: opts.pos === 'GK' || opts.pos === 'DEF' ? Math.round(careerHistory.length * ri(6, 13)) : 0,
      motmCount: ca >= 165 ? ri(8, 22) : ri(1, 7),
      totwCount: ca >= 165 ? ri(3, 10) : ri(0, 3),
      potmCount: ca >= 175 ? ri(1, 3) : 0,
      trophies: 0
    },
    awardsWon: [],
    personality: defaultPersonalityFromSeed(hashString(id + genName), age, ca),
    recentMatchMinutes: []
  };
  basePlayer.squadStatus = deriveSquadStatus(basePlayer);
  basePlayer.conditionArrow = anchored
    ? ([2, 3, 3, 3, 4][Math.floor(rf() * 5)] as Player['conditionArrow'])
    : rollPlayerConditionArrow(basePlayer);
  return basePlayer;
}

export function autoPickLineup(
  formation: FormationId,
  clubPlayers: Player[]
): { lineup: string[]; bench: string[]; captainId: string | null } {
  const slots = FORMATIONS[formation];
  const fitSenior = clubPlayers
    .filter(
      (p) =>
        getSquadTier(p) === 'first' &&
        !p.isYouth &&
        p.injuryDays === 0 &&
        p.injuryWeeks === 0 &&
        p.suspendedMatches === 0
    )
    .sort((a, b) => {
      const regA = a.registeredLeague !== false ? 1 : 0.65;
      const regB = b.registeredLeague !== false ? 1 : 0.65;
      return (
        b.ca * regB * (0.65 + 0.35 * (b.fitness / 100)) -
        a.ca * regA * (0.65 + 0.35 * (a.fitness / 100))
      );
    });

  // Fallback to U21 B-list prospects only if senior fit pool < 15
  const u21Backup =
    fitSenior.length < 20
      ? clubPlayers
          .filter(
            (p) =>
              getSquadTier(p) === 'u21' &&
              p.injuryDays === 0 &&
              p.injuryWeeks === 0 &&
              p.suspendedMatches === 0
          )
          .sort((a, b) => b.ca - a.ca)
      : [];
  const available = [...fitSenior, ...u21Backup];

  const used = new Set<string>();
  const lineup: string[] = new Array(11).fill('');

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    let bestPlayer: Player | null = null;
    let bestScore = -1;
    for (const p of available) {
      if (used.has(p.id)) continue;
      const fit = (getPositionFitScore(p, slot.role) + getDetailedRoleFit(p, slot.detailedRole)) * 0.5;
      const tierMult = getSquadTier(p) === 'first' ? 1 : 0.72;
      const score = p.ca * fit * tierMult * (0.75 + 0.25 * (p.fitness / 100));
      if (score > bestScore) {
        bestScore = score;
        bestPlayer = p;
      }
    }
    if (bestPlayer) {
      lineup[i] = bestPlayer.id;
      used.add(bestPlayer.id);
    }
  }

  const allFirstTeam = clubPlayers.filter((p) => getSquadTier(p) === 'first' && !p.isYouth);
  for (let i = 0; i < 11; i++) {
    if (!lineup[i]) {
      const fallback = allFirstTeam.find((p) => !used.has(p.id)) ?? clubPlayers.find((p) => !used.has(p.id));
      if (fallback) {
        lineup[i] = fallback.id;
        used.add(fallback.id);
      }
    }
  }

  // European rules: 9 matchday substitutes — exactly one backup GK (never
  // two), with DEF/MID/FWD cover before filling by quality.
  const benchPool = available.filter((p) => !used.has(p.id));
  const benchPlayers: Player[] = [];
  const backupGk = benchPool.find((p) => p.position === 'GK');
  if (backupGk) benchPlayers.push(backupGk);
  for (const pos of ['DEF', 'MID', 'FWD'] as Position[]) {
    const cover = benchPool.find(
      (p) => p.position === pos && !benchPlayers.includes(p)
    );
    if (cover) benchPlayers.push(cover);
  }
  for (const p of benchPool) {
    if (benchPlayers.length >= 9) break;
    if (p.position === 'GK' || benchPlayers.includes(p)) continue;
    benchPlayers.push(p);
  }
  const bench = benchPlayers.slice(0, 9).map((p) => p.id);

  const lineupPlayers = lineup
    .map((id) => clubPlayers.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));
  lineupPlayers.sort(
    (a, b) => b.attributes.leadership * 2 + b.age * 0.5 - (a.attributes.leadership * 2 + a.age * 0.5)
  );

  return {
    lineup,
    bench,
    captainId: lineupPlayers[0]?.id ?? null
  };
}

function createBoardObjective(reputation: number, tier: 1 | 2, leagueName: string): string {
  const enLg = displayLeague(leagueName, 'en');
  if (tier === 1) {
    // v3.0 REQ-C1: objective gradient must match club stature — a mid-table
    // club's "steady" target is the top half, not the Champions League zone.
    if (reputation >= 91) return t(`争夺${leagueName}冠军并冲击欧冠四强`, `Win ${enLg} and reach UCL Semi-Finals`);
    if (reputation >= 86) return t(`稳居${leagueName}欧冠资格区`, `Secure ${enLg} Champions League qualification`);
    if (reputation >= 80) return t(`力争${leagueName}上半区并冲击欧战资格`, `Finish top half in ${enLg} and push for Europe`);
    if (reputation >= 74) return t(`站稳${leagueName}中游并力争上半区`, `Consolidate mid-table in ${enLg} and chase the top half`);
    return t(`全力完成${leagueName}保级任务`, `Avoid relegation from ${enLg}`);
  }
  if (reputation >= 69) return t(`冲击${leagueName}前列直接升级`, `Push for direct promotion from ${enLg}`);
  return t(`站稳${leagueName}中上游，培养青训骨干`, `Consolidate mid-table in ${enLg} and develop youth`);
}

export function createNewGameWorld(
  userClubId: string,
  managerInput: string | ManagerCreationConfig,
  sandbox?: SandboxConfig,
  worldSeed?: number
): GameState {
  // REQ-A3: the whole world generation draws from one seeded stream; the
  // seed + final stream position are stored on the returned state.
  seedRng(worldSeed ?? freshWorldSeed());
  const season = 2026;
  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const usedGlobalNames = new Set<string>();
  const staff: Record<string, StaffMember> = createFreeAgentStaffPool(44, season, usedGlobalNames);
  const leagues: Record<string, League> = {};
  const standings: GameState['standings'] = {};
  const fixtures: GameState['fixtures'] = [];

  const buildDefaultClubMeta = (seed: RealClubSeed, tier: 1 | 2, _cupName: string) => {
    const trophiesList: ClubTrophyGroup[] =
      REAL_CLUB_HONOURS[seed.id] ?? seed.trophiesList ?? [];

    const expectedRank =
      tier === 1
        ? clamp(Math.round(18 - ((seed.reputation - 70) / 26) * 16), 1, 19)
        : clamp(Math.round(20 - ((seed.reputation - 57) / 18) * 18), 1, 22);
    const seasonsLabels = ['16/17', '17/18', '18/19', '19/20', '20/21', '21/22', '22/23', '23/24', '24/25', '25/26'];
    const pastRankHistory: ClubPastRankPoint[] =
      seed.pastRankHistory ??
      seasonsLabels.map((lbl, idx) => ({
        seasonLabel: lbl,
        rank: clamp(expectedRank + ((idx % 3) - 1) * (idx % 2 === 0 ? 2 : 1), 1, 20),
        tier
      }));

    const mgrPair = generateUniqueNames(usedGlobalNames);
    const anchor = CLUB_ANCHORS[seed.id];
    const anchoredPast: ClubPastManagerRecord[] | undefined = anchor?.pastManagers?.map(
      (pm) => ({
        name: pm.name,
        winRate: Number(clamp(45 + (seed.reputation - 60) * 0.7, 38, 68).toFixed(1)),
        won: Math.round(60 + (seed.reputation - 60) * 1.2),
        drawn: 30,
        lost: Math.max(15, Math.round(45 - (seed.reputation - 60) * 0.5)),
        durationLabel: pm.tenure,
        periodLabel: pm.tenure
      })
    );
    const pastManagers: ClubPastManagerRecord[] = anchoredPast ?? seed.pastManagers ?? [
      {
        name: mgrPair.name,
        winRate: Number(clamp(38 + (seed.reputation - 60) * 0.85, 32, 68).toFixed(1)),
        won: Math.round(35 + (seed.reputation - 60) * 1.4),
        drawn: 22,
        lost: Math.max(12, Math.round(42 - (seed.reputation - 60) * 0.6)),
        durationLabel: '2年6个月',
        periodLabel: '2024.01~2026.06'
      }
    ];

    const transferLog: ClubTransferRecord[] = (seed.transferLog ?? []).map((t, idx) => ({
      id: `${seed.id}_tr_${idx}`,
      season: t.windowLabel.includes('2024') ? 2024 : t.windowLabel.includes('2025') ? 2025 : season,
      ...t
    }));
    // Seed multi-year winter/summer historical records so archive queries always work
    const historicalWindows: { yr: number; label: string; kind: 'in' | 'out'; fee: number }[] = [
      { yr: 2025, label: '2026冬窗', kind: 'in', fee: Math.round((seed.balance * 0.08) / 100_000) * 100_000 },
      { yr: 2025, label: '2025夏窗', kind: 'in', fee: Math.round((seed.balance * 0.14) / 100_000) * 100_000 },
      { yr: 2025, label: '2025夏窗', kind: 'out', fee: Math.round((seed.balance * 0.1) / 100_000) * 100_000 },
      { yr: 2024, label: '2025冬窗', kind: 'out', fee: Math.round((seed.balance * 0.05) / 100_000) * 100_000 },
      { yr: 2024, label: '2024夏窗', kind: 'in', fee: Math.round((seed.balance * 0.11) / 100_000) * 100_000 }
    ];
    historicalWindows.forEach((hw, hIdx) => {
      if (!transferLog.some((x) => x.windowLabel === hw.label && x.kind === hw.kind)) {
        const pName = generateUniqueNames(usedGlobalNames, seed.country).name;
        const fAmt = Math.max(800_000, Math.min(45_000_000, hw.fee));
        transferLog.push({
          id: `${seed.id}_hist_${hIdx}`,
          season: hw.yr,
          windowLabel: hw.label,
          kind: hw.kind,
          playerName: pName,
          age: randInt(20, 27),
          posLabel: hIdx % 3 === 0 ? '中场' : hIdx % 3 === 1 ? '前锋' : '后卫',
          nationality: seed.country,
          otherClubName: hw.kind === 'in' ? '欧洲合作俱乐部' : '欧洲联赛买方',
          feeText: fAmt >= 10_000_000 ? `€${(fAmt / 10_000_000).toFixed(0)}00万` : `€${Math.round(fAmt / 10_000)}万`,
          feeAmount: fAmt
        });
      }
    });

    const coachPair = anchor?.manager
      ? { name: anchor.manager.name, englishName: anchor.manager.englishName }
      : generateUniqueNames(usedGlobalNames, seed.country);
    if (anchor?.manager) {
      usedGlobalNames.add(anchor.manager.name);
      usedGlobalNames.add(anchor.manager.englishName);
    }
    const coachName = coachPair.name;
    const clubInfluence = clamp(seed.reputation - 8 + randInt(0, 6), 30, 95);
    const starterSponsorIncome = Math.round((seed.reputation * 14_000) / 1000) * 1000;

    return {
      trophiesList,
      pastRankHistory,
      pastManagers,
      transferLog,
      clubInfluence,
      starterSponsorIncome,
      coachName,
      coachEnglishName: coachPair.englishName,
      historyAnchored: Boolean(REAL_CLUB_HONOURS[seed.id] || anchoredPast)
    };
  };

  const buildClubFromSeed = (
    seed: RealClubSeed,
    leagueId: string,
    leagueName: string,
    tier: 1 | 2,
    cupName = '国内杯赛'
  ) => {
    const isUser = seed.id === userClubId;
    const clubPlayers: Player[] = [];
    const usedNums = new Set<number>();

    // REQ-A5: curated stars + Premier League supplement, all anchored.
    const anchoredStars = anchoredStarsForClub(seed.id, seed.stars);
    for (const s of anchoredStars) {
      usedNums.add(s.num);
      usedGlobalNames.add(s.name);
      const isDomestic = s.nat === seed.country;
      const p = createPlayer({
        clubId: seed.id,
        clubName: seed.name,
        compName: leagueName,
        leagueId,
        anchored: true,
        pos: s.pos,
        primaryRole: s.primaryRole,
        targetCA: s.ca,
        targetPA: s.pa,
        age: s.age,
        name: s.name,
        englishName: s.englishName,
        nationality: s.nat,
        preferredFoot: s.foot,
        squadNumber: s.num,
        isYouth: false,
        squadTier: s.squadTier ?? 'first',
        clubTrained: s.clubTrained ?? false,
        homegrownCountry: isDomestic || Boolean(s.clubTrained),
        registeredLeague: clubPlayers.filter((x) => x.squadTier === 'first').length < 25,
        registeredEurope: clubPlayers.filter((x) => x.squadTier === 'first').length < 25,
        season,
        scouted: isUser || s.ca >= 162,
        usedNames: usedGlobalNames
      });
      if (players[p.id]) {
        // Never silently overwrite an already-seeded player at another club
        continue;
      }
      players[p.id] = p;
      clubPlayers.push(p);
    }

    const countSeniorPos = (pos: Position) =>
      clubPlayers.filter((p) => p.squadTier === 'first' && p.position === pos).length;
    const isTopFlight = tier === 1 && seed.reputation >= 74;
    const needed: { pos: Position; target: number }[] = isTopFlight
      ? [
          { pos: 'GK', target: 3 },
          { pos: 'DEF', target: 7 },
          { pos: 'MID', target: 6 },
          { pos: 'FWD', target: 5 }
        ]
      : [
          { pos: 'GK', target: 2 },
          { pos: 'DEF', target: 7 },
          { pos: 'MID', target: 6 },
          { pos: 'FWD', target: 4 }
        ];

    const minStarCA =
      anchoredStars.length > 0 ? Math.min(...anchoredStars.map((st) => st.ca)) : 145;
    const rawDepthCA = clamp(Math.round(52 + (seed.reputation - 52) * 1.85), 86, 144);
    const baseDepthCA = Math.min(rawDepthCA, Math.max(88, minStarCA - 6));
    // REQ-A5: generated players only fill youth / lower-league depth. A club
    // whose anchored real squad is complete (≥22 seniors, positional cover)
    // gets NO invented first-team players; incomplete-data clubs still fill.
    const anchoredSenior = clubPlayers.filter((x) => x.squadTier === 'first').length;
    const coverOk =
      countSeniorPos('GK') >= 2 && countSeniorPos('DEF') >= 6 &&
      countSeniorPos('MID') >= 5 && countSeniorPos('FWD') >= 4;
    const skipSeniorFiller = anchoredSenior >= 22 && coverOk;
    let nextNum = 1;
    for (const req of skipSeniorFiller ? [] : needed) {
      while (countSeniorPos(req.pos) < req.target && clubPlayers.filter((x) => x.squadTier === 'first').length < 24) {
        while (usedNums.has(nextNum)) nextNum++;
        usedNums.add(nextNum);
        const regSlot = clubPlayers.filter((x) => x.squadTier === 'first').length < 24;
        const p = createPlayer({
          clubId: seed.id,
          clubName: seed.name,
          compName: leagueName,
          leagueId,
          pos: req.pos,
          targetCA: clamp(baseDepthCA + randInt(-7, 4), 84, 144),
          nationality: seed.country,
          squadNumber: nextNum,
          isYouth: false,
          squadTier: 'first',
          clubTrained: true,
          homegrownCountry: true,
          registeredLeague: regSlot,
          registeredEurope: regSlot,
          season,
          scouted: isUser,
          usedNames: usedGlobalNames
        });
        players[p.id] = p;
        clubPlayers.push(p);
      }
    }

    // Real club U21 / U18 Academy Stars from seed
    for (const ys of seed.youthStars ?? []) {
      usedGlobalNames.add(ys.name);
      const yNum = usedNums.has(ys.num) ? 60 + clubPlayers.length : ys.num;
      usedNums.add(yNum);
      const tierChoice = ys.squadTier ?? (ys.age >= 19 ? 'u21' : 'u18');
      const yp = createPlayer({
        clubId: seed.id,
        clubName: seed.name,
        compName: `${seed.country}青训联赛`,
        leagueId,
        anchored: true,
        pos: ys.pos,
        primaryRole: ys.primaryRole,
        targetCA: ys.ca,
        targetPA: ys.pa,
        age: ys.age,
        name: ys.name,
        englishName: ys.englishName,
        nationality: ys.nat,
        preferredFoot: ys.foot,
        squadNumber: yNum,
        isYouth: true,
        squadTier: tierChoice,
        clubTrained: ys.clubTrained ?? true,
        homegrownCountry: ys.nat === seed.country || Boolean(ys.clubTrained),
        season,
        scouted: isUser,
        usedNames: usedGlobalNames
      });
      players[yp.id] = yp;
      clubPlayers.push(yp);
    }

    // Structured U21 + U18 Academy Depth (scaled realistically by club reputation — no universal wonderkids!)
    const u21Count = clubPlayers.filter((p) => p.squadTier === 'u21').length;
    const u18Count = clubPlayers.filter((p) => p.squadTier === 'u18').length;
    const targetU21 = Math.min(20, isUser ? 8 : 3);
    const targetU18 = Math.min(20, isUser ? 10 : 4);
    const posRotation: { pos: Position; role: DetailedRole; foot?: 'L' | 'R' }[] = [
      { pos: 'GK', role: 'GK' },
      { pos: 'DEF', role: 'CB' },
      { pos: 'DEF', role: 'LB', foot: 'L' },
      { pos: 'DEF', role: 'RB' },
      { pos: 'MID', role: 'DM' },
      { pos: 'MID', role: 'CM' },
      { pos: 'MID', role: 'CAM' },
      { pos: 'FWD', role: 'LW', foot: 'L' },
      { pos: 'FWD', role: 'RW' },
      { pos: 'FWD', role: 'ST' }
    ];
    const academyRepCap = clamp(102 + Math.round((seed.reputation - 55) * 1.15), 112, 152);
    for (let idx = u21Count; idx < targetU21; idx++) {
      const yt = posRotation[idx % posRotation.length];
      const maxPA = idx === u21Count && seed.reputation >= 84 ? academyRepCap + 14 : academyRepCap;
      const yp = createPlayer({
        clubId: seed.id,
        clubName: seed.name,
        compName: `${seed.country} U21 预备队联赛`,
        pos: yt.pos,
        primaryRole: yt.role,
        preferredFoot: yt.foot,
        age: randInt(19, 21),
        targetCA: clamp(Math.round(baseDepthCA * 0.72) + randInt(-6, 10), 74, 122),
        targetPA: clamp(maxPA + randInt(-16, 4), 104, maxPA),
        nationality: seed.country,
        squadNumber: 40 + idx,
        isYouth: true,
        squadTier: 'u21',
        clubTrained: true,
        homegrownCountry: true,
        season,
        scouted: isUser,
        usedNames: usedGlobalNames
      });
      players[yp.id] = yp;
      clubPlayers.push(yp);
    }
    for (let idx = u18Count; idx < targetU18; idx++) {
      const yt = posRotation[idx % posRotation.length];
      const maxPA = idx === u18Count && seed.reputation >= 82 ? academyRepCap + 16 : academyRepCap - 2;
      const yp = createPlayer({
        clubId: seed.id,
        clubName: seed.name,
        compName: `${seed.country} U18 青年联赛`,
        pos: yt.pos,
        primaryRole: yt.role,
        preferredFoot: yt.foot,
        age: randInt(15, 18),
        targetCA: clamp(Math.round(baseDepthCA * 0.56) + randInt(-6, 8), 54, 98),
        targetPA: clamp(maxPA + randInt(-18, 4), 100, maxPA),
        nationality: seed.country,
        squadNumber: 65 + idx,
        isYouth: true,
        squadTier: 'u18',
        clubTrained: true,
        homegrownCountry: true,
        season,
        scouted: isUser,
        usedNames: usedGlobalNames
      });
      players[yp.id] = yp;
      clubPlayers.push(yp);
    }

    if (isUser || seed.reputation >= 80) {
      const roles: StaffRole[] = isUser
        ? [
            'director_of_football',
            'assistant',
            'coach',
            'coach',
            'chief_scout',
            'scout',
            'scout',
            'fitness_coach',
            'gk_coach',
            'youth_head',
            'youth_coach',
            'head_physio',
            'physio',
            'analyst'
          ]
        : [
            'director_of_football',
            'assistant',
            'coach',
            'chief_scout',
            'scout',
            'fitness_coach',
            'gk_coach',
            'youth_head',
            'head_physio',
            'physio',
            'analyst'
          ];
      const anchor = CLUB_ANCHORS[seed.id];
      for (const role of roles) {
        const stf = createStaffMember(role, seed.id, seed.reputation - 5, season, usedGlobalNames, {
          nationality: engineRng() < 0.55 ? seed.country : undefined,
          nameOverride:
            role === 'director_of_football' && anchor?.director
              ? {
                  name: anchor.director.name,
                  englishName: anchor.director.englishName,
                  nationality: anchor.director.nationality
                }
              : undefined
        });
        staff[stf.id] = stf;
      }
    }

    // Squad status from CA relative to this squad + age/PA (FM agreed playing time)
    assignDerivedSquadStatuses(clubPlayers);
    const picked = autoPickLineup(seed.formation, clubPlayers);
    const slotDuties: RoleDuty[] = FORMATIONS[seed.formation].map((slot) => {
      if (slot.role === 'GK' || slot.role === 'DEF') {
        return seed.mentality === 'gegenpress' || seed.mentality === 'attacking'
          ? slot.x < 30 || slot.x > 70
            ? 'support'
            : 'defense'
          : 'defense';
      }
      if (slot.role === 'FWD') return 'attack';
      return slot.y <= 35 ? 'attack' : slot.y >= 62 ? 'defense' : 'support';
    });
    const tactics: Tactics = {
      formation: seed.formation,
      mentality: seed.mentality,
      passing: seed.mentality === 'attacking' ? 'short' : 'mixed',
      tempo: seed.mentality === 'gegenpress' ? 'fast' : 'normal',
      pressing: seed.mentality === 'gegenpress' ? 'high' : seed.mentality === 'defensive' ? 'low' : 'medium',
      defensiveLine: seed.mentality === 'defensive' ? 'deep' : seed.mentality === 'gegenpress' ? 'high' : 'standard',
      width: 'balanced',
      captainId: picked.captainId,
      lineup: picked.lineup,
      bench: picked.bench,
      slotDuties,
      oppositionMarks: []
    };

    const meta = buildDefaultClubMeta(seed, tier, cupName);
    const clubWageBill =
      clubPlayers.reduce((sum, pl) => sum + pl.wage, 0) +
      Object.values(staff)
        .filter((st) => st.clubId === seed.id)
        .reduce((sum, st) => sum + st.wage, 0);
    const effectiveWageBudget =
      Math.round(clubWageBill * 1.28 / 10_000) * 10_000;

    clubs[seed.id] = {
      id: seed.id,
      name: seed.name,
      shortName: seed.shortName,
      nickname: seed.nickname,
      country: seed.country,
      city: seed.city,
      stadiumName: seed.stadiumName,
      stadiumCapacity: seed.stadiumCapacity,
      foundedYear: seed.foundedYear,
      historySummary: seed.historySummary,
      trophiesList: meta.trophiesList,
      pastRankHistory: meta.pastRankHistory,
      pastManagers: meta.pastManagers,
      chairman: CLUB_ANCHORS[seed.id]?.chairman
        ? {
            name: CLUB_ANCHORS[seed.id]!.chairman!.name,
            englishName: CLUB_ANCHORS[seed.id]!.chairman!.englishName,
            nationality: CLUB_ANCHORS[seed.id]!.chairman!.nationality
          }
        : undefined,
      historyAnchored: meta.historyAnchored,
      transferLog: meta.transferLog,
      primaryColor: seed.primaryColor,
      secondaryColor: seed.secondaryColor,
      crestStyle: seed.crestStyle,
      crestPattern: seed.crestPattern,
      leagueId,
      reputation: seed.reputation,
      influence: meta.clubInfluence,
      balance: seed.balance,
      transferBudget: seed.transferBudget,
      wageBudget: effectiveWageBudget,
      sponsorships: [
        {
          id: `${seed.id}_sp_shirt`,
          slot: 'shirt',
          sponsorName: `${seed.shortName} 战略胸前赞助商`,
          weeklyIncome: meta.starterSponsorIncome,
          winBonus: Math.round((seed.reputation * 1_800) / 1000) * 1000,
          minInfluence: 20,
          endSeason: season + 2
        }
      ],
      budgetPools: {
        transferSharePct: 75,
        wagePool: effectiveWageBudget,
        youthFund: Math.round((seed.transferBudget * 0.08 + 1_200_000) / 50_000) * 50_000,
        medicalFund: Math.round((seed.transferBudget * 0.06 + 900_000) / 50_000) * 50_000,
        scoutingFund: Math.round((seed.transferBudget * 0.07 + 1_000_000) / 50_000) * 50_000
      },
      aiManager: isUser
        ? undefined
        : {
            name: meta.coachName,
            englishName: meta.coachEnglishName,
            age: CLUB_ANCHORS[seed.id]?.manager?.age ?? randInt(39, 61),
            nationality: CLUB_ANCHORS[seed.id]?.manager?.nationality ?? seed.country,
            reputation: clamp(seed.reputation - randInt(2, 10), 48, 94),
            tacticsStyle: seed.mentality,
            hiredDate: `${season - randInt(0, 2)}-07-01`,
            matches: 0,
            wins: 0,
            jobSecurity: randInt(68, 86),
            isVacant: false
          },
      tactics,
      tacticalFamiliarity: isUser ? 46 : 68,
      teamCohesion: isUser ? 56 : 74,
      facilities: {
        stadiumLevel: seed.facilities.stadium,
        trainingLevel: seed.facilities.training,
        youthLevel: seed.facilities.youth,
        scoutingLevel: seed.facilities.scouting
      },
      trainingFocus: 'balanced',
      trainingIntensity: 'normal',
      boardConfidence: 75,
      boardObjective: createBoardObjective(seed.reputation, tier, leagueName),
      boardWarningLevel: 0,
      financeHistory: []
    };
  };

  // Build all 14 Domestic Leagues
  const cupPools: Record<string, { name: string; clubIds: string[] }> = {};
  const allSeedsForEuro: RealClubSeed[] = [...OTHER_EURO_CLUBS];

  for (const cfg of LEAGUE_CONFIGS) {
    const league: League = {
      id: cfg.id,
      name: cfg.name,
      country: cfg.country,
      tier: cfg.tier,
      clubIds: cfg.seeds.map((s) => s.id),
      promotionSpots: cfg.promo,
      relegationSpots: cfg.releg,
      championPrize: cfg.prize,
      uclSpots: cfg.uclSpots,
      uelSpots: cfg.uelSpots,
      ueclSpots: cfg.ueclSpots
    };
    leagues[cfg.id] = league;
    standings[cfg.id] = createInitialStandings(league.clubIds);

    for (const s of cfg.seeds) {
      buildClubFromSeed(s, cfg.id, cfg.name, cfg.tier, cfg.cupName);
      if (s.europeanComp) allSeedsForEuro.push(s);
    }

    fixtures.push(...generateLeagueSchedule(league, league.clubIds, season));

    if (!cupPools[cfg.cupId]) {
      cupPools[cfg.cupId] = { name: cfg.cupName, clubIds: [] };
    }
    cupPools[cfg.cupId].clubIds.push(...league.clubIds);
  }

  // Build non-Top-7 European clubs
  for (const s of OTHER_EURO_CLUBS) {
    buildClubFromSeed(s, `euro_${s.country}`, `${s.country}联赛`, 1);
  }

  // Build 7 National Domestic Cups (other nations start scheduled or pending draw; user cup opens interactive Round 1 draw)
  const resolvedUserLeagueId = (clubs[userClubId] ?? clubs['arsenal'])?.leagueId;
  const userCupIdInit = LEAGUE_CONFIGS.find((l) => l.id === resolvedUserLeagueId)?.cupId;
  const seedPool = (ids: string[]) =>
    seedCupPool({ clubs, leagues } as never, ids);
  for (const [cupId, cupInfo] of Object.entries(cupPools)) {
    if (cupId === userCupIdInit) continue;
    const { participants } = cupEntryBracket(seedPool(cupInfo.clubIds));
    fixtures.push(...generateDomesticCupRound1Fixtures(cupId, cupInfo.name, participants, season));
  }

  // Secondary cups. The EFL Cup follows its real calendar (Championship
  // enters R1 in August, Premier League clubs bye into R2/R3) through the
  // same draw/progression machinery as the main cups. The Taça da Liga
  // opening round is fixture-only for now (see cup calendar audit).
  const euroClubSet = new Set(allSeedsForEuro.filter((s) => Boolean(s.europeanComp)).map((s) => s.id));
  const englandPool = Object.values(clubs)
    .filter((c) => ['premier_league', 'championship'].includes(c.leagueId))
    .map((c) => c.id);
  const userInEngland = englandPool.includes(userClubId);
  if (!userInEngland) {
    const { participants } = cupEntryBracket(seedPool(englandPool));
    fixtures.push(
      ...generateDomesticCupRound1Fixtures('cup_eng_lg', '英格兰联赛杯', participants, season)
    );
  }
  {
    const pool = Object.values(clubs)
      .filter((c) => ['primeira_liga', 'liga_portugal_2'].includes(c.leagueId))
      .map((c) => c.id);
    const r1Entrants = pool.filter((id) => !euroClubSet.has(id)).sort(() => engineRng() - 0.5).slice(0, 16);
    if (pool.includes(userClubId) && !r1Entrants.includes(userClubId)) {
      r1Entrants[r1Entrants.length - 1] = userClubId;
    }
    for (let i = 0; i + 1 < r1Entrants.length; i += 2) {
      fixtures.push({
        id: uid('lgc'),
        competitionType: 'cup',
        competitionId: 'cup_por_lg',
        competitionName: '葡萄牙联赛杯 (Taça da Liga) 第1轮（欧战球队轮空）',
        round: 1,
        date: `${season}-09-23`,
        homeClubId: r1Entrants[i],
        awayClubId: r1Entrants[i + 1],
        played: false
      });
    }
  }

  // Build UEFA Competitions (strictly 36 distinct clubs each!)
  const usedEuroSet = new Set<string>();
  const takeUniqueEuro = (preferredComp: 'ucl' | 'uel' | 'uecl') => {
    const picked: string[] = [];
    for (const s of allSeedsForEuro
      .filter((x) => x.europeanComp === preferredComp)
      .sort((a, b) => b.reputation - a.reputation)) {
      if (!usedEuroSet.has(s.id) && picked.length < 36) {
        usedEuroSet.add(s.id);
        picked.push(s.id);
      }
    }
    if (picked.length < 36) {
      for (const c of Object.values(clubs)
        .filter((x) => x.country !== '沙特阿拉伯' && x.leagueId !== 'saudi_pro_league')
        .sort((a, b) => b.reputation - a.reputation)) {
        if (!usedEuroSet.has(c.id) && picked.length < 36) {
          usedEuroSet.add(c.id);
          picked.push(c.id);
        }
      }
    }
    return picked;
  };
  const uclClubIds = takeUniqueEuro('ucl');
  const uelClubIds = takeUniqueEuro('uel');
  const ueclClubIds = takeUniqueEuro('uecl');

  const { european, fixtures: uefaFixtures } = createInitialEuropeanCompetitions(
    uclClubIds,
    uelClubIds,
    ueclClubIds,
    season
  );
  fixtures.push(...uefaFixtures);

  // Free Agents
  const freeSeeds: RealPlayerSeed[] = [
    { name: '塞尔吉奥·拉莫斯', englishName: 'Sergio Ramos', pos: 'DEF', age: 40, nat: '西班牙', ca: 138, num: 4 },
    { name: '拉斐尔·瓦拉内', englishName: 'Raphaël Varane', pos: 'DEF', age: 33, nat: '法国', ca: 142, num: 19 },
    { name: '德勒·阿里', englishName: 'Dele Alli', pos: 'MID', age: 30, nat: '英格兰', ca: 126, num: 20 },
    { name: '马里奥·巴洛特利', englishName: 'Mario Balotelli', pos: 'FWD', age: 36, nat: '意大利', ca: 122, num: 45 }
  ];
  for (const fs of freeSeeds) {
    const p = createPlayer({
      clubId: null,
      pos: fs.pos,
      targetCA: fs.ca,
      age: fs.age,
      name: fs.name,
      englishName: fs.englishName,
      nationality: fs.nat,
      season,
      scouted: true
    });
    players[p.id] = p;
  }
  const freePositions: Position[] = ['GK', 'DEF', 'MID', 'FWD'];
  for (let i = 0; i < 32; i++) {
    const p = createPlayer({
      clubId: null,
      pos: freePositions[i % freePositions.length],
      targetCA: randInt(100, 142),
      age: randInt(20, 33),
      season,
      scouted: false
    });
    players[p.id] = p;
  }

  const userClub = clubs[userClubId] ?? clubs['arsenal'];
  const userLeague = leagues[userClub.leagueId];
  const isTopTier = userLeague?.tier === 1;

  if (sandbox?.budgetMultiplier && sandbox.budgetMultiplier !== 1) {
    const mult = sandbox.budgetMultiplier;
    userClub.balance = Math.round(userClub.balance * mult);
    userClub.transferBudget = Math.round(userClub.transferBudget * mult);
    userClub.wageBudget = Math.round(userClub.wageBudget * Math.max(0.75, Math.min(1.8, mult)));
    if (userClub.budgetPools) {
      userClub.budgetPools.wagePool = userClub.wageBudget;
    }
  }
  // Apply authentic FM PC Fog-of-War on external players unless Sandbox disables it
  if (sandbox?.disablePAFog) {
    for (const p of Object.values(players)) {
      p.scoutProgress = 100;
    }
  } else {
    for (const p of Object.values(players)) {
      if (p.clubId === userClub.id) {
        p.scoutProgress = 100;
        continue;
      }
      // Only global Ballon d'Or-tier household superstars are widely known right on Day 1
      if (p.ca >= 178 && !p.isYouth) {
        p.scoutProgress = 100;
        continue;
      }
      // Same domestic league non-youth regulars have preliminary awareness (rough ranges only)
      const pClub = p.clubId ? clubs[p.clubId] : null;
      if (pClub && pClub.leagueId === userClub.leagueId && !p.isYouth && p.ca >= 135) {
        p.scoutProgress = randInt(22, 42);
      } else if (p.clubId === null && p.ca >= 125) {
        // Famous free agents kept partially scouted or full if seeded true
        p.scoutProgress = p.scoutProgress >= 100 ? 100 : 0;
      } else {
        p.scoutProgress = 0;
      }
    }
  }

  // Build country-matched Youth Elite Leagues for ALL 7 supported nations (Tier 1 & Tier 2)!
  const youthLeagues: Record<string, YouthLeagueState> = {};
  const youthLeaguesTier2: Record<string, YouthLeagueState> = {};
  for (const cfg of LEAGUE_CONFIGS) {
    const lgClubs = leagues[cfg.id]?.clubIds ?? [];
    if (lgClubs.length === 0) continue;
    if (cfg.tier === 1) {
      youthLeagues[cfg.country] = {
        name: `${cfg.country} U18/U21 青年精英联赛`,
        country: cfg.country,
        leagueId: cfg.id,
        standings: createInitialStandings(lgClubs),
        nextRound: 1,
        recentReports: []
      };
    } else if (cfg.tier === 2) {
      youthLeaguesTier2[cfg.country] = {
        name: `${cfg.country} 乙级梯队发展联赛`,
        country: cfg.country,
        leagueId: cfg.id,
        standings: createInitialStandings(lgClubs),
        nextRound: 1,
        recentReports: []
      };
    }
  }
  const youthLeague: YouthLeagueState =
    (isTopTier ? youthLeagues[userClub.country] : youthLeaguesTier2[userClub.country]) ??
    youthLeagues[userClub.country] ??
    Object.values(youthLeagues)[0] ?? {
      name: `${userLeague.country} U18/U21 青年精英联赛`,
      country: userClub.country,
      leagueId: userLeague.id,
      standings: createInitialStandings(leagues[userLeague.id].clubIds),
      nextRound: 1,
      recentReports: []
    };

  // Initial Monthly Fixed Youth Recruitment Scouted Candidates (PA scaled realistically)
  const initialRecruitRoles: { pos: Position; role: DetailedRole }[] = [
    { pos: 'DEF', role: 'CB' },
    { pos: 'MID', role: 'CM' },
    { pos: 'FWD', role: 'ST' }
  ];
  const recruitCeil = clamp(122 + userClub.facilities.youthLevel * 7 + Math.round((userClub.reputation - 65) * 0.55), 124, 166);
  const initialRecruitPool: Player[] = initialRecruitRoles.map((r, i) =>
    createPlayer({
      clubId: null,
      clubName: `${userClub.country}校园足协`,
      compName: `${userClub.country}U17选拔赛`,
      pos: r.pos,
      primaryRole: r.role,
      age: randInt(15, 17),
      targetCA: clamp(64 + userClub.facilities.youthLevel * 4 + randInt(0, 8), 58, 96),
      targetPA: clamp(recruitCeil - randInt(0, 18), 112, recruitCeil),
      nationality: userClub.country,
      squadNumber: 80 + i,
      isYouth: true,
      squadTier: 'u18',
      clubTrained: true,
      homegrownCountry: true,
      season,
      scouted: true,
      usedNames: usedGlobalNames
    })
  );

  // Pre-season friendlies for user club
  fixtures.push(
    ...generatePreseasonFriendlies(userClub.id, Object.keys(clubs).slice(0, 40), season)
  );

  const managerConfig: ManagerCreationConfig =
    typeof managerInput === 'string'
      ? {
          name: managerInput.trim() || '林教练',
          age: 34,
          nationality: '中国',
          licenseLevel: isTopTier ? '国家B级' : '国家C级',
          playingExperience: 'pro_domestic',
          coachingStyle: 'tactician'
        }
      : {
          ...managerInput,
          name: managerInput.name.trim() || '林教练'
        };

  const initialManagerStats =
    typeof managerInput === 'string'
      ? {
          reputation: clamp(userClub.reputation - 14, 52, 86),
          level: 1,
          attributes: {
            tactical: isTopTier ? 12 : 10,
            manManagement: isTopTier ? 12 : 10,
            negotiation: 10,
            youthAssessment: 10,
            fitnessCoaching: 10,
            mediaHandling: 10,
            financialAcumen: 10
          }
        }
      : computeInitialManagerProfileStats(managerConfig, userClub.reputation);

  const startSalary = Math.round((userClub.reputation * 850) / 500) * 500;

  const manager: ManagerProfile = {
    name: managerConfig.name,
    age: clamp(managerConfig.age || 34, 24, 68),
    nationality: managerConfig.nationality || '中国',
    level: initialManagerStats.level,
    xp: 0,
    xpToNext: 550,
    reputation: initialManagerStats.reputation,
    licenseLevel: managerConfig.licenseLevel,
    playingExperience: managerConfig.playingExperience,
    coachingStyle: managerConfig.coachingStyle,
    weeklySalary: startSalary,
    personalWealth: 350_000,
    totalCareerEarnings: 350_000,
    contractEndSeason: season + 3,
    attributes: initialManagerStats.attributes,
    skillPoints: 1,
    weeklyExpenses: 4_500,
    passiveIncome: 0,
    ownedPerks: [],
    milestonesUnlocked: [],
    matchesManaged: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    trophies: 0,
    awardsWon: [],
    sacked: false,
    clubHistory: [
      {
        clubId: userClub.id,
        clubName: userClub.name,
        fromSeason: season,
        matches: 0,
        wins: 0,
        trophies: 0
      }
    ]
  };

  const initialState: GameState = {
    version: 8,
    manager,
    userClubId: userClub.id,
    season,
    currentDate: SEASON_START_DATE,
    seasonStartDate: SEASON_START_DATE,
    seasonEndDate: SEASON_END_DATE,
    clubs,
    players,
    staff,
    leagues,
    standings,
    european,
    fixtures,
    scoutAssignments: [],
    scoutReports: [],
    scoutDiscoveryTasks: [],
    transferOffers: [],
    pendingTransfers: [],
    transferObligations: [],
    globalTransfers: [],
    deadlineDay: null,
    jobOffers: [],
    lastFailedTransferDates: {},
    lastFailedJobDates: {},
    followedClubIds: [],
    followedPlayerIds: [],
    shortlistedPlayerIds: [],
    agentPitches: [],
    awardsHistory: [],
    pendingCeremonies: [],
    pendingPressConferences: [],
    youthTrial: {
      season,
      previewPublished: false,
      intakeReady: false,
      signedIds: [],
      candidates: []
    },
    youthLeague,
    youthLeagues,
    youthLeaguesTier2,
    loggedMilestones: [],
    pendingLoanDecisions: [],
    sandbox: sandbox ?? {},
    youthRecruitment: {
      lastRegion: userClub.country,
      candidates: initialRecruitPool,
      recruitedIds: []
    },
    dailyTraining: {
      focus: 'tactical',
      intensity: 'normal',
      autoTraining: true,
      todayCompleted: false,
      lastSessionNote: t('季前集结日：体能测试与战术板讲解已安排。', 'Pre-season arrival day: fitness tests and tactical briefing scheduled.')
    },
    news: [
      {
        id: uid('news'),
        date: SEASON_START_DATE,
        season,
        title: t(
          `官宣上任：${manager.name} 正式执掌 ${userClub.name} 教鞭`,
          `Official: ${manager.name} Appointed ${displayClubName(userClub, false)} Manager`
        ),
        subtitle: t(
          `${userClub.city} · ${userClub.stadiumName}（建于${userClub.foundedYear}年）`,
          `${displayCity(userClub.city, 'en')} · ${displayStadium(userClub.stadiumName, 'en')} (Est. ${userClub.foundedYear})`
        ),
        senderName: t(`${userClub.shortName} 俱乐部董事会`, `${displayClubName(userClub, true)} Board`),
        senderRole: t('俱乐部主席', 'Club Chairman'),
        body: t(
          `欢迎来到${userClub.stadiumName}！董事会正式任命 ${manager.name} 为一线队主教练。`,
          `Welcome to ${displayStadium(userClub.stadiumName, 'en')}! The board has officially appointed ${manager.name} as First-Team Manager.`
        ),
        paragraphs: [
          t(`俱乐部历史底蕴：${userClub.historySummary}`, `Home ground: ${displayStadium(userClub.stadiumName, 'en')} (${userClub.stadiumCapacity.toLocaleString('en-US')} capacity) · Club reputation ${userClub.reputation}.`),
          t(
            `本赛季您的核心目标为「${userClub.boardObjective}」，俱乐部为您准备了 ${Math.round(
              userClub.transferBudget / 10_000
            )}万欧元转会预算与 ${Math.round(userClub.wageBudget / 10_000)}万欧元周薪额度。`,
            `Your core objective this season is "${userClub.boardObjective}", backed by a €${(userClub.transferBudget / 1_000_000).toFixed(1)}M transfer budget and €${Math.round(userClub.wageBudget / 1_000)}k/wk wage budget.`
          ),
          t(
            `目前正值7月季前备战期，接下来的非比赛日您可以安排每日训练提升「战术熟练度」与「球队凝聚力」，并通过球探与转会谈判打造心仪阵容！`,
            `Pre-season is underway. Use non-matchdays for daily training to build Tactical Familiarity and Team Cohesion while shaping your squad via scouting and transfers.`
          )
        ],
        quote: t(
          `“我们相信 ${manager.name} 的现代战术理念将带领球队书写新篇章。”`,
          `"We believe ${manager.name}'s modern tactical vision will write a thrilling new chapter for the club."`
        ),
        relatedClubIds: [userClub.id],
        category: 'board',
        importance: 'breaking',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'board',
        actionLabel: t('前往布置季前战术', 'Set Pre-Season Tactics')
      },
      {
        id: uid('news'),
        date: SEASON_START_DATE,
        season,
        title: t('季前新闻发布会：媒体聚焦新帅建队思路', 'Pre-Season Press Conference: Media Focus on Manager Vision'),
        subtitle: t('现场直播 · 新闻发布厅', 'Live · Press Conference Room'),
        senderName: t('欧洲体育新闻社', 'EuroSport Press Wire'),
        senderRole: t('跟队首席记者', 'Chief Beat Reporter'),
        body: t(
          '来自《BBC Sport》、《天空体育》与当地媒体的记者齐聚一堂，围绕新赛季的战术风格与夏窗引援计划向您提问：',
          'Reporters from BBC Sport, Sky Sports, and local press gathered to ask about your tactical philosophy and summer transfer plans:'
        ),
        paragraphs: [
          t(
            '记者提问：“主教练先生，距离联赛揭幕还有一个月，您在季前备战中最看重战术磨合还是转会窗的重磅引援？”',
            'Reporter: "Manager, with a month until kickoff, what matters more in pre-season — tactical cohesion or marquee signings?"'
          )
        ],
        relatedClubIds: [userClub.id],
        category: 'press',
        read: false,
        pressChoices: [
          {
            label: t('“我们将打造高位压迫、快速传控的攻势足球，让球迷热血沸腾！”', '"We will play high-pressing, fast-passing attacking football that excites the fans!"'),
            effectText: t('更衣室士气大振 · 声望有所提升', 'Dressing room buzzing · Reputation grows'),
            moraleDelta: 4,
            confidenceDelta: 1,
            reputationDelta: 1
          },
          {
            label: t('“全队会脚踏实地，利用好每一天训练课与热身赛，不辜负董事会信任。”', '"We stay grounded, maximize every training session and friendly, and repay the board\'s trust."'),
            effectText: t('董事会颇为满意 · 全队士气回暖', 'Board well pleased · Squad morale lifts'),
            moraleDelta: 2,
            confidenceDelta: 4,
            reputationDelta: 0
          },
          {
            label: t('“我们已在转会市场锁定关键目标，期待俱乐部全力配合谈判。”', '"We have key targets in the market and expect full club backing in negotiations."'),
            effectText: t('声望明显提升 · 董事会明显保留', 'Reputation rises notably · Board clearly reserved'),
            moraleDelta: 1,
            confidenceDelta: -2,
            reputationDelta: 2
          }
        ]
      }
    ],
    history: [],
    worldEvents: [],
    takeoverEvents: [],
    domesticCupDraws: {},
    pendingBoardMeeting: null,
    completedBoardMeetings: [],
    notifiedExpiringContractKeys: {},
    attrsCalibratedV21: true,
    transferWindowOpen: true,
    seasonEnded: false
  };
  const userCupPool = userCupIdInit ? cupPools[userCupIdInit] : undefined;
  if (userCupPool && userCupIdInit) {
    // Full pool; draw/match dates come from the cup's real calendar, so
    // e.g. the FA Cup draw opens in December, not at season start.
    createDomesticCupDraw(initialState, {
      cupId: userCupIdInit,
      cupName: userCupPool.name,
      country: userClub.country,
      round: 1,
      teams: userCupPool.clubIds
    });
  }
  if (userInEngland) {
    createDomesticCupDraw(initialState, {
      cupId: 'cup_eng_lg',
      cupName: '英格兰联赛杯',
      country: '英格兰',
      round: 1,
      teams: englandPool
    });
  }
  // v3.0 REQ-C1: opening balance enters the ledger so every later movement
  // in club funds can be traced in the finance history.
  userClub.financeHistory.unshift({
    id: uid('fin'),
    date: SEASON_START_DATE,
    season,
    category: 'sponsor',
    description: t('季前账面期初余额', 'Opening balance at season start'),
    amount: userClub.balance
  });
  triggerBoardMeeting(initialState, 'season_start');
  refreshAgentPitches(initialState);
  seedInitialScoutBriefings(initialState);
  seedInitialStaffBriefings(initialState);
  commitRngToState(initialState);
  return initialState;
}
