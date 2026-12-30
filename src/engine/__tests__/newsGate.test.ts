import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createNewGameWorld } from '../../data/worldGenerator';
import { advanceDay } from '../seasonEngine';
import {
  actionableUnreadCount,
  buildNewsContextParagraphs,
  mediaVoiceFor,
  NEWS_COOLDOWN_RULES,
  newsTier,
  pushTemplatedNews
} from '../worldMemory';
import type { NewsItem } from '../../types/game';

function makeNews(
  state: ReturnType<typeof createNewGameWorld>,
  patch: Partial<NewsItem>
): NewsItem {
  return {
    id: `n_${Math.random().toString(36).slice(2)}`,
    date: state.currentDate,
    season: state.season,
    title: 'Template title',
    senderName: 'Desk',
    senderRole: 'Reporter',
    body: 'Template body',
    category: 'rumour',
    read: false,
    ...patch
  };
}

describe('news gate: valuable stories are never folded', () => {
  it('rumours, done deals, loans, awards and injuries stay visible even when not about the user club', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    for (const category of ['rumour', 'transfer', 'loan', 'award', 'injury', 'youth'] as const) {
      const item = makeNews(state, {
        category,
        relatedClubIds: ['arsenal', 'chelsea'],
        // Older builds stamped these 'background'; the stamp must not bury them.
        tier: 'background'
      });
      expect(newsTier(item, state.userClubId), category).toBe('notable');
    }
    expect(newsTier(makeNews(state, { category: 'board' }), state.userClubId)).toBe('must');
  });

  it('a pending staff decision is must-read even if stamped background', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const item = makeNews(state, {
      category: 'staff',
      tier: 'background',
      staffAction: {
        taskType: 'dof_transfer_target',
        options: [{ id: 'delegate', label: 'Delegate', kind: 'delegate', summaryHint: 'x' }]
      }
    });
    expect(newsTier(item, state.userClubId)).toBe('must');
  });

  it('only repetitive low-value templating folds into the digest', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    expect(newsTier(makeNews(state, { category: 'training' }))).toBe('background');
    expect(
      newsTier(makeNews(state, { category: 'scouting', dedupKey: 'scout-track:p1' }))
    ).toBe('background');
    expect(
      newsTier(makeNews(state, { category: 'analytics', dedupKey: 'analyst:fx1' }))
    ).toBe('background');
    // Opponent dossier and league analytics are not digest filler.
    expect(
      newsTier(makeNews(state, { category: 'scouting', relatedFixtureId: 'fx1' }))
    ).toBe('notable');
    expect(newsTier(makeNews(state, { category: 'analytics' }))).toBe('notable');
  });

  it('agent pitches: same player cools 7d, different player never blocked', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.news = [];
    const pitch = (playerId: string) =>
      makeNews(state, {
        category: 'transfer',
        title: `Agent pitch ${playerId}`,
        body: `Pitch body ${playerId}`,
        dedupKey: `agent-pitch:${playerId}`
      });
    expect(pushTemplatedNews(state, pitch('p1'))).toBe(true);
    // Same template, different player, two days later -> allowed now
    // (cross-subject family cooldown abolished).
    state.currentDate = '2026-07-17';
    expect(pushTemplatedNews(state, pitch('p2'))).toBe(true);
    // Same player re-pitched inside the window -> suppressed.
    expect(pushTemplatedNews(state, { ...pitch('p1'), id: 'n_rep', body: 'Pitch body p1 again' })).toBe(false);
    // After the same-subject window the pitch lands again.
    state.currentDate = '2026-07-23';
    expect(pushTemplatedNews(state, { ...pitch('p1'), id: 'n_rep2', body: 'Pitch body p1 later' })).toBe(true);
    // Stamps are normalized: a transfer pitch is stored as notable.
    expect(state.news[0].tier).toBe('notable');
  });
});

describe('news content: relevant facts only, no collage', () => {
  it('context paragraphs cite only facts that bear on the story', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const player = Object.values(state.players).find((p) => p.clubId === 'arsenal')!;
    state.globalTransfers = [
      {
        id: 'gtr_prev',
        date: '2026-07-01',
        season: state.season,
        windowLabel: 'summer',
        playerId: player.id,
        playerName: player.name,
        age: player.age,
        posLabel: 'MID',
        ca: player.ca,
        fromClubId: 'chelsea',
        fromClubName: '切尔西',
        toClubId: 'arsenal',
        toClubName: '阿森纳',
        leagueId: 'premier_league',
        leagueName: '英超',
        fee: 42_000_000,
        kind: 'transfer',
        storyHeadline: ''
      }
    ];
    const item = makeNews(state, {
      category: 'rumour',
      relatedClubIds: ['arsenal', 'chelsea'],
      relatedPlayerIds: [player.id]
    });
    const zh = buildNewsContextParagraphs(state, item, 'zh').join('\n');
    const en = buildNewsContextParagraphs(state, item, 'en').join('\n');
    // Editorial rule: only directly relevant facts (the player's own
    // previous move), no collage markers, no meta narration, and no
    // standings/streak padding on a transfer story.
    expect(zh).toContain(player.name);
    expect(zh).toContain('€4200万');
    expect(en).toContain('previous move');
    for (const text of [zh, en]) {
      expect(text).not.toContain('【');
      expect(text).not.toContain('[Context]');
      expect(text).not.toContain('[Previously]');
      expect(text).not.toContain('被放大');
      expect(text).not.toContain('why this story matters');
      expect(text).not.toContain('联赛第');
      expect(text).not.toContain('连胜');
    }
    // A board item gets no glued-on context at all: short brief stands.
    const boardItem = makeNews(state, {
      category: 'board',
      relatedClubIds: ['arsenal'],
      relatedPlayerIds: [player.id]
    });
    expect(buildNewsContextParagraphs(state, boardItem, 'zh')).toEqual([]);
    // Voice rotation is deterministic per story.
    expect(mediaVoiceFor('rumour:x:y').kind).toBe(mediaVoiceFor('rumour:x:y').kind);
    expect(['tabloid', 'broadsheet', 'fan_media']).toContain(mediaVoiceFor('a').kind);
  });
});

describe('news audit: six weeks of inbox flow', () => {
  it('pushes valuable categories to the visible layer and writes /tmp/news-audit.txt', () => {
    const state = createNewGameWorld('brighton', 'Audit');
    const startIds = new Set(state.news.map((n) => n.id));
    const startDate = state.currentDate;
    for (let i = 0; i < 42; i++) advanceDay(state);
    const fresh = state.news.filter((n) => !startIds.has(n.id));
    const visible = fresh.filter((n) => newsTier(n, state.userClubId) !== 'background');
    const background = fresh.filter((n) => newsTier(n, state.userClubId) === 'background');

    // Every rumour / done deal / injury / board item generated is visible.
    for (const cat of ['rumour', 'transfer', 'loan', 'injury', 'board', 'award'] as const) {
      const items = fresh.filter((n) => n.category === cat);
      expect(items.every((n) => newsTier(n, state.userClubId) !== 'background'), cat).toBe(true);
    }
    // The visible layer is now the majority (was 22/82 = 27% before the fix),
    // while repetitive templating still folds.
    expect(visible.length).toBeGreaterThan(background.length);
    expect(background.length).toBeGreaterThan(0);
    // Badge count is exactly the visible layer's unread count.
    const visibleUnread = state.news.filter(
      (n) => !n.read && newsTier(n, state.userClubId) !== 'background'
    ).length;
    expect(actionableUnreadCount(state)).toBe(visibleUnread);

    const byCat = new Map<string, { total: number; visible: number; background: number }>();
    for (const n of fresh) {
      const row = byCat.get(n.category) ?? { total: 0, visible: 0, background: 0 };
      row.total++;
      if (newsTier(n, state.userClubId) === 'background') row.background++;
      else row.visible++;
      byCat.set(n.category, row);
    }
    const lines: string[] = [
      `range ${startDate} -> ${state.currentDate} (42 days)`,
      `fresh=${fresh.length} visible(must+notable)=${visible.length} background=${background.length}`,
      `badge/actionableUnread=${actionableUnreadCount(state)} visibleUnread=${visibleUnread}`,
      'category distribution (total/visible/background):',
      ...[...byCat.entries()]
        .sort((a, b) => b[1].total - a[1].total)
        .map(([k, v]) => `  ${k}: ${v.total}/${v.visible}/${v.background}`)
    ];
    // Ten full-text samples, spread across categories.
    const samples: NewsItem[] = [];
    const seenCats = new Set<string>();
    for (const n of visible) {
      if (samples.length >= 10) break;
      if (seenCats.has(n.category) && samples.length < 6) continue;
      seenCats.add(n.category);
      samples.push(n);
    }
    lines.push('', `--- ${samples.length} full-text samples ---`);
    samples.forEach((n, i) => {
      lines.push(
        '',
        `[${i + 1}] [${n.date}] [${n.category}/${newsTier(n, state.userClubId)}] ${n.title}`,
        `导语: ${n.subtitle ?? '(无)'}`,
        `署名: ${n.senderName} · ${n.senderRole}`,
        `正文: ${n.body}`,
        ...(n.paragraphs?.length
          ? n.paragraphs.map((p) => `段落: ${p}`)
          : buildNewsContextParagraphs(state, n, 'zh').map((p) => `段落(上下文): ${p}`))
      );
    });
    writeFileSync(process.env.NEWS_AUDIT_OUT ?? '/tmp/news-audit.txt', lines.join('\n'));
  }, 180_000);
});

describe('news cooldown audit: six weeks under value/subject rules', () => {
  it('writes /tmp/news-cooldown-audit.txt with baseline comparison', () => {
    const state = createNewGameWorld('brighton', 'Audit');
    const startIds = new Set(state.news.map((n) => n.id));
    const startDate = state.currentDate;
    for (let i = 0; i < 42; i++) advanceDay(state);
    const fresh = state.news.filter((n) => !startIds.has(n.id));
    const visible = fresh.filter((n) => newsTier(n, state.userClubId) !== 'background');
    const background = fresh.filter((n) => newsTier(n, state.userClubId) === 'background');

    // Invariants of the new rules over the whole run:
    // - no verbatim title+body repeats;
    const verbatim = fresh.map((n) => `${n.title}|${n.body}`);
    expect(new Set(verbatim).size).toBe(verbatim.length);
    // - routine same-subject repeats respect their window (different
    //   subjects in the same family are unrestricted and do occur);
    for (const family of ['training-standout', 'scout-track', 'agent-pitch']) {
      const byKey = new Map<string, string[]>();
      for (const n of fresh) {
        if (!n.dedupKey?.startsWith(`${family}:`)) continue;
        const arr = byKey.get(n.dedupKey) ?? [];
        arr.push(n.date);
        byKey.set(n.dedupKey, arr);
      }
      for (const dates of byKey.values()) {
        const sorted = [...dates].sort();
        for (let i = 1; i < sorted.length; i++) {
          const gap =
            (Date.parse(sorted[i]) - Date.parse(sorted[i - 1])) / 86_400_000;
          expect(gap, `${family} same-subject gap`).toBeGreaterThan(
            NEWS_COOLDOWN_RULES[family].sameSubjectDays
          );
        }
      }
    }
    // - visible layer remains the majority; background still folds.
    expect(visible.length).toBeGreaterThan(background.length);

    const byCat = new Map<string, { total: number; visible: number; background: number }>();
    const byFamily = new Map<string, number>();
    for (const n of fresh) {
      const row = byCat.get(n.category) ?? { total: 0, visible: 0, background: 0 };
      row.total++;
      if (newsTier(n, state.userClubId) === 'background') row.background++;
      else row.visible++;
      byCat.set(n.category, row);
      const fam = n.dedupKey?.split(':')[0] ?? '(no dedupKey)';
      byFamily.set(fam, (byFamily.get(fam) ?? 0) + 1);
    }
    const pct = (a: number, b: number) => (b === 0 ? '0%' : `${Math.round((a / b) * 100)}%`);
    const lines: string[] = [
      '=== News cooldown audit (value/subject rules) ===',
      `range ${startDate} -> ${state.currentDate} (42 days, Brighton)`,
      '',
      '--- 42-day push statistics vs baselines (RNG varies per run) ---',
      'baseline pre-news-fix : fresh=82 visible=22 (27%) background=60',
      'baseline news-fix     : fresh=65 visible=56 (86%) background=9',
      `this run (cooldown)   : fresh=${fresh.length} visible=${visible.length} (${pct(visible.length, fresh.length)}) background=${background.length}`,
      `badge/actionableUnread=${actionableUnreadCount(state)}`,
      '',
      'category distribution (total/visible/background):',
      ...[...byCat.entries()]
        .sort((a, b) => b[1].total - a[1].total)
        .map(([k, v]) => `  ${k}: ${v.total}/${v.visible}/${v.background}`),
      '',
      'dedup family distribution (fresh items):',
      ...[...byFamily.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `  ${k}: ${v}`),
      '',
      '--- cooldown rule table (NEWS_COOLDOWN_RULES) ---',
      'verbatim title+body repeat (same season): always suppress',
      'different subject / different template: never blocked by cooldown',
      'important (breaking, board, deadline, europe_draw): zero cooldown',
      'same subject + unresolved staff/press decision: suppress duplicate',
      ...Object.entries(NEWS_COOLDOWN_RULES).map(
        ([fam, r]) =>
          `  ${fam}: value=${r.value} sameSubjectDays=${r.sameSubjectDays}${r.identity ? ' identity(per-event key)' : ''}`
      ),
      '  (unknown keyed family): sameSubjectDays=3',
      '  numeric-change bypass families: rumour, golden-boot, followed-player',
      'generation pacing (not cooldown): rumour/training probabilities,',
      '  staff editorial slots (scout 6d, routine physio 5d, routine DoF 7d;',
      '  injured physio + contract renewal bypass), routine AI-deal cap',
      '  ~3/week with headline/followed exemption (ledger always records).'
    ];
    writeFileSync(
      process.env.NEWS_COOLDOWN_AUDIT_OUT ?? '/tmp/news-cooldown-audit.txt',
      lines.join('\n')
    );
  }, 180_000);
});
