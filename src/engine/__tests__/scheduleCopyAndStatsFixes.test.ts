import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import {
  getLeagueMatchDates,
  getReservedCompetitionDates,
  repairFixtureSpacing
} from '../scheduler';
import { clubResultStreak, recordWorldEvent } from '../worldMemory';
import { runMonthlyAnalyticsAndValuationUpdate } from '../pressAndReportsEngine';
import type { Fixture } from '../../types/game';

function gapDays(a: string, b: string): number {
  return Math.abs(
    Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000)
  );
}

describe('v3.2.1 schedule spacing & realism', () => {
  it('keeps 38-round league dates >= 3 days apart from every cup/UEFA date and from each other', () => {
    const reserved = getReservedCompetitionDates(2026);
    const dates = getLeagueMatchDates(38, 2026);
    expect(dates).toHaveLength(38);
    for (let i = 1; i < dates.length; i++) {
      expect(gapDays(dates[i], dates[i - 1]), `${dates[i - 1]} vs ${dates[i]}`).toBeGreaterThanOrEqual(3);
    }
    for (const d of dates) {
      for (const r of reserved) {
        expect(gapDays(d, r), `league ${d} vs reserved ${r}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('keeps 46-round league dates >= 2 days apart from every cup/UEFA date without back-to-back days', () => {
    const reserved = getReservedCompetitionDates(2026);
    const dates = getLeagueMatchDates(46, 2026);
    expect(dates).toHaveLength(46);
    for (let i = 1; i < dates.length; i++) {
      expect(gapDays(dates[i], dates[i - 1])).toBeGreaterThanOrEqual(2);
    }
    for (const d of dates) {
      for (const r of reserved) {
        expect(gapDays(d, r), `league ${d} vs reserved ${r}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('repairs unplayed back-to-back league vs cup/UEFA clashes in existing saves', () => {
    const fixtures: Fixture[] = [
      {
        id: 'f_epl',
        competitionType: 'league',
        competitionId: 'premier_league',
        competitionName: 'EPL',
        round: 6,
        date: '2026-09-29',
        homeClubId: 'liverpool',
        awayClubId: 'tottenham',
        played: false
      },
      {
        id: 'f_ucl',
        competitionType: 'ucl',
        competitionId: 'ucl',
        competitionName: 'UCL MD2',
        round: 2,
        date: '2026-09-30',
        homeClubId: 'liverpool',
        awayClubId: 'union_sg',
        played: false
      }
    ];
    const moved = repairFixtureSpacing(fixtures, 2026, '2026-09-25');
    expect(moved).toBe(1);
    expect(gapDays(fixtures[0].date, fixtures[1].date)).toBeGreaterThanOrEqual(3);
    expect(fixtures[1].date).toBe('2026-09-30'); // UEFA date untouched
  });
});

describe('v3.2.1 friendly isolation from official streaks', () => {
  it('excludes preseason friendlies from clubResultStreak', () => {
    const state = createNewGameWorld('liverpool', 'Test');
    state.worldEvents = [];
    // 3 official league wins
    for (let i = 0; i < 3; i++) {
      recordWorldEvent(state, {
        type: 'match',
        clubIds: ['liverpool', `opp${i}`],
        summary: `official ${i}`,
        data: { forClubId: 'liverpool', resultFor: 'W', competitionType: 'league' }
      });
    }
    // 3 preseason friendlies (older, pushed at end to simulate chronology)
    for (let i = 0; i < 3; i++) {
      state.worldEvents.push({
        id: `fr_${i}`,
        date: `2026-07-2${i}`,
        season: 2026,
        type: 'match',
        clubIds: ['liverpool', `fopp${i}`],
        playerIds: [],
        summary: `friendly ${i}`,
        importance: 1,
        data: { forClubId: 'liverpool', resultFor: 'W', competitionType: 'friendly' },
        referencedCount: 0
      });
    }
    const streak = clubResultStreak(state, 'liverpool');
    expect(streak.kind).toBe('W');
    expect(streak.count).toBe(3);
  });
});

describe('v3.2.1 early-season valuation report copy', () => {
  it('never complains about "lacking appearances" on September 1 after only 3 matches', () => {
    const state = createNewGameWorld('liverpool', 'Test');
    state.currentDate = '2026-09-01';
    state.news = [];
    // Simulate 3 played league matches for Liverpool
    const liverpoolLeague = state.fixtures
      .filter(
        (f) =>
          f.competitionType === 'league' &&
          (f.homeClubId === 'liverpool' || f.awayClubId === 'liverpool')
      )
      .slice(0, 3);
    for (const f of liverpoolLeague) {
      f.played = true;
      f.homeGoals = 2;
      f.awayGoals = 0;
    }
    for (const p of Object.values(state.players)) {
      if (p.clubId === 'liverpool') {
        p.seasonStats.appearances = 2;
        p.seasonStats.ratingSum = 14;
        p.seasonStats.ratingCount = 2;
      }
    }
    runMonthlyAnalyticsAndValuationUpdate(state);
    const valNews = state.news.filter((n) => n.title.includes('身价') || n.title.includes('Valuation'));
    for (const n of valNews) {
      expect(n.body).not.toContain('缺少出场证明');
      expect((n.paragraphs ?? []).join(' ')).not.toContain('缺少出场证明');
    }
  });
});
