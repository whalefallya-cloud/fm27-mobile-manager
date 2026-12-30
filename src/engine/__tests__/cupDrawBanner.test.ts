import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createNewGameWorld } from '../../data/worldGenerator';
import {
  cupDrawDate,
  executeDomesticCupDraw,
  isCupDrawBannerVisible,
  isCupDrawOpen
} from '../boardAndCupDrawEngine';
import { CUP_CALENDARS, cupEntryBracket, getCupCalendar } from '../scheduler';
import { advanceDay } from '../seasonEngine';
import type { DomesticCupDrawState } from '../../types/game';

/**
 * Regression (wang): an August save surfaced an FA Cup draw. The problem
 * was the draw *event* timing, not just banner presentation: every cup
 * shared five January-May dates and the round-1 draw was seeded at
 * season start, unfiltered by badge/Competitions surfaces. Real
 * calendar: August FA Cup is non-league qualifying; Premier League and
 * Championship clubs enter in the third round (January), drawn in early
 * December after the second round. Each cup now follows its real entry
 * round / draw dates / match dates (scheduler CUP_CALENDARS).
 */
describe('cup calendar: real entry rounds and draw timing', () => {
  it('FA Cup: no draw event in July/August; third-round draw in December', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    expect(state.currentDate).toBe('2026-07-15');
    const draw = state.domesticCupDraws!['cup_eng'];
    expect(draw).toBeTruthy();
    expect(draw.roundName).toBe('第三轮');
    expect(cupDrawDate(draw, state.season)).toBe('2026-12-08');
    expect(draw.matchDate).toBe('2027-01-10');
    // Brighton (Premier League) contest the entry stage.
    expect(draw.remainingTeams).toContain('brighton');

    for (const date of ['2026-07-15', '2026-08-01', '2026-08-15', '2026-08-31', '2026-12-07']) {
      expect(isCupDrawOpen(draw, date, state.season), date).toBe(false);
      expect(isCupDrawBannerVisible(draw, date, state.season), date).toBe(false);
    }
    // Execution is gated: the draw cannot be held in August.
    state.currentDate = '2026-08-15';
    executeDomesticCupDraw(state, 'cup_eng');
    expect(state.domesticCupDraws!['cup_eng'].completed).toBe(false);
    expect(state.fixtures.some((f) => f.competitionId === 'cup_eng')).toBe(false);

    // Draw event opens 8 Dec; banner presentation waits for <=14 days.
    expect(isCupDrawOpen(draw, '2026-12-08', state.season)).toBe(true);
    expect(isCupDrawBannerVisible(draw, '2026-12-08', state.season)).toBe(false);
    expect(isCupDrawBannerVisible(draw, '2026-12-27', state.season)).toBe(true);
    expect(isCupDrawBannerVisible(draw, '2027-01-10', state.season)).toBe(true);
    expect(isCupDrawBannerVisible(draw, '2027-01-11', state.season)).toBe(false);
  });

  it('EFL Cup is the August England cup; Premier League clubs bye round 1', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const draw = state.domesticCupDraws!['cup_eng_lg'];
    expect(draw).toBeTruthy();
    expect(cupDrawDate(draw, state.season)).toBe('2026-06-26');
    expect(draw.matchDate).toBe('2026-08-12');
    // Brighton receive a bye past the Championship entry round.
    expect(draw.remainingTeams).not.toContain('brighton');
    expect(draw.byeTeamIds).toContain('brighton');
    expect(isCupDrawOpen(draw, '2026-08-01', state.season)).toBe(true);
  });

  it('every cup: draw after previous round, before its match; entry tiers noted', () => {
    for (const [cupId, cal] of Object.entries(CUP_CALENDARS)) {
      const stages = getCupCalendar(cupId, 2026)!;
      expect(stages.length, cupId).toBe(6);
      expect(stages[0].entryZh.length, `${cupId} entry note`).toBeGreaterThan(0);
      stages.forEach((stage, i) => {
        expect(stage.drawDate < stage.matchDate, `${cupId} r${i + 1} draw<match`).toBe(true);
        if (i > 0) {
          expect(
            stage.drawDate > stages[i - 1].matchDate,
            `${cupId} r${i + 1} draw after previous round`
          ).toBe(true);
        }
      });
      void cal;
    }
    // August player-relevant entry draws are only where real: Germany,
    // Italy, EFL Cup. FA Cup / Spain / France / Netherlands / Portugal
    // top tiers enter from October-December.
    const augustEntry = Object.keys(CUP_CALENDARS).filter((cupId) => {
      const s = getCupCalendar(cupId, 2026)![0];
      return s.matchDate.startsWith('2026-08');
    });
    expect(augustEntry.sort()).toEqual(['cup_eng_lg', 'cup_ger', 'cup_ita']);
    expect(getCupCalendar('cup_eng', 2026)![0].drawDate).toBe('2026-12-08');
    expect(getCupCalendar('cup_fra', 2026)![1].matchDate).toBe('2026-12-20'); // Ligue 1 entry
    expect(getCupCalendar('cup_ger', 2026)![0].matchDate).toBe('2026-08-15');
  });

  it('entry bracket: participants + byes resolve to a 32-team second stage', () => {
    const seeded = Array.from({ length: 44 }, (_, i) => `c${i}`);
    const { participants, byes } = cupEntryBracket(seeded, 'c0');
    expect(participants.length).toBe(24);
    expect(byes.length).toBe(20);
    expect(participants).toContain('c0'); // user never bye'd past entry
    expect(participants.length / 2 + byes.length).toBe(32);
  });

  it('legacy saves without drawDate derive the real calendar date', () => {
    const legacy: DomesticCupDrawState = {
      cupId: 'cup_eng',
      cupName: '英格兰足总杯',
      country: '英格兰',
      round: 1,
      roundName: '32强',
      matchDate: '2027-01-10',
      remainingTeams: [],
      stagedTeamId: null,
      pairs: [],
      completed: false
    };
    expect(cupDrawDate(legacy, 2026)).toBe('2026-12-08');
    expect(isCupDrawBannerVisible(legacy, '2026-08-20', 2026)).toBe(false);
    expect(isCupDrawOpen(legacy, '2026-12-08', 2026)).toBe(true);
  });

  it('progression: next draw is created after the round, dated after it', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    // EFL Cup R1 (Championship) played 12 Aug; R2 draw opens 13 Aug and
    // bye clubs (Brighton) join the winners in a 32-team pot.
    state.currentDate = '2026-08-12';
    executeDomesticCupDraw(state, 'cup_eng_lg');
    advanceDay(state);
    const eflR2 = state.domesticCupDraws!['cup_eng_lg'];
    expect(eflR2.round).toBe(2);
    expect(cupDrawDate(eflR2, state.season)).toBe('2026-08-13');
    expect(eflR2.matchDate).toBe('2026-08-26');
    expect(eflR2.remainingTeams.length).toBe(32);
    expect(eflR2.remainingTeams).toContain('brighton');

    // FA Cup third round played 10 Jan; fourth-round draw opens 12 Jan.
    state.currentDate = '2026-12-08';
    executeDomesticCupDraw(state, 'cup_eng');
    expect(state.fixtures.filter((f) => f.competitionId === 'cup_eng').length).toBe(12);
    state.currentDate = '2027-01-10';
    advanceDay(state);
    const faR4 = state.domesticCupDraws!['cup_eng'];
    expect(faR4.round).toBe(2);
    expect(faR4.roundName).toBe('第四轮');
    expect(cupDrawDate(faR4, state.season)).toBe('2027-01-12');
    expect(faR4.matchDate).toBe('2027-02-14');
    expect(faR4.remainingTeams.length).toBe(32);
  }, 120_000);

  it('writes the full-season cup calendar audit to /tmp/cup-calendar-audit.txt', () => {
    const lines: string[] = [
      '=== Domestic cup calendar audit (2026-27 game season vs real 2025-26) ===',
      '',
      'Game abstraction: only tier-1/2 clubs simulated; lower-league and',
      'qualifying rounds are not played. Six stages per cup: entry stage',
      'contested by lowest seeds, rest bye into a 32-team second stage,',
      'then 16/8/4/2. Stage names, draw dates, match dates and tier entry',
      'follow the real competition; team counts differ where real rounds',
      'include lower-league survivors. Two-legged semi-finals are merged.',
      'Banner/badge presentation: draw event happened AND match <=14 days.',
      ''
    ];
    for (const [cupId, cal] of Object.entries(CUP_CALENDARS)) {
      lines.push(`--- ${cal.nameZh} (${cal.nameEn}, ${cupId}) ---`);
      for (const s of getCupCalendar(cupId, 2026)!) {
        lines.push(
          `  R${s.round} ${s.nameZh}/${s.nameEn}: draw ${s.drawDate} -> match ${s.matchDate}` +
            (s.entryZh ? ` | entry: ${s.entryZh}` : '')
        );
      }
      lines.push('');
    }
    lines.push(
      '--- Not fully simulated ---',
      '  葡萄牙联赛杯 (Taça da Liga, cup_por_lg): opening-round fixtures only',
      '  (2026-09-23), no draw event/progression yet.',
      '  FA Cup qualifying (Aug-Oct, non-league) and League One/Two rounds',
      '  (Nov-Dec) are not simulated; Premier League/Championship entry is',
      '  the third round, drawn 2026-12-08, played 2027-01-10.',
      '',
      '--- August check (player-relevant entry matches) ---',
      '  Real in August: DFB-Pokal R1 2026-08-15 (draw 2026-06-15),',
      '  Coppa Italia R1 2026-08-16, EFL Cup R1 2026-08-12 (Championship;',
      '  Premier League bye). No FA Cup / Copa del Rey / Coupe de France /',
      '  KNVB Cup / Taça de Portugal top-tier entry in August.'
    );
    writeFileSync(process.env.CUP_CALENDAR_AUDIT_OUT ?? '/tmp/cup-calendar-audit.txt', lines.join('\n'));
  });
});
