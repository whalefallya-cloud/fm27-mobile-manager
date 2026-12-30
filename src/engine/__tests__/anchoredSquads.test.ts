import { describe, expect, it } from 'vitest';
import { createNewGameWorld, LEAGUE_CONFIGS } from '../../data/worldGenerator';
import { anchoredStarsForClub } from '../../data/leagues/englandSupplement';
import { fictionalPlayerName } from '../../utils/fictionalNames';
import type { GameState, Player } from '../../types/game';

/**
 * REQ-A5 真实阵容锚定验收:
 * - 开档多次,同队真实球员名单/CA/PA/周薪/合同/属性逐项一致(不重掷)
 * - 英超每队真实球员 ≥22,一线队无生成球员
 * - 位置覆盖 + 替补席至多 1 名门将
 * - 虚构模式名称映射稳定
 */

const isReal = (p: Player) => p.id.startsWith('pl_real_');

function realSnapshot(state: GameState, clubId: string) {
  return Object.values(state.players)
    .filter((p) => p.clubId === clubId && isReal(p))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      englishName: p.englishName,
      age: p.age,
      nationality: p.nationality,
      position: p.position,
      primaryRole: p.primaryRole,
      preferredFoot: p.preferredFoot,
      squadNumber: p.squadNumber,
      squadTier: p.squadTier,
      ca: p.ca,
      pa: p.pa,
      wage: p.wage,
      contractEndSeason: p.contractEndSeason,
      marketValue: p.marketValue,
      attributes: p.attributes,
      morale: p.morale,
      fitness: p.fitness,
      sharpness: p.sharpness,
      injuryProneness: p.injuryProneness,
      conditionArrow: p.conditionArrow,
      personality: p.personality,
      careerHistory: p.careerHistory
    }));
}

describe('REQ-A5 anchored real squads', () => {
  it('produces identical real squads across 5 new games', () => {
    const worlds = Array.from({ length: 5 }, () =>
      createNewGameWorld('arsenal', '锚定测试教练')
    );
    for (const clubId of ['arsenal', 'brighton', 'hull', 'ipswich']) {
      const first = realSnapshot(worlds[0], clubId);
      expect(first.length).toBeGreaterThanOrEqual(22);
      for (let i = 1; i < worlds.length; i++) {
        expect(realSnapshot(worlds[i], clubId)).toEqual(first);
      }
    }
    // Anchoring does not depend on which club the user picks.
    const other = createNewGameWorld('hull', '锚定测试教练');
    expect(realSnapshot(other, 'arsenal')).toEqual(realSnapshot(worlds[0], 'arsenal'));
  }, 120000);

  it('gives every Premier League club ≥22 real players and no generated first-teamers', () => {
    const pl = LEAGUE_CONFIGS.find((l) => l.id === 'premier_league')!;
    const counts: Record<string, number> = {};
    for (const seed of pl.seeds) {
      counts[seed.id] = anchoredStarsForClub(seed.id, seed.stars).length;
      expect(counts[seed.id], seed.id).toBeGreaterThanOrEqual(22);
    }
    // eslint-disable-next-line no-console
    console.log('PL_REAL_COUNTS', JSON.stringify(counts));

    const state = createNewGameWorld('arsenal', '锚定测试教练');
    for (const seed of pl.seeds) {
      const squad = Object.values(state.players).filter((p) => p.clubId === seed.id);
      const senior = squad.filter((p) => p.squadTier === 'first');
      expect(senior.filter(isReal).length, seed.id).toBeGreaterThanOrEqual(22);
      expect(senior.filter((p) => !isReal(p)).length, `${seed.id} generated seniors`).toBe(0);
      // positional coverage
      const byPos = (pos: string) => senior.filter((p) => p.position === pos).length;
      expect(byPos('GK'), `${seed.id} GK`).toBeGreaterThanOrEqual(2);
      expect(byPos('DEF'), `${seed.id} DEF`).toBeGreaterThanOrEqual(6);
      expect(byPos('MID'), `${seed.id} MID`).toBeGreaterThanOrEqual(5);
      expect(byPos('FWD'), `${seed.id} FWD`).toBeGreaterThanOrEqual(4);
      // squad numbers unique among seniors
      const nums = senior.map((p) => p.squadNumber);
      expect(new Set(nums).size, `${seed.id} numbers`).toBe(nums.length);
    }
  }, 120000);

  it('never puts two goalkeepers on any bench in the world', () => {
    const state = createNewGameWorld('arsenal', '锚定测试教练');
    let checked = 0;
    for (const club of Object.values(state.clubs)) {
      const bench = club.tactics.bench
        .map((id) => state.players[id])
        .filter(Boolean);
      const gks = bench.filter((p) => p.position === 'GK').length;
      expect(gks, `${club.id} bench GKs`).toBeLessThanOrEqual(1);
      expect(club.tactics.lineup.length, club.id).toBe(11);
      const lineupGks = club.tactics.lineup
        .map((id) => state.players[id])
        .filter((p) => p?.position === 'GK').length;
      expect(lineupGks, `${club.id} lineup GKs`).toBe(1);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(200);
  }, 120000);

  it('keeps fictional-mode names stable for anchored players', () => {
    const a = createNewGameWorld('arsenal', '锚定测试教练');
    const b = createNewGameWorld('chelsea', '锚定测试教练');
    const sakaA = Object.values(a.players).find((p) => p.englishName === 'Bukayo Saka')!;
    const sakaB = Object.values(b.players).find((p) => p.englishName === 'Bukayo Saka')!;
    expect(sakaA.id).toBe(sakaB.id);
    expect(fictionalPlayerName(sakaA.id, sakaA.nationality)).toEqual(
      fictionalPlayerName(sakaB.id, sakaB.nationality)
    );
    expect(fictionalPlayerName(sakaA.id, sakaA.nationality).zh).not.toContain('萨卡');
  }, 120000);
});
