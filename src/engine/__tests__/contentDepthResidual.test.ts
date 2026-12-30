import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { buildPostMatchReaction, recordWorldEvent } from '../worldMemory';
import {
  generateDailyFMInboxNews,
  generateFollowedAndAmbientNews,
  runMonthlyAnalyticsAndValuationUpdate
} from '../pressAndReportsEngine';
import { evaluateBoardJobSecurity, updateAIClubManagers } from '../managerEngine';
import { seedRng } from '../rng';
import type { GameState } from '../../types/game';

/**
 * Residual shallow spots from wang's blind review: post-match voices,
 * rumours, scoring chart, league check, milestones, monthly/valuation
 * reports and sackings must carry why / stakes / history / next-step
 * layers gated on real data, with no raw hidden numbers leaking.
 */

function shapeTable(state: GameState, clubId = state.userClubId) {
  const leagueId = state.clubs[clubId].leagueId;
  Object.values(state.standings[leagueId]).forEach((row, i) => {
    row.played = 14;
    row.won = Math.max(0, 10 - Math.floor(i / 2));
    row.drawn = 2;
    row.lost = Math.max(0, 14 - row.won - row.drawn);
    row.points = 42 - i * 2;
    row.goalsFor = 30 - i;
    row.goalsAgainst = 10 + i;
    row.shotsOnTarget = 70;
    row.form = ['W', 'D', 'L', 'W', 'W'];
  });
  return leagueId;
}

function reaction(state: GameState) {
  return buildPostMatchReaction(state, {
    userClubName: state.clubs[state.userClubId].name,
    userClubShort: state.clubs[state.userClubId].shortName,
    oppShort: '对手',
    competitionName: '英超',
    userGoals: 0,
    oppGoals: 2,
    result: 'L',
    isFriendly: false,
    isDerby: false,
    isCup: false,
    mvpName: '某球员',
    mvpRating: 7.4,
    cleanSheet: false,
    lateWinner: false
  });
}

describe('post-match reaction voices', () => {
  it('board briefing talks objective distance and job pressure, not MVP', () => {
    const state = createNewGameWorld('brighton', 'Test Manager', undefined, 424242);
    shapeTable(state);
    state.clubs.brighton.boardWarningLevel = 2;
    // Two prior match events rotate the voice to the board.
    for (let i = 0; i < 2; i++) {
      recordWorldEvent(state, {
        type: 'match',
        clubIds: ['arsenal'],
        summary: 'other',
        data: { forClubId: 'arsenal', resultFor: 'W' }
      });
    }
    const r = reaction(state);
    expect(r.senderRole).toContain('董事会');
    expect(r.body).toContain('赛季目标');
    expect(r.body).toContain(state.clubs.brighton.boardObjective);
    expect(r.body).toContain('最后通牒');
    expect(r.body).toMatch(/第 \d+ 名/);
    expect(r.body).toContain('下一场对阵');
    expect(r.body).not.toContain('某球员');
    expect(r.body).not.toMatch(/信任度\s*\d|信心\s*\d+\s*%/);
  });

  it('fans and media voices differ in substance', () => {
    const fansState = createNewGameWorld('brighton', 'Test Manager');
    shapeTable(fansState);
    const fans = reaction(fansState);
    expect(fans.senderRole).toContain('球迷');
    expect(fans.body).toMatch(/看台|球迷/);

    const mediaState = createNewGameWorld('brighton', 'Test Manager');
    shapeTable(mediaState);
    recordWorldEvent(mediaState, {
      type: 'match',
      clubIds: ['arsenal'],
      summary: 'other',
      data: { forClubId: 'arsenal', resultFor: 'W' }
    });
    const media = reaction(mediaState);
    expect(media.senderRole).toContain('媒体');
    expect(media.body).toContain('近五场走势');
    expect(media.body).toMatch(/距(榜首|前四)|降级区|领跑/);
    expect(media.body).not.toBe(fans.body);
  });
});

describe('monthly analytics and valuation depth', () => {
  it('diagnoses attack/defence, dependency, outlook and valuation reasons', () => {
    const state = createNewGameWorld('brighton', 'Test Manager', undefined, 424242);
    state.currentDate = '2026-09-01';
    shapeTable(state);
    const squad = Object.values(state.players).filter(
      (p) => p.clubId === 'brighton' && !p.isYouth
    );
    squad.forEach((p, i) => {
      p.seasonStats.appearances = 10;
      p.seasonStats.goals = i === 0 ? 14 : 0;
      p.seasonStats.assists = i === 0 ? 4 : 1;
      p.seasonStats.ratingCount = 10;
      p.seasonStats.ratingSum = i === 0 ? 76 : 68;
    });
    // A valuable player on an expiring deal = contract-risk paragraph.
    squad[1].marketValue = 30_000_000;
    squad[1].contractEndSeason = state.season + 1;
    state.news = [];
    runMonthlyAnalyticsAndValuationUpdate(state);
    const monthly = state.news.find((n) => n.title.includes('月报'));
    expect(monthly).toBeTruthy();
    const text = [monthly!.body, ...(monthly!.paragraphs ?? [])].join('\n');
    expect(text).toContain('攻防诊断');
    expect(text).toMatch(/进球依赖度|进球分布/);
    expect(text).toContain('接下来赛程');
    expect(text).toContain('董事会定的目标');

    const valuation = state.news.find((n) => n.title.includes('身价评估'));
    expect(valuation).toBeTruthy();
    const vText = [valuation!.body, ...(valuation!.paragraphs ?? [])].join('\n');
    expect(vText).toContain('合同风险');
    expect(vText).toMatch(/产出|年龄曲线|合同|出场|评分/);
  });
});

describe('ambient story depth', () => {
  it('scoring chart is a race with margin, form and club stakes', () => {
    let found: string | null = null;
    for (let seed = 1; seed < 80 && !found; seed++) {
      const state = createNewGameWorld('brighton', 'Test Manager', undefined, 424242);
      shapeTable(state);
      const leagueClubs = new Set(state.leagues[state.clubs.brighton.leagueId].clubIds);
      const scorers = Object.values(state.players).filter(
        (p) => p.clubId && leagueClubs.has(p.clubId) && !p.isYouth
      );
      scorers.forEach((p, i) => {
        p.seasonStats.goals = i === 0 ? 15 : i === 1 ? 14 : Math.min(p.seasonStats.goals, 3);
        p.seasonStats.assists = 2;
        p.seasonStats.appearances = 14;
      });
      state.news = [];
      seedRng(seed * 7919);
      generateFollowedAndAmbientNews(state);
      const item = state.news.find((n) => n.title.includes('射手榜'));
      if (item) found = [item.body, ...(item.paragraphs ?? [])].join('\n');
    }
    expect(found).toBeTruthy();
    expect(found!).toMatch(/落后 1 球|一场球的差距/);
    expect(found!).toMatch(/包办|个人荣誉|下一场/);
  }, 120_000);

  it('rumour cites buyer need, seller stance and no formal bid', () => {
    let found: string | null = null;
    for (let seed = 1; seed < 120 && !found; seed++) {
      const state = createNewGameWorld('brighton', 'Test Manager', undefined, 424242);
      shapeTable(state);
      state.news = [];
      seedRng(seed * 104729);
      generateDailyFMInboxNews(state);
      const item = state.news.find((n) => n.category === 'rumour');
      if (item) found = [item.body, ...(item.paragraphs ?? [])].join('\n');
    }
    expect(found).toBeTruthy();
    expect(found!).toContain('没有正式报价');
    expect(found!).toMatch(/伤停|一线队|并不缺人/);
    expect(found!).toMatch(/合同|挂牌|定位|贱卖|主动权/);
  }, 120_000);

  it('league check and milestone carry stakes, run-in and next milestone', () => {
    let leagueText: string | null = null;
    for (let seed = 1; seed < 160 && !leagueText; seed++) {
      const state = createNewGameWorld('brighton', 'Test Manager', undefined, 424242);
      shapeTable(state);
      state.currentDate = '2026-10-16';
      state.news = [];
      seedRng(seed * 31);
      generateDailyFMInboxNews(state);
      const item = state.news.find((n) => n.title.includes('联赛风向标'));
      if (item) leagueText = [item.body, ...(item.paragraphs ?? [])].join('\n');
    }
    expect(leagueText).toBeTruthy();
    expect(leagueText!).toContain('董事会定的目标');
    expect(leagueText!).toMatch(/接下来 \d+ 轮联赛对手|魔鬼赛程|抢分的窗口|赛程难度/);

    let milestoneText: string | null = null;
    for (let seed = 1; seed < 160 && !milestoneText; seed++) {
      const state = createNewGameWorld('brighton', 'Test Manager', undefined, 424242);
      shapeTable(state);
      state.currentDate = '2026-10-20';
      const p = Object.values(state.players).find(
        (x) => x.clubId === 'brighton' && !x.isYouth
      )!;
      p.careerTotals = { appearances: 100, goals: 30, assists: 20, cleanSheets: 0, motmCount: 0, totwCount: 0, potmCount: 0, trophies: 0 };
      p.seasonStats.appearances = 12;
      p.careerHistory = [
        {
          season: state.season - 1,
          clubName: state.clubs.brighton.name,
          competitionName: '英超',
          appearances: 30,
          goals: 10,
          assists: 5,
          avgRating: 7.1,
          marketValue: p.marketValue
        }
      ];
      state.news = [];
      seedRng(seed * 17);
      generateDailyFMInboxNews(state);
      const item = state.news.find((n) => n.category === 'record');
      if (item) milestoneText = [item.body, ...(item.paragraphs ?? [])].join('\n');
    }
    expect(milestoneText).toBeTruthy();
    expect(milestoneText!).toContain('下一个里程碑是 200 场');
    expect(milestoneText!).toMatch(/效力|合同/);
  }, 120_000);
});

describe('sacking depth', () => {
  it('AI sacking narrates form, stakes and the vacant job', () => {
    let found: string | null = null;
    for (let seed = 1; seed < 120 && !found; seed++) {
      const state = createNewGameWorld('brighton', 'Test Manager', undefined, 424242);
      const club = Object.values(state.clubs).find(
        (c) => c.id !== 'brighton' && c.reputation >= 80 && c.aiManager
      )!;
      shapeTable(state, club.id);
      club.aiManager!.jobSecurity = 10;
      club.aiManager!.isVacant = false;
      // A losing run in real fixtures.
      state.fixtures
        .filter((f) => f.homeClubId === club.id || f.awayClubId === club.id)
        .slice(0, 6)
        .forEach((f) => {
          f.played = true;
          f.competitionType = 'league';
          if (f.homeClubId === club.id) { f.homeGoals = 0; f.awayGoals = 2; }
          else { f.homeGoals = 2; f.awayGoals = 0; }
        });
      state.news = [];
      seedRng(seed * 13);
      updateAIClubManagers(state);
      const item = state.news.find((n) => n.title.includes('解雇主帅'));
      if (item) found = [item.body, ...(item.paragraphs ?? [])].join('\n');
    }
    expect(found).toBeTruthy();
    expect(found!).toMatch(/近 \d+ 场联赛|不胜/);
    expect(found!).toMatch(/帅位|继任者|候选/);
  }, 120_000);

  it('user sacking has no raw confidence leak and cites objective + tenure', () => {
    const state = createNewGameWorld('brighton', 'Test Manager', undefined, 424242);
    shapeTable(state);
    state.clubs.brighton.boardConfidence = 12;
    state.manager.matchesManaged = 24;
    state.manager.wins = 6;
    state.news = [];
    evaluateBoardJobSecurity(state);
    const item = state.news.find((n) => n.title.includes('解雇声明'));
    expect(item).toBeTruthy();
    const text = [item!.subtitle ?? '', item!.body, ...(item!.paragraphs ?? [])].join('\n');
    expect(text).not.toMatch(/\d+\s*%/);
    expect(text).toContain('赛季目标');
    expect(text).toContain('共执教 24 场');
    expect(text).toMatch(/继任者|帅位已经空缺/);
  });
});
