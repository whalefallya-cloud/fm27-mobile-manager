import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { CLUB_ANCHORS } from '../../data/clubAnchors';
import { NAME_POOLS } from '../../data/namePools';
import { createStaffMember } from '../staffEngine';
import { displayStaffName } from '../../i18n';
import { updateUserPreferences } from '../../utils/userPreferences';

describe('REQ-C3 staff anchors', () => {
  it('spot-checks 10 top clubs: real chairman / manager / director', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const expected: Record<string, { chairman: string; manager: string; director?: string }> = {
      arsenal: { chairman: 'Stan Kroenke', manager: 'Mikel Arteta', director: 'Andrea Berta' },
      man_city: { chairman: 'Khaldoon Al Mubarak', manager: 'Pep Guardiola', director: 'Hugo Viana' },
      liverpool: { chairman: 'Tom Werner', manager: 'Arne Slot', director: 'Richard Hughes' },
      real_madrid: { chairman: 'Florentino Perez', manager: 'Xabi Alonso' },
      barcelona: { chairman: 'Joan Laporta', manager: 'Hansi Flick', director: 'Deco' },
      inter: { chairman: 'Giuseppe Marotta', manager: 'Cristian Chivu', director: 'Piero Ausilio' },
      bayern: { chairman: 'Herbert Hainer', manager: 'Vincent Kompany', director: 'Christoph Freund' },
      psg: { chairman: 'Nasser Al-Khelaifi', manager: 'Luis Enrique', director: 'Luis Campos' },
      ajax: { chairman: 'Menno Geelen', manager: 'Fred Grim', director: 'Alex Kroes' },
      benfica: { chairman: 'Rui Costa', manager: 'Jose Mourinho' }
    };
    for (const [clubId, exp] of Object.entries(expected)) {
      const club = state.clubs[clubId];
      expect(club, clubId).toBeDefined();
      expect(club.chairman?.englishName, `${clubId} chairman`).toBe(exp.chairman);
      expect(club.aiManager?.englishName, `${clubId} manager`).toBe(exp.manager);
      if (exp.director) {
        const dof = Object.values(state.staff).find(
          (s) => s.clubId === clubId && s.role === 'director_of_football'
        );
        expect(dof?.englishName, `${clubId} director`).toBe(exp.director);
      }
    }
    // Coverage across the seven top flights.
    expect(Object.keys(CLUB_ANCHORS).length).toBeGreaterThanOrEqual(56);
  });

  it('club history is anchored for big clubs (real past managers)', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const united = state.clubs['man_utd'];
    expect(united.historyAnchored).toBe(true);
    expect(united.pastManagers?.some((m) => m.name.includes('弗格森'))).toBe(true);
    const arsenal = state.clubs['arsenal'];
    expect(arsenal.pastManagers?.some((m) => m.name.includes('温格'))).toBe(true);
  });

  it('generated staff names are unique per club and nationality-matched', () => {
    const state = createNewGameWorld('arsenal', 'Test Manager');
    const byClub = new Map<string, string[]>();
    for (const s of Object.values(state.staff)) {
      if (!s.clubId) continue;
      const list = byClub.get(s.clubId) ?? [];
      list.push(s.name);
      byClub.set(s.clubId, list);
    }
    for (const [clubId, names] of byClub) {
      expect(new Set(names).size, clubId).toBe(names.length);
    }
    // Nationality-first generation: name parts come from that country's pool.
    const used = new Set<string>();
    for (const nat of ['西班牙', '德国', '日本', '克罗地亚', '丹麦']) {
      for (let i = 0; i < 12; i++) {
        const member = createStaffMember('coach', null, 80, 2026, used, { nationality: nat });
        expect(member.nationality).toBe(nat);
        const pool = NAME_POOLS[nat];
        const [firstZh, lastZh] = member.name.split('·');
        expect(pool.first.some(([zh]) => zh === firstZh), `${nat} first`).toBe(true);
        expect(pool.last.some(([zh]) => zh === lastZh), `${nat} last`).toBe(true);
        // zh/en pairing agrees.
        const firstPair = pool.first.find(([zh]) => zh === firstZh)!;
        const lastPair = pool.last.find(([zh]) => zh === lastZh)!;
        expect(member.englishName).toBe(`${firstPair[1]} ${lastPair[1]}`);
      }
    }
    expect(used.size).toBe(120); // 60 people, zh+en, zero duplicates
  });

  it('fictional mode replaces anchored staff names at display', () => {
    const person = { name: '米克尔·阿尔特塔', englishName: 'Mikel Arteta', nationality: '西班牙' };
    updateUserPreferences({ nameMode: 'real' });
    expect(displayStaffName(person, 'zh')).toBe('米克尔·阿尔特塔');
    expect(displayStaffName(person, 'en')).toBe('Mikel Arteta');
    updateUserPreferences({ nameMode: 'fictional' });
    try {
      expect(displayStaffName(person, 'zh')).not.toBe('米克尔·阿尔特塔');
      expect(displayStaffName(person, 'en')).not.toBe('Mikel Arteta');
    } finally {
      updateUserPreferences({ nameMode: 'real' });
    }
  });
});
