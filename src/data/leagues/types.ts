import type {
  Club,
  ClubPastManagerRecord,
  ClubPastRankPoint,
  ClubTransferRecord,
  ClubTrophyGroup,
  DetailedRole,
  FormationId,
  Mentality,
  Position
} from '../../types/game';

export interface RealPlayerSeed {
  name: string;
  englishName?: string;
  pos: Position;
  primaryRole?: DetailedRole;
  age: number;
  nat: string;
  ca: number; // 1..200
  pa?: number; // 1..200
  num: number;
  foot?: 'L' | 'R' | 'Both';
  squadTier?: 'first' | 'u21' | 'u18';
  clubTrained?: boolean;
}

export interface RealClubSeed {
  id: string;
  name: string;
  shortName: string;
  nickname?: string;
  country: string;
  city: string;
  stadiumName: string;
  stadiumCapacity: number;
  foundedYear: number;
  historySummary: string;
  trophiesList?: ClubTrophyGroup[];
  pastRankHistory?: ClubPastRankPoint[];
  pastManagers?: ClubPastManagerRecord[];
  transferLog?: Omit<ClubTransferRecord, 'id' | 'season'>[];
  primaryColor: string;
  secondaryColor: string;
  crestStyle: Club['crestStyle'];
  crestPattern: Club['crestPattern'];
  reputation: number; // 1..100
  balance: number;
  transferBudget: number;
  wageBudget: number;
  formation: FormationId;
  mentality: Mentality;
  facilities: { stadium: number; training: number; youth: number; scouting: number };
  europeanComp?: 'ucl' | 'uel' | 'uecl';
  stars: RealPlayerSeed[];
  youthStars?: RealPlayerSeed[];
}

export function makeClubSeed(
  partial: Partial<RealClubSeed> & {
    id: string;
    name: string;
    shortName: string;
    country: string;
    city: string;
    stadiumName: string;
    stadiumCapacity: number;
    foundedYear: number;
    primaryColor: string;
    secondaryColor: string;
    reputation: number;
  }
): RealClubSeed {
  const rep = partial.reputation;
  return {
    historySummary:
      partial.historySummary ??
      `成立于 ${partial.foundedYear} 年的${partial.country}职业俱乐部，主场坐落于${partial.city}的${partial.stadiumName}（容量 ${partial.stadiumCapacity.toLocaleString('zh-CN')} 人）。`,
    crestStyle: partial.crestStyle ?? (rep >= 80 ? 'shield' : 'circle'),
    crestPattern: partial.crestPattern ?? 'stripes',
    balance: partial.balance ?? Math.round(rep * rep * (rep < 72 ? 4_200 : 13_000)),
    transferBudget: partial.transferBudget ?? Math.round(rep * rep * (rep < 72 ? 2_100 : 6_200)),
    wageBudget: partial.wageBudget ?? Math.round(rep * rep * (rep < 72 ? 150 : 220)),
    formation: partial.formation ?? (rep >= 78 ? '4-2-3-1' : '4-3-3'),
    mentality: partial.mentality ?? (rep >= 82 ? 'attacking' : 'balanced'),
    facilities: partial.facilities ?? {
      stadium: partial.stadiumCapacity >= 45_000 ? 5 : partial.stadiumCapacity >= 25_000 ? 4 : partial.stadiumCapacity >= 14_000 ? 3 : 2,
      training: rep >= 85 ? 5 : rep >= 76 ? 4 : rep >= 66 ? 3 : 2,
      youth: rep >= 84 ? 5 : rep >= 74 ? 4 : 3,
      scouting: rep >= 85 ? 5 : rep >= 75 ? 4 : 3
    },
    stars: partial.stars ?? [],
    ...partial
  };
}
