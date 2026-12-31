import type { ScoutDiscoveryProfile, ScoutDiscoveryRegion } from '../../types/game';
import { formatCALabel, getCADisplay } from '../../engine/utils';
import type { LanguageCode } from '../../i18n';

export const SCOUT_REGION_EN: Record<ScoutDiscoveryRegion, string> = {
  ALL: 'All Europe',
  ENG: 'England (EPL / Champ.)',
  ESP: 'Spain (La Liga / Seg.)',
  ITA: 'Italy (Serie A / B)',
  GER: 'Germany (Bundesliga / 2.)',
  FRA: 'France (Ligue 1 / 2)',
  NED_POR: 'Netherlands & Portugal',
  OTHER_EURO: 'Emerging Euro Leagues'
};

export const SCOUT_PROFILE_EN: Record<ScoutDiscoveryProfile, string> = {
  all: 'Balanced Search',
  prime: 'Ready-Made Core (22–29y)',
  wonderkid: 'Wonderkids (≤22y)',
  bargain: 'Value / Expiring Contracts',
  loan: 'Loan Targets'
};

export function getVerbalGradeEn(ca: number): string {
  if (ca >= 180) return 'World Class';
  if (ca >= 165) return 'European Elite';
  if (ca >= 150) return 'Top Starter';
  if (ca >= 135) return 'Top-5 League';
  if (ca >= 120) return 'Squad Rotation';
  if (ca >= 100) return 'Backup Depth';
  return 'Youth / Reserve';
}

export function displayCAInline(ca: number, lang: LanguageCode, hideCA: boolean): string {
  if (!hideCA) return `CA ${ca}`;
  return lang === 'en' ? getVerbalGradeEn(ca) : formatCALabel(ca, { compact: true });
}

export function displayCAShort(
  caDisp: ReturnType<typeof getCADisplay>,
  playerCa: number,
  hideCA: boolean,
  lang: LanguageCode
): string {
  if (lang !== 'en') {
    if (hideCA) return caDisp.unlockedExact ? formatCALabel(playerCa, { compact: true }) : caDisp.shortLabel;
    return caDisp.shortLabel;
  }
  if (!caDisp.unlockedExact) return caDisp.range ? `${caDisp.range[0]}-${caDisp.range[1]}` : 'Unscouted';
  return hideCA ? getVerbalGradeEn(playerCa) : `${caDisp.exact ?? playerCa}`;
}

export function displayPALabel(
  paInfo: { label: string },
  lang: LanguageCode
): string {
  if (lang !== 'en') return paInfo.label;
  if (paInfo.label === 'PA 已隐藏') return 'Hidden';
  if (paInfo.label === '未探明') return 'Unscouted';
  return paInfo.label;
}
