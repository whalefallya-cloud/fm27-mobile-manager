/**
 * REQ-H1 推进节奏 — the single source of truth for "what needs a
 * decision today". Continue stops on these; the dashboard lists them;
 * pure information never blocks the calendar.
 */
import type { GameState } from '../types/game';

export type AgendaKind =
  | 'board'
  | 'matchday'
  | 'press'
  | 'offer'
  | 'loan'
  | 'job'
  | 'draw'
  | 'ceremony'
  | 'deadline'
  | 'staff_action';

export interface AgendaItem {
  kind: AgendaKind;
  count: number;
  /** Blocking items stop Continue; informational ones do not. */
  blocking: boolean;
}

export function pendingDecisions(state: GameState): AgendaItem[] {
  const items: AgendaItem[] = [];
  const add = (kind: AgendaKind, count: number, blocking = true) => {
    if (count > 0) items.push({ kind, count, blocking });
  };
  add('board', state.pendingBoardMeeting && !state.pendingBoardMeeting.attended ? 1 : 0);
  add(
    'matchday',
    state.fixtures.some(
      (f) =>
        f.date === state.currentDate &&
        !f.played &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    )
      ? 1
      : 0
  );
  add('press', (state.pendingPressConferences ?? []).filter((x) => !x.completed).length);
  add(
    'offer',
    state.transferOffers.filter(
      (o) => o.isIncomingToUser && (o.status === 'pending' || o.status === 'countered')
    ).length
  );
  add('loan', (state.pendingLoanDecisions ?? []).length);
  add('job', state.jobOffers.filter((j) => j.status === 'pending').length);
  add(
    'draw',
    (['ucl', 'uel', 'uecl'] as const).some(
      (id) =>
        state.european[id].pendingDrawPairs &&
        (state.european[id].pendingDrawPairs!.seededIds.includes(state.userClubId) ||
          state.european[id].pendingDrawPairs!.unseededIds.includes(state.userClubId))
    )
      ? 1
      : 0
  );
  add('ceremony', (state.pendingCeremonies ?? []).filter((c) => !c.congratulated).length, false);
  add(
    'deadline',
    state.deadlineDay &&
      (state.deadlineDay.promptPending ||
        (state.deadlineDay.participating && !state.deadlineDay.completed))
      ? 1
      : 0
  );
  add(
    'staff_action',
    state.news.filter(
      (n) => n.staffAction && n.staffAction.resolvedIndex === undefined
    ).length,
    false
  );
  return items;
}

export function hasBlockingDecision(state: GameState): boolean {
  return pendingDecisions(state).some((i) => i.blocking);
}
