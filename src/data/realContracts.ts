/**
 * Verified real contract expiration years keyed by lowercased player englishName.
 * Auto-synced from dcaribou/transfermarkt-datasets (players.csv.gz -> contract_expiration_date).
 */
export const REAL_CONTRACT_EXPIRATIONS: Record<string, number> = {};

export function lookupRealContractEndSeason(
  englishName: string | undefined,
  currentSeason: number,
  age: number
): number {
  if (englishName) {
    const yr = REAL_CONTRACT_EXPIRATIONS[englishName.trim().toLowerCase()];
    if (yr && yr >= currentSeason + 1) return yr;
  }
  if (age >= 32) return currentSeason + 2;
  if (age <= 21) return currentSeason + 4;
  return currentSeason + 3;
}
