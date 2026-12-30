import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { attendBoardMeeting, dedupeBoardMeetingNews } from '../boardAndCupDrawEngine';

/**
 * Regression: the opening inbox showed the season-start board meeting
 * twice on the same day — the invitation posted when the meeting was
 * triggered and the minutes posted when the manager attended. The
 * minutes (decision + objective + faction fallout) supersede the
 * invitation; nothing else may be intercepted.
 */
describe('board meeting news dedupe', () => {
  it('attending the season-start meeting leaves exactly one meeting news item (the minutes)', () => {
    const state = createNewGameWorld('brighton', 'Dedupe Manager');
    const session = state.pendingBoardMeeting;
    expect(session?.phase).toBe('season_start');

    const before = state.news.length;
    const invitations = state.news.filter((n) => n.title === session!.title);
    expect(invitations).toHaveLength(1);

    const res = attendBoardMeeting(state, session!.options[0].id);
    expect(res.ok).toBe(true);

    const meetingNews = state.news.filter((n) => n.title.includes(session!.title));
    expect(meetingNews).toHaveLength(1);
    expect(meetingNews[0].title).toMatch(/^(会议纪要：|Minutes: )/);
    // Minutes added, invitation removed: total unchanged, and unrelated
    // board news (e.g. the appointment announcement) survives.
    expect(state.news.length).toBe(before);
    expect(state.news.some((n) => n.category === 'board' && !n.title.includes(session!.title))).toBe(
      true
    );
  });

  it('dedupe helper only drops an invitation superseded by its minutes', () => {
    const news = [
      { title: '会议纪要：🏛️ 2026/27 季前董事会战略目标会议', category: 'board' },
      { title: '🏛️ 2026/27 季前董事会战略目标会议', category: 'board' },
      { title: '官宣上任：林教练 正式执掌 布莱顿 教鞭', category: 'board' },
      // Same title but not board category: not ours to intercept.
      { title: '🏛️ 2026/27 季前董事会战略目标会议', category: 'media' },
      // Invitation to a meeting not yet attended: no minutes, kept.
      { title: '🏛️ 2026/27 季中半程评估董事会', category: 'board' },
      { title: 'Minutes: 🏛️ 2026/27 Pre-Season Board Meeting', category: 'board' },
      { title: '🏛️ 2026/27 Pre-Season Board Meeting', category: 'board' }
    ];
    const out = dedupeBoardMeetingNews(news);
    expect(out.map((n) => n.title)).toEqual([
      '会议纪要：🏛️ 2026/27 季前董事会战略目标会议',
      '官宣上任：林教练 正式执掌 布莱顿 教鞭',
      '🏛️ 2026/27 季前董事会战略目标会议',
      '🏛️ 2026/27 季中半程评估董事会',
      'Minutes: 🏛️ 2026/27 Pre-Season Board Meeting'
    ]);
  });
});
