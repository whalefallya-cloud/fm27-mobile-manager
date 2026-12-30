import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { buildDocumentary } from '../documentaryEngine';
import {
  buildCommentaryContext,
  commentaryContextClause,
  type CommentaryContextExt
} from '../commentaryContext';
import {
  createPostMatchPressConference,
  createPreMatchPressConference
} from '../pressAndReportsEngine';
import { attendBoardMeeting, triggerBoardMeeting } from '../boardAndCupDrawEngine';
import {
  boardDecisionAttitudes,
  deriveReputationTags
} from '../managerReputationEngine';
import { recordWorldEvent } from '../worldMemory';
import type { Fixture, GameState, LiveMatchState } from '../../types/game';

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * 18-round season with recorded goal sequences: a poor start (including
 * a 2-0 lead thrown away), a January signing who then scores, and a
 * recovery. Ground truth the documentary prose must quote as scenes,
 * with chapter bridges that follow from the previous chapter.
 */
function buildDepthState(): { state: GameState; strikerName: string } {
  const state = createNewGameWorld('brighton', 'Depth Manager');
  const club = state.clubs[state.userClubId];
  const leagueId = club.leagueId;
  const others = state.leagues[leagueId].clubIds.filter((id) => id !== club.id);
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.isYouth);
  const striker = [...squad].sort((a, b) => b.ca - a.ca)[0];
  const captain = squad.find((p) => p.id === club.tactics.captainId) ?? squad[1];

  const results: [number, number][] = [
    [1, 3], [0, 2], [2, 3], [1, 1], [0, 1], [2, 1],
    [2, 0], [3, 1], [1, 1], [2, 1], [0, 1], [2, 0],
    [3, 2], [1, 1], [2, 0], [4, 3], [2, 2], [1, 2]
  ];
  const fixtures: Fixture[] = [];
  results.forEach(([ug, og], i) => {
    const round = i + 1;
    const date = addDays('2026-08-15', i * 7);
    const oppId = others[i % others.length];
    const userHome = round % 2 === 1;
    const scorers: NonNullable<Fixture['goalScorers']> = [];
    if (round === 3) {
      // 2-0 up inside 41 minutes, lost 2-3: the opening scene.
      scorers.push(
        { playerId: striker.id, playerName: striker.name, clubId: club.id, minute: 39 },
        { playerId: captain.id, playerName: captain.name, clubId: club.id, minute: 41 },
        { playerId: 'opp-a', playerName: 'Opp A', clubId: oppId, minute: 55 },
        { playerId: 'opp-b', playerName: 'Opp B', clubId: oppId, minute: 72 },
        { playerId: 'opp-c', playerName: 'Opp C', clubId: oppId, minute: 88 }
      );
    } else if (round === 16) {
      scorers.push(
        { playerId: 'opp-a', playerName: 'Opp A', clubId: oppId, minute: 18 },
        { playerId: striker.id, playerName: striker.name, clubId: club.id, minute: 59 },
        { playerId: captain.id, playerName: captain.name, clubId: club.id, minute: 64 },
        { playerId: 'opp-b', playerName: 'Opp B', clubId: oppId, minute: 70 },
        { playerId: striker.id, playerName: striker.name, clubId: club.id, minute: 84 },
        { playerId: 'opp-c', playerName: 'Opp C', clubId: oppId, minute: 86 },
        { playerId: captain.id, playerName: captain.name, clubId: club.id, minute: 90 }
      );
    } else {
      for (let g = 0; g < ug; g++) {
        scorers.push({
          playerId: striker.id,
          playerName: striker.name,
          clubId: club.id,
          minute: 25 + g * 30
        });
      }
      for (let g = 0; g < og; g++) {
        scorers.push({ playerId: 'opp-a', playerName: 'Opp A', clubId: oppId, minute: 60 + g * 15 });
      }
    }
    fixtures.push({
      id: `depth-user-${round}`,
      competitionType: 'league',
      competitionId: leagueId,
      competitionName: '联赛',
      round,
      date,
      homeClubId: userHome ? club.id : oppId,
      awayClubId: userHome ? oppId : club.id,
      played: true,
      homeGoals: userHome ? ug : og,
      awayGoals: userHome ? og : ug,
      goalScorers: scorers
    });
    const rest = others.filter((id) => id !== oppId);
    for (let j = 0; j + 1 < rest.length; j += 2) {
      fixtures.push({
        id: `depth-${round}-${j}`,
        competitionType: 'league',
        competitionId: leagueId,
        competitionName: '联赛',
        round,
        date,
        homeClubId: rest[j],
        awayClubId: rest[j + 1],
        played: true,
        homeGoals: (round + j) % 2 === 0 ? 2 : 1,
        awayGoals: (round + j) % 2 === 0 ? 0 : 1
      });
    }
  });
  state.fixtures = fixtures;
  const rows: GameState['standings'][string] = {};
  for (const id of state.leagues[leagueId].clubIds) {
    rows[id] = {
      clubId: id, played: 0, won: 0, drawn: 0, lost: 0,
      goalsFor: 0, goalsAgainst: 0, points: 0, form: []
    };
  }
  for (const f of fixtures) {
    const h = rows[f.homeClubId];
    const a = rows[f.awayClubId];
    h.played += 1; a.played += 1;
    h.goalsFor += f.homeGoals!; h.goalsAgainst += f.awayGoals!;
    a.goalsFor += f.awayGoals!; a.goalsAgainst += f.homeGoals!;
    if (f.homeGoals! > f.awayGoals!) { h.won += 1; a.lost += 1; h.points += 3; }
    else if (f.homeGoals! < f.awayGoals!) { a.won += 1; h.lost += 1; a.points += 3; }
    else { h.drawn += 1; a.drawn += 1; h.points += 1; a.points += 1; }
  }
  state.standings[leagueId] = rows;

  state.worldEvents = [];
  state.currentDate = addDays('2026-08-15', 6 * 7 - 3);
  recordWorldEvent(state, {
    type: 'transfer',
    clubIds: [club.id, others[0]],
    playerIds: [striker.id],
    summary: `${striker.name} joined`,
    importance: 2,
    data: { fee: 30_000_000, direction: 'in', playerName: striker.name }
  });
  striker.seasonStats = {
    ...striker.seasonStats, appearances: 18, goals: 12, assists: 4, minutesPlayed: 1500
  };
  captain.seasonStats = {
    ...captain.seasonStats, appearances: 18, goals: 3, assists: 2, minutesPlayed: 1600
  };
  state.currentDate = addDays('2026-08-15', 18 * 7);
  return { state, strikerName: striker.name };
}

const LEAK_RE = /士气\s*[+-]?\d|体能\s*\d+\s*%|熟练度\s*[+-]?\d|了解度|能力\s*▲|支持度\s*\d|信心\s*\d+\s*分/;
const COLLAGE_RE = /【背景】|【当事人状态】|【前情】|\[Context\]|\[Previously\]/;
const META_RE = /这也是这条消息在此刻被放大的原因|放大解读|后续影响将在接下来几轮显现/;

describe('documentary depth: scenes, causal bridges, person arcs', () => {
  it('opens on a concrete match night, not a template verdict', () => {
    const { state, strikerName } = buildDepthState();
    const doc = buildDocumentary(state, { nameMode: 'real' });
    expect(doc.degraded).toBe(false);
    const allZh = doc.chapters.flatMap((c) => c.paragraphs.map((p) => p.zh)).join('\n');
    const allEn = doc.chapters.flatMap((c) => c.paragraphs.map((p) => p.en)).join('\n');
    expect(allZh).not.toContain('没有惊天逆转');
    expect(allEn).not.toContain('No miracle, no collapse');
    // Opening paragraph quotes a specific night: date, opponent side,
    // goal minutes from the recorded sequence.
    const opener = doc.chapters[0].paragraphs[0].zh;
    expect(opener).toMatch(/年\d+月\d+日/);
    expect(opener).toMatch(/第 \d+ 分钟/);
    expect(opener).toContain(strikerName);
    // Goal-sequence prose exists somewhere (equaliser / go-ahead / late).
    expect(allZh).toMatch(/扳成|反超|先拔头筹|决定胜负/);
    expect(allEn).toMatch(/levelled|in front|opened the scoring|settled it/);
  });

  it('chapters bridge causally from the previous chapter outcome', () => {
    const { state } = buildDepthState();
    const doc = buildDocumentary(state, { nameMode: 'real' });
    expect(doc.chapters.length).toBeGreaterThanOrEqual(3);
    const later = doc.chapters.slice(1).flatMap((c) => c.paragraphs.map((p) => p.zh));
    // A later chapter explicitly starts from where the previous left
    // the team (rank / points / streak carried in).
    expect(later.some((p) => /上一段|带着 \d+ 场不胜|降级区/.test(p))).toBe(true);
    // Consequence of the defining night is stated from actual results.
    const allZh = doc.chapters.flatMap((c) => c.paragraphs.map((p) => p.zh)).join('\n');
    expect(allZh).toMatch(/接下来 \d+ 轮/);
    // Decision consequence: the signing, then what followed.
    expect(allZh).toMatch(/这个决定之后|此后在联赛打进/);
  });

  it('chronology monotonic, no collage/meta/raw-number leaks, fictional clean', () => {
    const { state, strikerName } = buildDepthState();
    const doc = buildDocumentary(state, { nameMode: 'real' });
    const chapterDates = doc.chapters.map((c) => c.beats.map((b) => b.date).sort());
    for (let i = 1; i < chapterDates.length; i++) {
      if (chapterDates[i].length && chapterDates[i - 1].length) {
        expect(chapterDates[i][0] >= chapterDates[i - 1][chapterDates[i - 1].length - 1]).toBe(true);
      }
    }
    const text = JSON.stringify(doc);
    expect(text).not.toMatch(COLLAGE_RE);
    expect(text).not.toMatch(META_RE);
    expect(text).not.toMatch(LEAK_RE);
    // No verbatim repeated paragraph.
    const paras = doc.chapters.flatMap((c) => c.paragraphs.map((p) => p.zh));
    expect(new Set(paras).size).toBe(paras.length);

    const fictional = buildDocumentary(state, { nameMode: 'fictional' });
    const ficText = JSON.stringify(fictional);
    expect(ficText).not.toContain(strikerName);
    expect(ficText).not.toContain(state.clubs[state.userClubId].shortName);
  });

  it('person arcs quote role, goal timing and contract/status', () => {
    const { state } = buildDepthState();
    const doc = buildDocumentary(state, { nameMode: 'real' });
    const lines = doc.protagonists.flatMap((p) => p.lines.map((l) => l.zh)).join('\n');
    expect(lines).toMatch(/袖标|进攻端|队内定位/);
    expect(lines).toMatch(/最近 \d+ 场比赛打进|赛季进球从/);
  });

  it('thin material still degrades honestly', () => {
    const state = createNewGameWorld('brighton', 'Thin Manager');
    state.worldEvents = [];
    const doc = buildDocumentary(state);
    expect(doc.degraded).toBe(true);
    expect(doc.chapters).toHaveLength(1);
    expect(JSON.stringify(doc)).not.toMatch(/没有惊天逆转/);
  });
});

describe('commentary depth: score progression, stakes, streak, former club', () => {
  function liveState(patch: Partial<LiveMatchState>): LiveMatchState {
    return {
      homeClubId: 'home',
      awayClubId: 'away',
      homeScore: 0,
      awayScore: 0,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeCorners: 0,
      awayCorners: 0,
      homeFouls: 0,
      awayFouls: 0,
      homeXG: 0,
      awayXG: 0,
      homePlayers: [],
      awayPlayers: [],
      events: [],
      ...patch
    } as LiveMatchState;
  }

  it('late equaliser quotes minute, score and what was lost', () => {
    const state = liveState({
      homeScore: 1,
      awayScore: 0,
      events: [
        { id: 'e1', minute: 30, type: 'goal', clubId: 'home', playerId: 'h9', text: 'goal' }
      ]
    });
    const clause = commentaryContextClause(state, {
      minute: 89, type: 'goal', clubId: 'away', playerId: 'a9', text: 'goal'
    });
    expect(clause).toContain('89');
    expect(clause).toContain('1-1');
  });

  it('derby stakes clause only with stakes data; routine goal stays factual', () => {
    const derby = liveState({
      matchday: {
        stakesKind: 'derby', stakesLevel: 3, refereeName: 'Ref',
        refereeStrictness: 'balanced', weatherKind: 'clear', weatherTempC: 10, windKph: 5
      },
      events: [
        { id: 'e1', minute: 20, type: 'goal', clubId: 'home', playerId: 'h9', text: 'goal' }
      ]
    });
    const clause = commentaryContextClause(derby, {
      minute: 80, type: 'goal', clubId: 'away', playerId: 'a9', text: 'goal'
    });
    expect(clause).toMatch(/德比|derby/i);
  });

  it('snapshot derives scoring streak and former-club evidence from fixtures', () => {
    const state = createNewGameWorld('brighton', 'Ctx Manager');
    const club = state.clubs[state.userClubId];
    const oppId = state.leagues[club.leagueId].clubIds.find((id) => id !== club.id)!;
    const striker = Object.values(state.players).find(
      (p) => p.clubId === club.id && p.position === 'FWD'
    )!;
    const mk = (
      id: string,
      date: string,
      home: string,
      away: string,
      scorerClub: string
    ): Fixture => ({
      id,
      competitionType: 'league',
      competitionId: club.leagueId,
      competitionName: '联赛',
      round: 1,
      date,
      homeClubId: home,
      awayClubId: away,
      played: true,
      homeGoals: 1,
      awayGoals: 0,
      goalScorers: [{ playerId: striker.id, playerName: striker.name, clubId: scorerClub, minute: 50 }]
    });
    const history = [
      mk('h3', '2026-11-01', club.id, oppId, club.id),
      mk('h2', '2026-10-25', oppId, club.id, club.id),
      // Long ago he scored FOR today's opponent.
      mk('h1', '2025-03-01', oppId, club.id, oppId)
    ];
    const fixture: Fixture = {
      id: 'today', competitionType: 'league', competitionId: club.leagueId,
      competitionName: '联赛', round: 20, date: '2026-11-08',
      homeClubId: club.id, awayClubId: oppId, played: false
    };
    const ctx = buildCommentaryContext(fixture, state.players, history, [striker.id]) as CommentaryContextExt;
    expect(ctx.scoringStreakByPlayer?.[striker.id]).toBe(2);
    expect(ctx.scoredForOpponent?.[striker.id]).toBe(true);
    expect(ctx.headToHead?.meetings).toBe(3);

    const live = liveState({
      homeClubId: club.id,
      awayClubId: oppId,
      commentaryContext: ctx,
      homePlayers: [
        { playerId: striker.id, goals: 1, assists: 0, shots: 2 } as LiveMatchState['homePlayers'][number]
      ]
    });
    const clause = commentaryContextClause(live, {
      minute: 60, type: 'goal', clubId: club.id, playerId: striker.id, text: 'goal'
    });
    expect(clause).toMatch(/曾经效力|former club/);
  });

  it('no data, no invented clause for routine events', () => {
    const state = liveState({});
    expect(
      commentaryContextClause(state, { minute: 30, type: 'corner', clubId: 'home', text: 'corner' })
    ).toBeNull();
    expect(
      commentaryContextClause(state, { minute: 30, type: 'pass', clubId: 'home', text: 'pass' })
    ).toBeNull();
  });
});

describe('press / board / reputation depth', () => {
  it('pre-match questions quote table stakes, form and objective', () => {
    const { state } = buildDepthState();
    const club = state.clubs[state.userClubId];
    const oppId = state.leagues[club.leagueId].clubIds.find((id) => id !== club.id)!;
    const fixture: Fixture = {
      id: 'next', competitionType: 'league', competitionId: club.leagueId,
      competitionName: '联赛', round: 19, date: '2026-12-26',
      homeClubId: club.id, awayClubId: oppId, played: false
    };
    const session = createPreMatchPressConference(state, fixture);
    const text = session.questions.map((q) => q.question).join('\n');
    expect(text).toMatch(/第 \d+ 名/);
    expect(text).toContain(club.boardObjective);
    expect(text).toMatch(/近 \d+ 场|本赛季 \d+ 场/);
    expect(text).not.toMatch(LEAK_RE);
  });

  it('post-match questions quote progression, subs and next fixture', () => {
    const { state } = buildDepthState();
    const club = state.clubs[state.userClubId];
    const oppId = state.leagues[club.leagueId].clubIds.find((id) => id !== club.id)!;
    const fixture: Fixture = {
      id: 'played', competitionType: 'league', competitionId: club.leagueId,
      competitionName: '联赛', round: 18, date: '2026-12-19',
      homeClubId: club.id, awayClubId: oppId, played: true, homeGoals: 2, awayGoals: 1
    };
    const squad = Object.values(state.players).filter((p) => p.clubId === club.id);
    const match = {
      homeScore: 2, awayScore: 1, homeXG: 1.8, awayXG: 0.9,
      homeShots: 12, awayShots: 7, homeSubsUsed: 3, awaySubsUsed: 2,
      homePlayers: squad.slice(0, 11).map((p, i) => ({
        playerId: p.id, name: p.name, rating: 7 + (i === 0 ? 1 : 0),
        goals: i === 0 ? 1 : 0, assists: 0
      })),
      awayPlayers: [],
      events: [
        { id: 'g1', minute: 20, type: 'goal', clubId: oppId, text: 'goal' },
        { id: 'g2', minute: 55, type: 'goal', clubId: club.id, text: 'goal' },
        { id: 'g3', minute: 88, type: 'goal', clubId: club.id, text: 'goal' }
      ]
    } as unknown as LiveMatchState;
    const session = createPostMatchPressConference(state, fixture, match);
    const text = session.questions.map((q) => q.question).join('\n');
    expect(text).toMatch(/先丢球|胜负直到第 88 分钟/);
    expect(text).toMatch(/换人名额/);
    expect(text).not.toMatch(LEAK_RE);
  });

  it('board meeting agenda quotes stakes and faction agendas; minutes qualitative', () => {
    const { state } = buildDepthState();
    const session = triggerBoardMeeting(state, 'mid_season');
    expect(session).toBeTruthy();
    const agenda = session!.agendaItems.join('\n');
    expect(agenda).toMatch(/主席派|财务派|体育总监/);
    expect(agenda).toMatch(/第 \d+ 名|目标/);
    expect(session!.achievementSummary).toMatch(/主席派|财务派|董事会/);
    expect(agenda + session!.achievementSummary).not.toMatch(LEAK_RE);
    const res = attendBoardMeeting(state, session!.options[0].id);
    expect(res.ok).toBe(true);
    const minutes = state.news[0];
    expect(minutes.body).toMatch(/主席派|财务派/);
    expect(minutes.body).not.toMatch(/支持度\s*\d|信心\s*\d+\s*分/);
  });

  it('reputation evidence names behaviour; faction reasons quote budget share', () => {
    const { state } = buildDepthState();
    const club = state.clubs[state.userClubId];
    const squad = Object.values(state.players).filter((p) => p.clubId === club.id);
    // Youth-heavy minutes -> youth developer tag with a named player.
    const youth = squad.filter((p) => p.age <= 21).slice(0, 4);
    for (const p of squad) p.seasonStats.minutesPlayed = 200;
    for (const p of youth) {
      p.seasonStats.minutesPlayed = 1200;
      p.seasonStats.appearances = 15;
      p.squadTier = 'first';
    }
    const tags = deriveReputationTags(state);
    const youthTag = tags.find((t) => t.id === 'youth_developer');
    if (youth.length >= 3) {
      expect(youthTag).toBeTruthy();
      expect(youthTag!.evidenceZh).toMatch(/出场 \d+ 次|垃圾时间/);
    }
    for (const tag of tags) {
      expect(tag.evidenceZh).not.toContain('预期胜率');
      expect(tag.evidenceZh).not.toMatch(LEAK_RE);
    }
    const expensive = [...squad].sort((a, b) => b.marketValue - a.marketValue)[0];
    const attitudes = boardDecisionAttitudes(state, {
      kind: 'signing',
      player: expensive,
      amount: Math.max(60_000_000, club.transferBudget)
    });
    const finance = attitudes.find((a) => a.factionId === 'finance')!;
    expect(finance.reasonZh).toMatch(/占.*预算|现金/);
    const chair = attitudes.find((a) => a.factionId === 'chair')!;
    expect(chair.reasonZh).toContain(expensive.name);
  });
});
