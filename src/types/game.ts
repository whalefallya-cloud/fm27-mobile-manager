export type Position = 'GK' | 'DEF' | 'MID' | 'FWD';
export type DetailedRole =
  | 'GK'
  | 'LB'
  | 'CB'
  | 'RB'
  | 'LWB'
  | 'RWB'
  | 'DM'
  | 'CM'
  | 'LM'
  | 'RM'
  | 'CAM'
  | 'LW'
  | 'RW'
  | 'ST'
  | 'CF';

/** PES 2021 style 5-tier condition arrow: 5=绝佳(↑) 4=良好(↗) 3=普通(→) 2=低迷(↘) 1=极差(↓) */
export type ConditionArrow = 1 | 2 | 3 | 4 | 5;

export type FormationId = '4-3-3' | '4-2-3-1' | '4-4-2' | '3-5-2' | '5-3-2' | '4-1-4-1';

export type Mentality = 'defensive' | 'balanced' | 'attacking' | 'gegenpress';
export type PassingStyle = 'short' | 'mixed' | 'direct';
export type Tempo = 'slow' | 'normal' | 'fast';
export type IntensityLevel = 'low' | 'medium' | 'high';
export type DefensiveLine = 'deep' | 'standard' | 'high';

export type TrainingFocus =
  | 'balanced'
  | 'attacking'
  | 'defending'
  | 'physical'
  | 'tactical'
  | 'cohesion'
  | 'recovery';

export type TrainingIntensity = 'light' | 'normal' | 'intense';

export type SquadStatus = '核心主力' | '重要轮换' | '替补球员' | '未来新星';

export interface PlayerAttributes {
  finishing: number;
  longShots: number;
  passing: number;
  crossing: number;
  dribbling: number;
  firstTouch: number;
  tackling: number;
  marking: number;
  heading: number;
  vision: number;
  decisions: number;
  composure: number;
  offTheBall: number;
  positioning: number;
  workRate: number;
  leadership: number;
  determination: number;
  pace: number;
  acceleration: number;
  stamina: number;
  strength: number;
  agility: number;
  jumping: number;
  reflexes: number;
  handling: number;
}

export interface PlayerPeriodStats {
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  ratingSum: number;
  ratingCount: number;
  motmCount: number;
  tacklesWon: number;
}

export interface PlayerSeasonStats {
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  yellows: number;
  reds: number;
  ratingSum: number;
  ratingCount: number;
  shots: number;
  shotsOnTarget?: number;
  keyPasses?: number;
  penaltiesScored?: number;
  xgSum: number;
  tacklesWon: number;
  minutesPlayed: number;
  motmCount?: number;
}

export interface PlayerCareerSeason {
  season: number;
  clubName: string;
  competitionName: string;
  appearances: number;
  goals: number;
  assists: number;
  avgRating: number;
  marketValue: number;
}

export interface PlayerValuePoint {
  label: string;
  value: number;
}

export interface PlayerAvatarConfig {
  skinTone: string;
  hairColor: string;
  hairStyle: number; // 0..6
  beardStyle: number; // 0..3
  eyeShape: number; // 0..2
}

export interface AwardWinRecord {
  id: string;
  awardId: string;
  awardName: string;
  scope: 'week' | 'month' | 'season' | 'global';
  season: number;
  date: string;
  rank: number; // 1 = winner, 2 = 2nd, etc.
  score: number;
  clubName: string;
  detailText: string;
}

export interface PlayerCareerMilestones {
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  motmCount: number;
  totwCount: number;
  potmCount: number;
  trophies: number;
}

export interface Player {
  id: string;
  name: string;
  englishName?: string;
  age: number;
  nationality: string;
  position: Position;
  secondaryPosition?: Position;
  primaryRole?: DetailedRole;
  roleProficiency?: Record<DetailedRole, number>;
  preferredFoot: 'L' | 'R' | 'Both';
  squadNumber: number;
  clubId: string | null;
  isYouth: boolean;
  squadTier?: 'first' | 'u21' | 'u18';
  attributes: PlayerAttributes;
  attrDeltas?: Partial<Record<keyof PlayerAttributes, number>>;
  attrProgress?: Partial<Record<keyof PlayerAttributes, number>>;
  ca: number; // 1..200
  caDelta?: number; // +/- change indicator
  caMonthlyGain?: number;
  caSeasonGain?: number;
  pa: number; // 1..200
  marketValue: number;
  valueDelta?: number; // +/- from recent month evaluation
  wage: number;
  contractEndSeason: number;
  squadStatus: SquadStatus;
  morale: number;
  fitness: number;
  sharpness: number;
  conditionArrow?: ConditionArrow;
  trainingTargetRole?: DetailedRole;
  positionTrainingProgress?: number;
  registeredLeague?: boolean;
  registeredEurope?: boolean;
  homegrownCountry?: boolean;
  clubTrained?: boolean;
  injuryProneness?: number; // 1..20
  injuryWeeks: number;
  injuryDays: number;
  injuryType?: string;
  injurySeverity?: 'minor' | 'light' | 'moderate' | 'severe';
  suspendedMatches: number;
  yellowCards: number;
  transferListed: boolean;
  loanListed: boolean;
  askingPrice?: number;
  scoutProgress: number; // 0..100
  mentoredByPlayerId?: string;
  loanFromClubId?: string;
  loanOriginalClubId?: string;
  loanEndSeason?: number;
  loanWagePct?: number;
  loanBuyOptionFee?: number;
  talkedOnDay?: string;
  lastMedicalCareDate?: string;
  medicalLightLoadUntil?: string;
  avatar: PlayerAvatarConfig;
  seasonStats: PlayerSeasonStats;
  periodWeekStats?: PlayerPeriodStats;
  periodMonthStats?: PlayerPeriodStats;
  careerHistory: PlayerCareerSeason[];
  valueHistory: PlayerValuePoint[];
  careerTotals?: PlayerCareerMilestones;
  awardsWon?: AwardWinRecord[];
  personality?: PlayerPersonality;
  playingTimePromise?: PlayingTimePromise;
  unhappiness?: PlayerUnhappiness;
  recentMatchMinutes?: number[];
}

export interface PlayerPersonality {
  consistency: number; // 1..20
  importantMatches: number; // 1..20
  professionalism: number; // 1..20
  ambition: number; // 1..20
  loyalty: number; // 1..20
}

export interface PlayingTimePromise {
  targetMinutesLast8: number;
  expiresDate: string;
}

export interface PlayerUnhappiness {
  reason: string;
  sinceDate: string;
  severity: number; // 1..3
}

export interface CustomSlotCoord {
  x: number;
  y: number;
}

export type RoleDuty = 'defense' | 'support' | 'attack';
export type TeamWidth = 'narrow' | 'balanced' | 'wide';

export interface OppositionInstruction {
  targetPlayerId: string;
  tightMark?: boolean;
  tackleHard?: boolean;
  showWeakFoot?: boolean;
}

export interface SetPieceTakers {
  penaltyTakerId?: string | null;
  freeKickTakerId?: string | null;
  cornerLeftTakerId?: string | null;
  cornerRightTakerId?: string | null;
}

export interface Tactics {
  formation: FormationId;
  mentality: Mentality;
  passing: PassingStyle;
  tempo: Tempo;
  pressing: IntensityLevel;
  defensiveLine: DefensiveLine;
  width?: TeamWidth;
  captainId: string | null;
  lineup: string[];
  bench: string[];
  customPositions?: CustomSlotCoord[];
  slotDuties?: RoleDuty[];
  setPieceTakers?: SetPieceTakers;
  oppositionMarks?: OppositionInstruction[];
}

export interface ClubFacilities {
  stadiumLevel: number; // 1..5
  trainingLevel: number; // 1..5
  youthLevel: number; // 1..5
  scoutingLevel: number; // 1..5
}

export interface FinanceEntry {
  id: string;
  date: string;
  season: number;
  category: 'matchday' | 'wages' | 'transfer' | 'loan' | 'prize' | 'facility' | 'sponsor' | 'staff' | 'youth_ops' | 'medical_ops';
  description: string;
  amount: number;
}

export interface ClubTrophyGroup {
  competitionName: string;
  category: 'cwc' | 'ucl' | 'uel' | 'league' | 'cup';
  totalCount?: number;
  years: string[];
}

export interface ClubPastRankPoint {
  seasonLabel: string;
  rank: number;
  tier: 1 | 2;
}

export interface ClubPastManagerRecord {
  name: string;
  winRate: number;
  won: number;
  drawn: number;
  lost: number;
  durationLabel: string;
  periodLabel: string;
}

export interface ClubTransferRecord {
  id: string;
  season: number;
  windowLabel: string; // e.g. '2026夏窗', '2027冬窗'
  kind: 'in' | 'out' | 'loan_in';
  playerName: string;
  playerId?: string;
  age: number;
  posLabel: string;
  nationality: string;
  otherClubName: string;
  feeText: string;
  feeAmount: number;
}

export interface ClubSponsorshipDeal {
  id: string;
  slot: 'shirt' | 'sleeve' | 'stadium';
  sponsorName: string;
  weeklyIncome: number;
  winBonus: number;
  minInfluence: number;
  endSeason: number;
}

export interface ClubBudgetAllocation {
  transferSharePct: number; // 20..65% of commercial allocation
  wagePool: number;
  youthFund: number;
  medicalFund: number;
  scoutingFund: number;
  lastAllocatedMonth?: string;
  transferAllocatedThisSeason?: number;
  campaignCooldowns?: Record<string, string>;
  ffpWarnedSeason?: number;
}

export interface AIClubManager {
  name: string;
  age: number;
  nationality: string;
  reputation: number;
  tacticsStyle: Mentality;
  hiredDate: string;
  matches: number;
  wins: number;
  jobSecurity: number; // 0..100
  isVacant?: boolean;
  vacantSince?: string;
}

export interface ClubCommercialState {
  ticketPriceEur: number; // e.g. 15..140
  jerseyPriceEur: number; // e.g. 40..160
  fanSatisfaction: number; // 0..100
  merchandiseTier: number; // 1..3
  stadiumExpansion?: {
    addSeats: number;
    cost: number;
    finishDate: string;
    label: string;
  };
}

export interface Club {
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
  transferLog?: ClubTransferRecord[];
  takeoverHistory?: ClubTakeoverRecord[];
  primaryColor: string;
  secondaryColor: string;
  crestStyle: 'shield' | 'circle' | 'banner' | 'diamond';
  crestPattern: 'stripes' | 'halves' | 'sash' | 'solid' | 'hoops';
  leagueId: string;
  reputation: number;
  influence?: number; // 0..100 commercial & media influence
  balance: number;
  transferBudget: number;
  wageBudget: number;
  sponsorships?: ClubSponsorshipDeal[];
  budgetPools?: ClubBudgetAllocation;
  commercial?: ClubCommercialState;
  aiManager?: AIClubManager;
  tactics: Tactics;
  tacticalFamiliarity: number; // 0..100
  teamCohesion: number; // 0..100
  facilities: ClubFacilities;
  trainingFocus: TrainingFocus;
  trainingIntensity: TrainingIntensity;
  boardConfidence: number;
  boardObjective: string;
  boardWarningLevel?: number; // 0=ok, 1=warned, 2=ultimatum
  financeHistory: FinanceEntry[];
}

export type StaffRole =
  | 'director_of_football'
  | 'assistant'
  | 'coach'
  | 'chief_scout'
  | 'scout'
  | 'fitness_coach'
  | 'gk_coach'
  | 'youth_head'
  | 'youth_coach'
  | 'head_physio'
  | 'physio'
  | 'analyst';

export interface StaffAttributes {
  tactical: number;
  coaching: number;
  judging: number;
  medical: number;
  motivating: number;
}

export interface StaffMember {
  id: string;
  name: string;
  englishName?: string;
  age: number;
  nationality: string;
  role: StaffRole;
  clubId: string | null;
  wage: number;
  contractEndSeason?: number;
  reputation: number;
  attributes: StaffAttributes;
}

export type LicenseLevel =
  | '无执教证书'
  | '国家C级'
  | '国家B级'
  | '国家A级'
  | '欧足联Pro级';

export type PlayingExperienceId =
  | 'sunday_league'
  | 'semi_pro'
  | 'pro_domestic'
  | 'international';

export type CoachingStyleId = 'tactician' | 'tracksuit' | 'youth_mentor' | 'motivator';

export interface ManagerCreationConfig {
  name: string;
  age: number;
  nationality: string;
  licenseLevel: LicenseLevel;
  playingExperience: PlayingExperienceId;
  coachingStyle: CoachingStyleId;
  bonusAttributes?: Partial<ManagerAttributes>;
}

export interface ManagerAttributes {
  tactical: number;
  manManagement: number;
  negotiation: number;
  youthAssessment: number;
  fitnessCoaching: number;
  mediaHandling: number;
  financialAcumen: number;
}

export interface ManagerClubSpell {
  clubId: string;
  clubName: string;
  fromSeason: number;
  toSeason?: number;
  matches: number;
  wins: number;
  trophies: number;
}

export interface ManagerProfile {
  name: string;
  age: number;
  nationality: string;
  level: number;
  xp: number;
  xpToNext: number;
  reputation: number;
  licenseLevel: LicenseLevel;
  weeklySalary: number;
  personalWealth: number;
  totalCareerEarnings: number;
  contractEndSeason: number;
  attributes: ManagerAttributes;
  skillPoints?: number;
  weeklyExpenses?: number;
  passiveIncome?: number;
  ownedPerks: string[];
  milestonesUnlocked?: string[];
  matchesManaged: number;
  wins: number;
  draws: number;
  losses: number;
  trophies: number;
  awardsWon?: AwardWinRecord[];
  sacked?: boolean;
  lastJobSwitchDate?: string;
  lastPayRaiseDate?: string;
  playingExperience?: PlayingExperienceId;
  coachingStyle?: CoachingStyleId;
  clubHistory: ManagerClubSpell[];
}

export interface JobOffer {
  id: string;
  clubId: string;
  clubName: string;
  leagueName: string;
  offeredSalary: number;
  transferBudget: number;
  contractYears: number;
  date: string;
  expiresOnDate: string; // 30-day deadline!
  reason: string;
  isVacancy?: boolean;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
}

export interface League {
  id: string;
  name: string;
  country: string;
  tier: 1 | 2;
  clubIds: string[];
  promotionSpots: number;
  relegationSpots: number;
  championPrize: number;
  uclSpots?: number;
  uelSpots?: number;
  ueclSpots?: number;
}

export interface StandingsRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
  shots?: number;
  shotsOnTarget?: number;
  yellowCards?: number;
  redCards?: number;
  possessionSum?: number;
}

export type CompetitionType = 'league' | 'cup' | 'ucl' | 'uel' | 'uecl' | 'friendly';

export type EuropeanStage =
  | 'league_phase'
  | 'playoff_draw'
  | 'playoffs'
  | 'r16_draw'
  | 'r16'
  | 'qf_draw'
  | 'qf'
  | 'sf_draw'
  | 'sf'
  | 'final'
  | 'finished';

export interface EuropeanKnockoutTie {
  id: string;
  competitionId: 'ucl' | 'uel' | 'uecl';
  stage: 'playoffs' | 'r16' | 'qf' | 'sf' | 'final';
  bracketHalf?: 'upper' | 'lower';
  bracketSlot?: number;
  homeClubId: string;
  awayClubId: string;
  leg1FixtureId?: string;
  leg2FixtureId?: string;
  winnerId?: string;
}

export interface EuropeanCompetition {
  id: 'ucl' | 'uel' | 'uecl';
  name: string;
  shortName: string;
  clubIds: string[];
  leaguePhaseMatches: number;
  stage: EuropeanStage;
  standings: Record<string, StandingsRow>;
  ties: EuropeanKnockoutTie[];
  pendingDrawPairs?: {
    seededIds: string[];
    unseededIds: string[];
    stagedSeedId?: string;
    stage: 'playoffs' | 'r16' | 'qf' | 'sf' | 'final';
  };
  championId?: string;
}

export interface MatchReportData {
  homeClubId: string;
  awayClubId: string;
  homePoss: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXG: number;
  awayXG: number;
  homeCorners: number;
  awayCorners: number;
  homeFouls: number;
  awayFouls: number;
  homeYellows: number;
  awayYellows: number;
  homeReds: number;
  awayReds: number;
  homeBigChances: number;
  awayBigChances: number;
  mvpName?: string;
  mvpRating?: number;
  matchToneLabel?: string;
  narrativeSummary: string[];
  timeline: {
    minute: number;
    side: 'home' | 'away';
    type: MatchEventType;
    text: string;
    playerName?: string;
  }[];
}

export interface Fixture {
  id: string;
  competitionType: CompetitionType;
  competitionId: string;
  competitionName: string;
  round: number;
  date: string; // YYYY-MM-DD
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penaltiesWinnerId?: string;
  tieId?: string;
  leg?: 1 | 2;
  goalScorers?: { playerId: string; playerName: string; clubId: string; minute: number }[];
  statsSummary?: MatchReportData;
}

export type ScoutGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export type ScoutDiscoveryRegion =
  | 'ALL'
  | 'ENG'
  | 'ESP'
  | 'ITA'
  | 'GER'
  | 'FRA'
  | 'NED_POR'
  | 'OTHER_EURO';

export type ScoutDiscoveryProfile = 'all' | 'prime' | 'wonderkid' | 'bargain' | 'loan';

export interface ScoutReport {
  id: string;
  playerId: string;
  date: string;
  scoutName: string;
  grade: ScoutGrade;
  priorityScore: number;
  headlineVerdict: string;
  strengths: string[];
  concerns: string[];
  squadComparisonNote: string;
  recommendedMaxBid: number;
  taskId?: string;
}

export interface ScoutDiscoveryAssignment {
  id: string;
  region: ScoutDiscoveryRegion;
  position: 'ALL' | Position;
  profile: ScoutDiscoveryProfile;
  maxBudget: number;
  daysTotal: number;
  daysRemaining: number;
  createdDate: string;
  status: 'active' | 'completed';
  recommendedPlayerIds: string[];
}

export interface ScoutAssignment {
  id: string;
  playerId: string;
  daysRemaining: number;
}

export interface TransferOffer {
  id: string;
  kind: 'transfer' | 'loan';
  playerId: string;
  fromClubId: string;
  toClubId: string;
  fee: number;
  addOnFee?: number;
  sellOnPct?: number;
  wagePct?: number;
  buyOptionFee?: number;
  round?: number;
  maxAcceptableFee?: number;
  date: string;
  status: 'pending' | 'accepted' | 'rejected' | 'countered';
  isIncomingToUser: boolean;
  lastMessage?: string;
}

export interface TransferObligation {
  id: string;
  type: 'installment' | 'appearance_addon' | 'sell_on_clause' | 'goal_bonus';
  playerId: string;
  playerName: string;
  payerClubId: string;
  payeeClubId: string;
  totalAmount: number;
  remainingAmount: number;
  monthlyAmount?: number;
  remainingMonths?: number;
  triggerAppearances?: number;
  sellOnPct?: number;
  perGoalAmount?: number;
  settled?: boolean;
}

export interface PendingTransferDeal {
  id: string;
  mode: 'transfer' | 'loan';
  playerId: string;
  fromClubId: string | null;
  toClubId: string;
  bid: {
    baseFee: number;
    installmentsFee?: number;
    addOnFee: number;
    sellOnPct: number;
    wagePct?: number;
    includeBuyOption?: boolean;
    buyOptionFee?: number;
    round: number;
  };
  contract?: {
    weeklyWage: number;
    years: number;
    signingBonus: number;
    agentFee?: number;
    agentCommissionPct?: number;
    goalBonus?: number;
    squadStatus: '核心主力' | '重要轮换' | '替补球员' | '未来新星';
    round: number;
  };
  stage:
    | 'club_review'
    | 'club_counter'
    | 'agent_negotiation'
    | 'agent_review'
    | 'agent_counter'
    | 'medical'
    | 'completed'
    | 'collapsed';
  submittedDate: string;
  respondOnDate: string;
  deadlineFastTrackHour?: number;
  lastMessage: string;
  history: string[];
}

export interface DeadlineFeedItem {
  id: string;
  hour: number;
  kind: 'deal' | 'rumour' | 'bid' | 'agent_pitch' | 'board' | 'countdown';
  title: string;
  detail: string;
  playerId?: string;
  clubId?: string;
}

export interface DeadlineDayState {
  date: string;
  windowType: 'summer' | 'winter';
  windowLabel: string;
  promptPending: boolean;
  participating: boolean;
  completed: boolean;
  currentHour: number;
  feed: DeadlineFeedItem[];
}

export interface PressChoice {
  label: string;
  effectText: string;
  moraleDelta: number;
  confidenceDelta: number;
  reputationDelta: number;
  influenceDelta?: number;
}

export interface PressQuestionItem {
  reporter: string;
  outlet: string;
  question: string;
  choices: PressChoice[];
  answeredIndex?: number;
}

export interface PressConferenceSession {
  id: string;
  fixtureId: string;
  phase: 'pre_match' | 'post_match';
  title: string;
  subtitle: string;
  questions: PressQuestionItem[];
  completed: boolean;
}

export interface StaffDelegationOption {
  id: string;
  label: string;
  kind: 'delegate' | 'manager_direct' | 'dismiss';
  staffRole?: StaffRole;
  summaryHint: string;
}

export interface StaffActionPrompt {
  taskType:
    | 'dof_contract_renewal'
    | 'dof_transfer_target'
    | 'scout_gem_discovery'
    | 'physio_injury_risk'
    | 'analyst_tactical_prep';
  targetPlayerId?: string;
  targetClubId?: string;
  assignedStaffId?: string;
  options: StaffDelegationOption[];
  resolvedIndex?: number;
  outcomeNote?: string;
  needsManagerFollowUp?: boolean;
}

export type TakeoverConsortiumType =
  | 'middle_east_fund'
  | 'north_american_capital'
  | 'domestic_industrial'
  | 'tech_syndicate';

export interface ClubTakeoverRecord {
  id: string;
  clubId: string;
  consortiumName: string;
  consortiumType: TakeoverConsortiumType;
  startDate: string;
  resolvedDate?: string;
  status: 'rumour_talks' | 'completed' | 'collapsed';
  investmentAmount: number;
  transferBoost: number;
  reputationDelta: number;
  facilityUpgraded?: 'trainingLevel' | 'youthLevel' | 'scoutingLevel';
  summaryNote: string;
}

export interface NewsItem {
  id: string;
  date: string;
  season: number;
  title: string;
  subtitle?: string;
  senderName: string;
  senderRole: string;
  body: string;
  paragraphs?: string[];
  quote?: string;
  relatedClubIds?: string[];
  relatedPlayerIds?: string[];
  relatedFixtureId?: string;
  matchReport?: MatchReportData;
  teamOfPeriod?: AwardNominee[];
  category:
    | 'match'
    | 'europe_draw'
    | 'transfer'
    | 'loan'
    | 'rumour'
    | 'scouting'
    | 'contract'
    | 'deadline'
    | 'training'
    | 'record'
    | 'injury'
    | 'youth'
    | 'staff'
    | 'manager'
    | 'board'
    | 'award'
    | 'press'
    | 'analytics'
    | 'finance';
  importance?: 'breaking' | 'normal';
  read: boolean;
  pushSent?: boolean;
  pressChoices?: PressChoice[];
  pressAnsweredIndex?: number;
  staffAction?: StaffActionPrompt;
  richFacts?: { label: string; value: string; tone?: 'emerald' | 'amber' | 'rose' | 'sky' }[];
  actionTab?: 'tactics' | 'competitions' | 'transfers' | 'club';
  actionSubTab?: string;
  actionLabel?: string;
}

export interface GlobalTransferRecord {
  id: string;
  date: string;
  season: number;
  windowLabel: string;
  playerId: string;
  playerName: string;
  age: number;
  posLabel: string;
  ca: number;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  leagueId: string;
  leagueName: string;
  fee: number;
  kind: 'transfer' | 'loan' | 'free';
  storyHeadline: string;
}

export interface MatchPlayerState {
  playerId: string;
  name: string;
  number: number;
  position: Position;
  detailedRole?: DetailedRole;
  slotIndex: number;
  isHome: boolean;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  stamina: number;
  rating: number;
  goals: number;
  assists: number;
  shots: number;
  xg: number;
  tacklesWon: number;
  yellowCard: boolean;
  redCard: boolean;
  subbedOut: boolean;
  injuredInMatch?: boolean;
}

export type MatchEventType =
  | 'kickoff'
  | 'goal'
  | 'penalty_scored'
  | 'penalty_missed'
  | 'woodwork'
  | 'offside'
  | 'shot_saved'
  | 'shot_wide'
  | 'pass'
  | 'tackle'
  | 'corner'
  | 'yellow'
  | 'red'
  | 'sub'
  | 'injury'
  | 'halftime'
  | 'fulltime';

export interface MatchEvent {
  id: string;
  minute: number;
  type: MatchEventType;
  clubId?: string;
  playerId?: string;
  assistPlayerId?: string;
  text: string;
  isHighlight?: boolean;
}

export interface MatchShoutOutcome {
  shoutId: string;
  label: string;
  effectText: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  attackBuff: number; // -0.10..+0.12 for THIS match only!
  defenseBuff: number;
  moraleMatchMod: number;
}

export interface LiveMatchState {
  fixtureId: string;
  competitionName: string;
  stadiumName: string;
  homeClubId: string;
  awayClubId: string;
  minute: number;
  tickInMinute: number;
  phase:
    | 'pre_match'
    | 'first_half'
    | 'halftime'
    | 'second_half'
    | 'extra_time'
    | 'penalties'
    | 'fulltime';
  homeScore: number;
  awayScore: number;
  homeXG: number;
  awayXG: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homePossessionTicks: number;
  awayPossessionTicks: number;
  homeCorners: number;
  awayCorners: number;
  homeFouls: number;
  awayFouls: number;
  ballX: number;
  ballY: number;
  ballZ: number;
  ballTargetX: number;
  ballTargetY: number;
  ballCarrierId: string | null;
  ballFlight?: {
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    recipientId: string;
    interceptedById?: string;
    interceptSide?: 'home' | 'away';
    isLofted: boolean;
    progress: number;
    durationTicks: number;
  } | null;
  possessionSide: 'home' | 'away';
  shotCooldownTicks?: number;
  homeBigChances?: number;
  awayBigChances?: number;
  matchTone?: {
    label: string;
    scoringMult: number;
    gkFormHome: number;
    gkFormAway: number;
    underdogClubId?: string;
  };
  userPreMatchShout?: MatchShoutOutcome;
  userHalftimeShout?: MatchShoutOutcome;
  lastEventFlash?: { type: 'goal' | 'card' | 'save' | 'woodwork'; timestamp: number; clubId?: string };
  pendingKickoff?: {
    side: 'home' | 'away';
    ticksLeft: number;
    goalData?: {
      isHomeAtk: boolean;
      atkClubId: string;
      atkClubName: string;
      scorerId: string;
      scorerName: string;
      assisterId?: string;
      assisterName?: string;
    };
  };
  homePlayers: MatchPlayerState[];
  awayPlayers: MatchPlayerState[];
  homeBenchIds: string[];
  awayBenchIds: string[];
  homeSubsUsed: number;
  awaySubsUsed: number;
  stoppageMinutes?: { firstHalf: number; secondHalf: number };
  momentum?: number;
  homeAerialWon?: number;
  awayAerialWon?: number;
  events: MatchEvent[];
  penaltiesResult?: { home: number; away: number; winnerId: string };
}

export interface DomesticCupDrawPair {
  id: string;
  homeClubId: string;
  awayClubId: string;
  bracketHalf: 'upper' | 'lower';
}

export interface DomesticCupDrawState {
  cupId: string;
  cupName: string;
  country: string;
  round: number;
  roundName: string;
  matchDate: string;
  remainingTeams: string[];
  stagedTeamId?: string | null;
  pairs: DomesticCupDrawPair[];
  completed: boolean;
}

export type BoardMeetingPhase = 'season_start' | 'mid_season' | 'season_end';

export interface BoardMeetingOption {
  id: string;
  label: string;
  objectiveText?: string;
  confidenceDelta: number;
  budgetDelta?: number;
  reputationDelta?: number;
  feedbackText: string;
}

export interface BoardMeetingSession {
  id: string;
  phase: BoardMeetingPhase;
  season: number;
  title: string;
  subtitle: string;
  agendaItems: string[];
  currentRank?: number;
  objectiveTarget: string;
  achievementSummary: string;
  options: BoardMeetingOption[];
  attended: boolean;
  chosenOptionId?: string;
  outcomeMessage?: string;
}

export interface SeasonHistoryEntry {
  season: number;
  leagueId: string;
  leagueName: string;
  position: number;
  points: number;
  championClubName: string;
  uclWinnerName: string;
  uelWinnerName: string;
  ueclWinnerName: string;
  domesticCupWinnerName: string;
  topScorerName: string;
  topScorerGoals: number;
  leagueTables?: Record<string, StandingsRow[]>;
  topScorers?: { playerId: string; playerName: string; clubShort: string; leagueName: string; goals: number }[];
  topAssisters?: { playerId: string; playerName: string; clubShort: string; leagueName: string; assists: number }[];
  topRated?: { playerId: string; playerName: string; clubShort: string; leagueName: string; avgRating: number }[];
  cupWinners?: { cupName: string; winnerId: string; winnerName: string }[];
  awards?: { awardName: string; winnerName: string; clubName: string; detail: string }[];
}

export interface YouthTrialBatch {
  season: number;
  previewPublished: boolean;
  intakeReady: boolean;
  signedIds: string[];
  candidates: Player[];
}

export interface DailyTrainingPlan {
  focus: TrainingFocus;
  intensity: TrainingIntensity;
  autoTraining?: boolean;
  todayCompleted: boolean;
  lastSessionNote: string;
}

export interface YouthMatchReport {
  id: string;
  date: string;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  mvpName: string;
  summary: string;
}

export interface YouthLeagueState {
  name: string;
  country?: string;
  leagueId: string;
  standings: Record<string, StandingsRow>;
  nextRound: number;
  recentReports: YouthMatchReport[];
}

export interface YouthRecruitmentState {
  lastRegion?: string;
  lastRecruitDate?: string;
  lastMonthKey?: string;
  candidates: Player[];
  recruitedIds: string[];
}

export interface AwardNominee {
  rank: number;
  targetType: 'player' | 'manager';
  targetId: string;
  name: string;
  clubId?: string;
  clubName: string;
  positionLabel: string;
  score: number;
  statSummary: string;
}

export interface AwardCeremonyPayload {
  id: string;
  awardId: string;
  awardName: string;
  scope: 'week' | 'month' | 'season' | 'global';
  season: number;
  date: string;
  headline: string;
  formulaDescription: string;
  userClubContenderRank?: number;
  userClubWinnerName?: string;
  topList: AwardNominee[];
  congratulated?: boolean;
  teamOfPeriod?: AwardNominee[];
}

export interface AgentPitchOffer {
  id: string;
  playerId: string;
  fromClubId: string | null;
  agentName: string;
  askingFee: number;
  commissionPct: number;
  reason: string;
  createdDate: string;
  expiresOnDate: string;
}

export interface SandboxConfig {
  disablePAFog?: boolean;
  marketDifficulty?: 'easy' | 'normal' | 'hardcore';
  budgetMultiplier?: number; // 0.5 | 1 | 2
}

export interface PendingLoanDecision {
  loanDealId: string;
  playerId: string;
  playerName: string;
  fromClubId: string;
  toClubId: string;
  buyOptionFee: number;
  currentMarketValue: number;
  playerCA: number;
  seasonGoals: number;
  seasonApps: number;
  avgRating: number;
}

export interface GameState {
  version: number;
  manager: ManagerProfile;
  userClubId: string;
  season: number;
  currentDate: string; // YYYY-MM-DD
  seasonStartDate: string;
  seasonEndDate: string;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  staff: Record<string, StaffMember>;
  leagues: Record<string, League>;
  standings: Record<string, Record<string, StandingsRow>>;
  european: Record<'ucl' | 'uel' | 'uecl', EuropeanCompetition>;
  fixtures: Fixture[];
  scoutAssignments: ScoutAssignment[];
  scoutReports?: ScoutReport[];
  scoutDiscoveryTasks?: ScoutDiscoveryAssignment[];
  transferOffers: TransferOffer[];
  pendingTransfers?: PendingTransferDeal[];
  agentPitches?: AgentPitchOffer[];
  shortlistedPlayerIds?: string[];
  transferObligations?: TransferObligation[];
  globalTransfers?: GlobalTransferRecord[];
  deadlineDay?: DeadlineDayState | null;
  jobOffers: JobOffer[];
  lastFailedTransferDates?: Record<string, string>;
  lastFailedJobDates?: Record<string, string>;
  followedClubIds?: string[];
  followedPlayerIds?: string[];
  awardsHistory?: AwardCeremonyPayload[];
  pendingCeremonies?: AwardCeremonyPayload[];
  pendingPressConferences?: PressConferenceSession[];
  youthTrial: YouthTrialBatch;
  youthLeague?: YouthLeagueState;
  youthLeagues?: Record<string, YouthLeagueState>;
  youthLeaguesTier2?: Record<string, YouthLeagueState>;
  youthRecruitment?: YouthRecruitmentState;
  registrationNoticesSent?: Record<string, boolean>;
  loggedMilestones?: string[];
  pendingLoanDecisions?: PendingLoanDecision[];
  domesticCupDraws?: Record<string, DomesticCupDrawState>;
  pendingBoardMeeting?: BoardMeetingSession | null;
  completedBoardMeetings?: string[];
  notifiedExpiringContractKeys?: Record<string, boolean>;
  takeoverEvents?: ClubTakeoverRecord[];
  attrsCalibratedV21?: boolean;
  realCareerBackfilledV23?: boolean;
  sandbox?: SandboxConfig;
  dailyTraining: DailyTrainingPlan;
  news: NewsItem[];
  history: SeasonHistoryEntry[];
  transferWindowOpen: boolean;
  seasonEnded: boolean;
  lastSavedAt?: number;
}
