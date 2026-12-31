import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Player, PlayingTimeEntry, SquadStatus } from '../../types/game';
import {
  SQUAD_STATUSES,
  applySquadStatusChange,
  assignDerivedSquadStatuses,
  deriveSquadStatus,
  entryWeight,
  evaluatePlayingTime,
  normalizePlayerSquadStatus,
  proposeSquadStatusTalk,
  recordPlayingTime,
  squadStatusWageMultiplier,
  summarizePlayingTime
} from '../squadStatusEngine';

let seq = 0;
function makePlayer(partial: Partial<Player>): Player {
  seq += 1;
  return {
    id: `p${seq}`,
    name: `球员${seq}`,
    age: 26,
    ca: 130,
    pa: 135,
    clubId: 'club1',
    isYouth: false,
    squadTier: 'first',
    squadStatus: '轮换',
    morale: 80,
    injuryDays: 0,
    suspendedMatches: 0,
    transferListed: false,
    personality: {
      consistency: 12,
      importantMatches: 12,
      professionalism: 12,
      ambition: 12,
      loyalty: 12
    },
    playingTimeLog: [],
    playingTimeDiscontent: 0,
    recentMatchMinutes: [],
    ...partial
  } as Player;
}

function feed(player: Player, entries: PlayingTimeEntry[], evaluateEachWeek = true) {
  const events: string[] = [];
  entries.forEach((e, i) => {
    recordPlayingTime(player, e);
    player.recentMatchMinutes = [
      ...(player.recentMatchMinutes ?? []),
      e.minutes
    ].slice(-8);
    if (evaluateEachWeek) {
      const ev = evaluatePlayingTime(player, `2026-09-${String(1 + (i % 28)).padStart(2, '0')}`);
      if (ev) events.push(`${i + 1}:${ev.type}`);
    }
  });
  return events;
}

const repeat = (entry: PlayingTimeEntry, n: number) =>
  Array.from({ length: n }, () => ({ ...entry }));

describe('squad status derivation & legacy migration', () => {
  it('derives 7 tiers from CA relative to squad, age and PA', () => {
    const cas = [172, 168, 160, 156, 152, 148, 145, 142, 140, 138, 136, 133, 130, 128, 125, 122, 120, 117, 114, 112, 110, 108];
    const squad = cas.map((ca, i) =>
      makePlayer({ ca, pa: ca + 4, age: i >= 20 ? 20 : 27, ...(i >= 20 ? { pa: ca + 30 } : {}) })
    );
    assignDerivedSquadStatuses(squad);
    const counts = Object.fromEntries(
      SQUAD_STATUSES.map((st) => [st, squad.filter((p) => p.squadStatus === st).length])
    );
    expect(squad[0].squadStatus).toBe('明星球员');
    expect(counts['明星球员']).toBeGreaterThanOrEqual(1);
    expect(counts['明星球员']).toBeLessThanOrEqual(3);
    expect(counts['重要球员']).toBeGreaterThanOrEqual(2);
    expect(counts['常规首发']).toBeGreaterThanOrEqual(3);
    expect(counts['轮换']).toBeGreaterThanOrEqual(3);
    expect(squad[squad.length - 1].squadStatus).toBe('突破新星'); // 20yo, PA headroom
    const youth = makePlayer({ age: 17, ca: 80, pa: 150, isYouth: true, squadTier: 'u18' });
    expect(deriveSquadStatus(youth, squad)).toBe('青训');
  });

  it('normalizes legacy 4-tier saves and preserves manual choices', () => {
    const squad = [170, 160, 150, 140, 130, 120, 115, 110, 105, 100].map((ca) =>
      makePlayer({ ca, pa: ca + 3 })
    );
    const legacy = squad[1];
    (legacy as { squadStatus: string }).squadStatus = '核心主力';
    normalizePlayerSquadStatus(legacy, squad);
    expect(['明星球员', '重要球员', '常规首发']).toContain(legacy.squadStatus);

    const fringe = squad[8];
    (fringe as { squadStatus: string }).squadStatus = '替补球员';
    normalizePlayerSquadStatus(fringe, squad);
    expect(fringe.squadStatus).toBe('替补');

    const manual = makePlayer({ ca: 170, squadStatus: '替补', squadStatusSource: 'manual' });
    normalizePlayerSquadStatus(manual, squad);
    expect(manual.squadStatus).toBe('替补'); // manager's choice survives reload
  });
});

describe('playing-time expectations by status', () => {
  it('backup with occasional sub apps and bench spots never complains', () => {
    const backup = makePlayer({ squadStatus: '替补' });
    const pattern: PlayingTimeEntry[] = [
      { kind: 'sub', minutes: 20 },
      { kind: 'bench', minutes: 0 },
      { kind: 'bench', minutes: 0 },
      { kind: 'out', minutes: 0 }
    ];
    const events = feed(backup, Array.from({ length: 38 }, (_, i) => pattern[i % 4]));
    expect(events).toEqual([]);
    expect(backup.unhappiness).toBeUndefined();
    expect(backup.playingTimeDiscontent ?? 0).toBeLessThan(5);
  });

  it('backup frozen out all season still does not complain within a season', () => {
    const backup = makePlayer({ squadStatus: '替补' });
    const events = feed(backup, repeat({ kind: 'out', minutes: 0 }, 38));
    expect(events).toEqual([]);
    expect(backup.unhappiness).toBeUndefined();
  });

  it('rotation player who is always an unused sub is satisfied', () => {
    const rotation = makePlayer({ squadStatus: '轮换' });
    const events = feed(rotation, repeat({ kind: 'bench', minutes: 0 }, 38));
    expect(events).toEqual([]);
    expect(rotation.unhappiness).toBeUndefined();
  });

  it('breakthrough prospect counts sub appearances as growth minutes', () => {
    const prospect = makePlayer({ squadStatus: '突破新星', age: 19 });
    const pattern: PlayingTimeEntry[] = [
      { kind: 'sub', minutes: 25 },
      { kind: 'bench', minutes: 0 }
    ];
    const events = feed(prospect, Array.from({ length: 38 }, (_, i) => pattern[i % 2]));
    expect(events).toEqual([]);
    expect(summarizePlayingTime(prospect).starts).toBe(0);
    expect(prospect.unhappiness).toBeUndefined();
  });

  it('star benched long-term complains, then requests a transfer', () => {
    const star = makePlayer({ squadStatus: '明星球员', ca: 170 });
    const events = feed(star, repeat({ kind: 'bench', minutes: 0 }, 38));
    expect(events.some((e) => e.endsWith(':complaint'))).toBe(true);
    expect(events.some((e) => e.endsWith(':transfer_request'))).toBe(true);
    const complaintWeek = Number(events[0].split(':')[0]);
    expect(complaintWeek).toBeGreaterThan(6); // not after one or two benchings
    expect(complaintWeek).toBeLessThanOrEqual(14);
    expect(star.unhappiness?.severity).toBe(3);
    expect(star.transferListed).toBe(true);
    expect(star.morale).toBeLessThan(65);
  });

  it('star who starts regularly is content; brief benching is forgiven', () => {
    const star = makePlayer({ squadStatus: '明星球员', ca: 170 });
    const entries = [
      ...repeat({ kind: 'start', minutes: 90 }, 10),
      ...repeat({ kind: 'bench', minutes: 0 }, 3),
      ...repeat({ kind: 'start', minutes: 90 }, 10)
    ];
    const events = feed(star, entries);
    expect(events).toEqual([]);
    expect(star.unhappiness).toBeUndefined();
  });

  it('complaint resolves when minutes return', () => {
    const important = makePlayer({ squadStatus: '重要球员', ca: 158 });
    feed(important, repeat({ kind: 'out', minutes: 0 }, 16));
    expect(important.unhappiness).toBeDefined();
    const events = feed(important, repeat({ kind: 'start', minutes: 90 }, 16));
    expect(events.some((e) => e.endsWith(':resolved'))).toBe(true);
    expect(important.unhappiness).toBeUndefined();
  });
});

describe('manual status change reactions', () => {
  it('downgrading a promised star triggers agent call and morale hit', () => {
    const star = makePlayer({ squadStatus: '明星球员', ca: 170 });
    applySquadStatusChange(star, '明星球员', {
      date: '2026-08-01', source: 'contract', context: 'contract'
    });
    const moraleBefore = star.morale;
    const reaction = applySquadStatusChange(star, '轮换', {
      date: '2026-10-01', source: 'manual', context: 'manual'
    });
    expect(reaction.agentReaction).toBe('agent_call');
    expect(reaction.breaksPromise).toBe(true);
    expect(reaction.moraleDelta).toBeLessThan(-10);
    expect(star.morale).toBeLessThan(moraleBefore);
    expect(star.unhappiness?.kind).toBe('squad_status');
  });

  it('upgrade pleases the player and clears status unhappiness', () => {
    const rotation = makePlayer({ squadStatus: '轮换' });
    const reaction = applySquadStatusChange(rotation, '重要球员', {
      date: '2026-10-01', source: 'manual', context: 'manual'
    });
    expect(reaction.agentReaction).toBe('pleased');
    expect(reaction.moraleDelta).toBeGreaterThan(0);
  });

  it('negotiation wage multiplier prices a low offered role', () => {
    expect(squadStatusWageMultiplier('替补', '明星球员')).toBeGreaterThan(1.2);
    expect(squadStatusWageMultiplier('明星球员', '轮换')).toBeLessThan(1);
    expect(squadStatusWageMultiplier('轮换', '轮换')).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// One-team, one-season audit simulation -> /tmp/squad-status-audit.txt
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STATUS_BONUS: Record<SquadStatus, number> = {
  明星球员: 18, 重要球员: 12, 常规首发: 8, 轮换: 3, 替补: 0, 突破新星: 2, 青训: -4
};

function buildAuditSquad(): Player[] {
  const plan: [SquadStatus, number, number][] = [
    ['明星球员', 2, 168], ['重要球员', 4, 156], ['常规首发', 6, 146],
    ['轮换', 6, 134], ['替补', 4, 122], ['突破新星', 2, 118], ['青训', 1, 104]
  ];
  const squad: Player[] = [];
  for (const [status, n, baseCa] of plan) {
    for (let i = 0; i < n; i++) {
      squad.push(
        makePlayer({
          squadStatus: status,
          ca: baseCa - i * 2,
          pa: baseCa + (status === '突破新星' || status === '青训' ? 34 : 4),
          age: status === '突破新星' ? 19 : status === '青训' ? 17 : 24 + i
        })
      );
    }
  }
  return squad;
}

function simulateSeason(squad: Player[], seed: number, frozenStar = false) {
  const rand = mulberry32(seed);
  const complaints = new Map<string, number>();
  const transferRequests = new Map<string, number>();
  for (let matchday = 1; matchday <= 38; matchday++) {
    const available = squad.filter(
      (p) => !(frozenStar && p.squadStatus === '明星球员' && p === squad[0])
    );
    const scored = available
      .map((p) => ({
        p,
        score: p.ca + STATUS_BONUS[p.squadStatus] + rand() * 16
      }))
      .sort((a, b) => b.score - a.score);
    const xi = scored.slice(0, 11).map((x) => x.p);
    const bench = scored.slice(11, 20).map((x) => x.p);
    // 5 subs used, favouring rotation / breakthrough / backup for minutes
    const subPool = [...bench].sort(
      (a, b) =>
        STATUS_BONUS[a.squadStatus] - STATUS_BONUS[b.squadStatus] + (rand() - 0.5) * 10
    );
    const usedSubs = new Set(subPool.slice(0, 5).map((p) => p.id));
    for (const p of squad) {
      const entry: PlayingTimeEntry = xi.includes(p)
        ? { kind: 'start', minutes: 90 }
        : usedSubs.has(p.id)
          ? { kind: 'sub', minutes: 25 }
          : bench.includes(p)
            ? { kind: 'bench', minutes: 0 }
            : { kind: 'out', minutes: 0 };
      recordPlayingTime(p, entry);
      p.recentMatchMinutes = [...(p.recentMatchMinutes ?? []), entry.minutes].slice(-8);
      const ev = evaluatePlayingTime(p, `2026-${String(8 + Math.floor(matchday / 4)).padStart(2, '0')}-15`);
      if (ev?.type === 'complaint' || ev?.type === 'escalation') {
        complaints.set(p.id, (complaints.get(p.id) ?? 0) + 1);
      }
      if (ev?.type === 'transfer_request') {
        transferRequests.set(p.id, (transferRequests.get(p.id) ?? 0) + 1);
      }
    }
  }
  return { complaints, transferRequests };
}

function seasonShare(p: Player): number {
  const log = p.playingTimeLog ?? [];
  if (!log.length) return 0;
  return log.reduce((s, e) => s + entryWeight(p.squadStatus, e), 0) / log.length;
}

describe('season audit simulation', () => {
  it('one team, one season: backups do not complain, frozen star does', () => {
    const squad = buildAuditSquad();
    const { complaints, transferRequests } = simulateSeason(squad, 20261229);

    const frozenSquad = buildAuditSquad();
    const frozen = simulateSeason(frozenSquad, 20261229, true);
    const frozenStar = frozenSquad[0];

    const lines: string[] = [];
    lines.push('=== Squad Status Audit: one team, 38 matchdays (seeded selection model) ===');
    lines.push('Selection: XI/bench by CA + status bonus + noise; 5 subs favour fringe players.');
    lines.push('Weekly evaluatePlayingTime after every matchday. Morale starts at 80.');
    lines.push('');
    lines.push('status | n | avg weighted involvement | avg start% | avg app% | avg morale | avg discontent | complaints | transfer req | unhappy at end');
    for (const status of SQUAD_STATUSES) {
      const group = squad.filter((p) => p.squadStatus === status);
      if (!group.length) continue;
      const avg = (f: (p: Player) => number) =>
        group.reduce((s, p) => s + f(p), 0) / group.length;
      const pct = (v: number) => `${Math.round(v * 100)}%`;
      lines.push(
        [
          status,
          group.length,
          pct(avg(seasonShare)),
          pct(avg((p) => (p.playingTimeLog ?? []).filter((e) => e.kind === 'start').length / 38)),
          pct(avg((p) => (p.playingTimeLog ?? []).filter((e) => e.kind === 'start' || e.kind === 'sub').length / 38)),
          avg((p) => p.morale).toFixed(1),
          avg((p) => p.playingTimeDiscontent ?? 0).toFixed(1),
          group.reduce((s, p) => s + (complaints.get(p.id) ?? 0), 0),
          group.reduce((s, p) => s + (transferRequests.get(p.id) ?? 0), 0),
          group.filter((p) => p.unhappiness).length
        ].join(' | ')
      );
    }
    lines.push('');
    lines.push('--- Frozen-star scenario (best star never in matchday squad) ---');
    lines.push(
      `star involvement ${Math.round(seasonShare(frozenStar) * 100)}% | morale ${frozenStar.morale} | discontent ${Math.round(frozenStar.playingTimeDiscontent ?? 0)} | complaints ${frozen.complaints.get(frozenStar.id) ?? 0} | transfer requests ${frozen.transferRequests.get(frozenStar.id) ?? 0} | severity ${frozenStar.unhappiness?.severity ?? 0} | transferListed ${frozenStar.transferListed}`
    );
    const frozenBackups = frozenSquad.filter((p) => p.squadStatus === '替补');
    lines.push(
      `backups in same scenario: complaints ${frozenBackups.reduce((s, p) => s + (frozen.complaints.get(p.id) ?? 0), 0)} | unhappy ${frozenBackups.filter((p) => p.unhappiness).length}/${frozenBackups.length}`
    );
    writeFileSync('/tmp/squad-status-audit.txt', lines.join('\n') + '\n');

    const backups = squad.filter((p) => p.squadStatus === '替补');
    expect(backups.every((p) => !p.unhappiness)).toBe(true);
    expect(backups.reduce((s, p) => s + (complaints.get(p.id) ?? 0), 0)).toBe(0);
    const prospects = squad.filter((p) => p.squadStatus === '突破新星');
    expect(prospects.every((p) => !p.unhappiness)).toBe(true);
    expect(squad.reduce((s, p) => s + (transferRequests.get(p.id) ?? 0), 0)).toBe(0);
    // Frozen star escalates all the way; backups around him stay calm.
    expect(frozenStar.unhappiness?.severity).toBe(3);
    expect(frozenStar.transferListed).toBe(true);
    expect(frozenBackups.every((p) => !p.unhappiness)).toBe(true);
  });
});

describe('role talk negotiation (wang 2026-12-31)', () => {
  it('upgrade is always accepted', () => {
    const p = makePlayer({ squadStatus: '轮换' });
    const r = proposeSquadStatusTalk(p, '重要球员', { roll: 0.99 });
    expect(r.accepted).toBe(true);
    expect(r.acceptanceChance).toBe(1);
  });

  it('small downgrade can be accepted, refusal keeps role untouched', () => {
    const p = makePlayer({ squadStatus: '常规首发', ca: 130 });
    const yes = proposeSquadStatusTalk(p, '轮换', { roll: 0.01 });
    expect(yes.accepted).toBe(true);
    const no = proposeSquadStatusTalk(p, '轮换', { roll: 0.99 });
    expect(no.accepted).toBe(false);
    expect(p.squadStatus).toBe('常规首发');
  });

  it('star demoted to backup almost always refuses, promise makes it harder', () => {
    const p = makePlayer({ squadStatus: '明星球员', ca: 175, pa: 178 });
    const plain = proposeSquadStatusTalk(p, '替补', { roll: 0.5 });
    expect(plain.accepted).toBe(false);
    expect(plain.acceptanceChance).toBeLessThan(0.1);
    p.squadStatusPromise = { status: '明星球员', source: 'contract', sinceDate: '2026-07-01' };
    const promised = proposeSquadStatusTalk(p, '重要球员', { roll: 0.5 });
    expect(promised.breaksPromise).toBe(true);
    expect(promised.acceptanceChance).toBeLessThan(
      proposeSquadStatusTalk(makePlayer({ squadStatus: '明星球员', ca: 175, pa: 178 }), '重要球员', { roll: 0.5 }).acceptanceChance
    );
  });

  it('signing/renewal promise applies status and resets minutes judgement', () => {
    const p = makePlayer({ squadStatus: '轮换', playingTimeDiscontent: 40 });
    recordPlayingTime(p, { kind: 'out', minutes: 0 });
    const r = applySquadStatusChange(p, '重要球员', {
      date: '2026-08-02', source: 'contract', context: 'contract'
    });
    expect(r.rankDelta).toBeGreaterThan(0);
    expect(p.squadStatus).toBe('重要球员');
    expect(p.squadStatusPromise?.status).toBe('重要球员');
    expect(p.playingTimeLog).toEqual([]);
    expect(p.playingTimeDiscontent).toBe(0);
    // Offering below expected role raises wage demand; above lowers it.
    expect(squadStatusWageMultiplier('替补', '重要球员')).toBeGreaterThan(1);
    expect(squadStatusWageMultiplier('明星球员', '轮换')).toBeLessThan(1);
  });
});
