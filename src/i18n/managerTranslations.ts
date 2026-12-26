import type { CoachingStyleId, LicenseLevel, PlayingExperienceId } from '../types/game';
import type { LanguageCode } from '../utils/userPreferences';

export const LICENSE_EN: Record<LicenseLevel, { label: string; summary: string }> = {
  '无执教证书': {
    label: 'No Licence',
    summary: 'Grassroots start · Low starting rep, highest growth freedom'
  },
  '国家C级': {
    label: 'National C Licence',
    summary: 'Qualified for assistant & youth roles at pro clubs'
  },
  '国家B级': {
    label: 'National B Licence',
    summary: 'First-team coaching & Tier 2 manager threshold'
  },
  '国家A级': {
    label: 'National A Licence',
    summary: 'Top-flight standard with stronger tactics & management'
  },
  '欧足联Pro级': {
    label: 'UEFA Pro Licence',
    summary: 'Highest badge required for UCL & elite clubs'
  }
};

export const PLAYING_EXP_EN: Record<PlayingExperienceId, { label: string; subtitle: string }> = {
  sunday_league: {
    label: 'Sunday League Footballer',
    subtitle: 'No pro history — earn dressing-room respect from scratch (harder)'
  },
  semi_pro: {
    label: 'Semi-Pro Footballer',
    subtitle: 'Lower-league roots and grassroots scouting eye'
  },
  pro_domestic: {
    label: 'Professional Footballer',
    subtitle: 'Pro-level network and matchday instincts'
  },
  international: {
    label: 'International Legend',
    subtitle: 'Former World Cup / UCL star with built-in authority & media aura'
  }
};

export const COACHING_STYLE_EN: Record<CoachingStyleId, { label: string; desc: string }> = {
  tactician: {
    label: 'Tactical Specialist',
    desc: 'Excels at formation balance, micro-tactics & finance'
  },
  tracksuit: {
    label: 'Fitness Taskmaster',
    desc: 'Focuses on conditioning, recovery & injury prevention'
  },
  youth_mentor: {
    label: 'Youth & Scouting Guru',
    desc: 'Finds wonderkids and lowers youth transfer fees'
  },
  motivator: {
    label: 'Man-Management Leader',
    desc: 'Master motivator and media shield on big nights'
  }
};

export const PERK_CATEGORY_EN: Record<string, string> = {
  '学习进修': 'Study & Courses',
  '幕僚人脉': 'Network',
  '豪宅名车': 'Lifestyle',
  '慈善与商业': 'Charity & Business',
};

export const PERK_EN: Record<string, { name: string; desc: string; effect: string }> = {
  tactical_masterclass: {
    name: 'European Elite Tactical Summit',
    desc: 'Attend closed-door seminars in Geneva on high pressing, half-spaces & back-three systems.',
    effect: 'Tactical +1 · Rep +1'
  },
  youth_methodology: {
    name: 'La Masia & Clairefontaine Study',
    desc: 'Study Europe’s finest academies to sharpen your wonderkid identification.',
    effect: 'Youth Eye +2 · Rep +1'
  },
  sports_psychology: {
    name: 'Dressing-Room Psychology Course',
    desc: 'Master managing egos and delivering high-stakes team talks under pressure.',
    effect: 'Man Mgmt +2 · Media +1 · Rep +2'
  },
  sports_science_lab: {
    name: 'Private Biomechanics & Rehab Lab',
    desc: 'Cutting-edge load monitoring and cryotherapy to elevate conditioning work.',
    effect: 'Fitness +2 · Man Mgmt +1 · Rep +2'
  },
  data_mentorship: {
    name: 'Private Match Analytics Team',
    desc: 'Hire former Premier League video analysts to dissect upcoming opponents.',
    effect: 'Tactical +2 · Youth Eye +1 · Rep +2'
  },
  agent_network: {
    name: 'Elite Football Agent Network',
    desc: 'Build direct relationships with top agents across Europe for smoother negotiations.',
    effect: 'Negotiation +2 · Finance +1 · Rep +3'
  },
  global_scout_dossier: {
    name: 'South America & Africa Scout Feed',
    desc: 'Exclusive scouting dossiers on top South American & West African U17 talents.',
    effect: 'Youth Eye +2 · Negotiation +1 · Rep +2'
  },
  media_pr_team: {
    name: 'Global Sports PR Advisory',
    desc: 'Professional communications counsel to navigate tough press conferences.',
    effect: 'Media +3 · Man Mgmt +1 · Rep +4'
  },
  luxury_watch: {
    name: 'Limited Patek Philippe Watch',
    desc: 'An unmistakable symbol of stature at UCL draws and gala ceremonies.',
    effect: 'Rep +1 · Negotiation +1'
  },
  supercar_gt: {
    name: 'Custom Supercar Collection',
    desc: 'Collector-grade garage that draws headlines every morning at the training ground.',
    effect: 'Rep +2 · Man Mgmt +1'
  },
  london_penthouse: {
    name: 'Hyde Park Penthouse',
    desc: 'A landmark residence in Europe’s football capital for private meetings with chairmen.',
    effect: 'Rep +4 · Negotiation +1 · Media +1'
  },
  como_villa: {
    name: 'Lake Como Private Villa',
    desc: 'A serene off-season retreat to host superstars and fellow top managers.',
    effect: 'Rep +5 · Man Mgmt +2'
  },
  private_jet_share: {
    name: 'Private Jet Fractional Share',
    desc: 'Fly directly to scout prodigies and close discreet transfer talks anywhere.',
    effect: 'Negotiation +2 · Youth Eye +1 · Rep +6'
  },
  charity_foundation: {
    name: 'Youth Grassroots Foundation',
    desc: 'Fund community pitches and youth programs to earn widespread goodwill.',
    effect: 'Rep +3 · Man Mgmt +1 · Media +1'
  },
  sportswear_endorsement: {
    name: 'Global Sportswear Endorsement',
    desc: 'Official ambassador deal generating reliable passive income every week.',
    effect: '+€6.5k/wk · Rep +2'
  },
  tactical_bestseller: {
    name: 'Publish Tactical Autobiography',
    desc: 'A bestselling book sharing your philosophy, earning royalties and peer respect.',
    effect: '+€4k/wk · Tactical +1 · Rep +2'
  },
  youth_academy_equity: {
    name: 'Feeder Youth Academy Stake',
    desc: 'Co-own a partner academy to earn development fees and hone financial acumen.',
    effect: '+€19k/wk · Youth Eye +1 · Finance +2 · Rep +3'
  },
  club_hospitality_box: {
    name: 'Sports Media Investment Fund',
    desc: 'Build an elite sports-capital portfolio as both top coach and business mogul.',
    effect: '+€34k/wk · Finance +2 · Negotiation +1 · Rep +5'
  }
};

export const MILESTONE_TIER_EN: Record<string, string> = {
  '铜徽': 'Bronze',
  '银徽': 'Silver',
  '金徽': 'Gold',
  '传奇': 'Legend',
};

export const MILESTONE_CAT_EN: Record<string, string> = {
  '胜场': 'Wins',
  '冠军': 'Trophies',
  '资历': 'Career',
  '名望': 'Fame',
  '育才': 'Youth',
};

export const MILESTONE_EN: Record<string, { title: string; desc: string; reward: string }> = {
  ms_5wins: { title: 'First Steps', desc: 'Win 5 competitive matches', reward: 'Rep +1' },
  ms_15wins: { title: 'Making a Mark', desc: 'Win 15 competitive matches', reward: 'Rep +1' },
  ms_40wins: { title: 'Steady Hand', desc: 'Win 40 competitive matches', reward: 'Rep +2 · Skill Pt +1' },
  ms_80wins: { title: 'Tactical Mind', desc: 'Win 80 competitive matches', reward: 'Rep +2' },
  ms_150wins: { title: '150-Win Centurion', desc: 'Win 150 competitive matches', reward: 'Rep +3 · Skill Pt +1' },
  ms_300wins: { title: '300-Win Immortal', desc: 'Win 300 competitive matches', reward: 'Rep +4 · Skill Pt +2' },
  ms_50matches: { title: 'Half-Century', desc: 'Manage 50 competitive matches', reward: 'Rep +1' },
  ms_150matches: { title: 'Long-Serving Boss', desc: 'Manage 150 competitive matches', reward: 'Rep +2 · Skill Pt +1' },
  ms_350matches: { title: 'Touchline Evergreen', desc: 'Manage 350 competitive matches', reward: 'Rep +3 · Skill Pt +1' },
  ms_trophy1: { title: 'First Silverware', desc: 'Win your 1st major trophy', reward: 'Rep +3 · Skill Pt +1' },
  ms_trophy3: { title: 'Treble Pedigree', desc: 'Win 3 major career trophies', reward: 'Rep +3 · Skill Pt +1' },
  ms_trophy6: { title: 'Dynasty Builder', desc: 'Win 6 major career trophies', reward: 'Rep +4 · Skill Pt +1' },
  ms_trophy12: { title: '12-Trophy Legend', desc: 'Surpass 12 major career trophies', reward: 'Rep +5 · Skill Pt +2' },
  ms_lic_b: { title: 'National B Holder', desc: 'Earn National B licence or higher', reward: 'Rep +1' },
  ms_lic_a: { title: 'National A Holder', desc: 'Earn National A or UEFA Pro licence', reward: 'Rep +2' },
  ms_pro: { title: 'UEFA Pro Certified', desc: 'Earn the highest UEFA Pro licence', reward: 'Rep +3 · Skill Pt +1' },
  ms_award1: { title: 'Best Coach Winner', desc: 'Win your first Manager Award', reward: 'Rep +2' },
  ms_award4: { title: 'Trendsetter', desc: 'Win 4 Manager Awards', reward: 'Rep +3 · Skill Pt +1' },
  ms_lv15: { title: 'Established Boss (Lv.15)', desc: 'Reach Manager Level 15', reward: 'Rep +2' },
  ms_lv40: { title: 'Veteran Boss (Lv.40)', desc: 'Reach Manager Level 40', reward: 'Rep +3 · Skill Pt +1' },
  ms_lv75: { title: 'Grandmaster (Lv.75)', desc: 'Reach Manager Level 75', reward: 'Rep +4 · Skill Pt +1' },
  ms_lv99: { title: 'Godfather (Lv.99)', desc: 'Reach max Manager Level 99', reward: 'Skill Pt +3' },
  ms_elite90: { title: '90+ Reputation Club', desc: 'Surpass 90 personal reputation', reward: 'Skill Pt +1' },
  ms_wealth20m: { title: 'Wealthy Boss', desc: 'Earn €20M+ total career income', reward: 'Rep +2' },
  ms_wealth60m: { title: 'Football Tycoon', desc: 'Earn €60M+ total career income', reward: 'Rep +3 · Skill Pt +1' },
  ms_perks6: { title: 'Golden Entourage', desc: 'Unlock 6 perks & investments', reward: 'Rep +2 · Skill Pt +1' },
};

export function displayLicense(level: LicenseLevel, lang: LanguageCode): string {
  return lang === 'en' ? LICENSE_EN[level]?.label || level : level;
}

export function displayLicenseSummary(level: LicenseLevel, zhSummary: string, lang: LanguageCode): string {
  return lang === 'en' ? LICENSE_EN[level]?.summary || zhSummary : zhSummary;
}
