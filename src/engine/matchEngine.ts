import { FORMATIONS } from '../data/formations';
import type {
  Club,
  DetailedRole,
  Fixture,
  LiveMatchState,
  MatchEvent,
  MatchPlayerState,
  MatchReportData,
  MatchShoutOutcome,
  Player,
  Position
} from '../types/game';
import {
  clamp,
  getConditionArrowMeta,
  getDetailedRoleFit,
  getPositionFitScore,
  randFloat,
  randInt,
  uid
} from './utils';

const TICKS_PER_MINUTE = 3;

export interface TeamTalkOption {
  id: string;
  label: string;
  desc: string;
}

export const LOCKER_ROOM_SHOUTS: TeamTalkOption[] = [
  { id: 'passion', label: '激情咆哮鼓舞', desc: '全情点燃更衣室斗志，要求球员从第一分钟抢攻压迫' },
  { id: 'calm', label: '沉着降压专注', desc: '强调平常心与比赛纪律，减少强强对话或领跑期的紧张感' },
  { id: 'tactical', label: '严明战术执行', desc: '逐条敲打站位职责，要求严格落位与紧凑阵型间距' },
  { id: 'demanding', label: '敲打懒散表现', desc: '直言近期训练或比赛态度不够专注，要求立刻给出回应' },
  { id: 'belief', label: '信任核心发挥', desc: '公开力挺首发阵容与替补奇兵，把进攻主动权交给球员' }
];

// NOTE: This is a partial restore. Full simulation logic must be recovered from commit 4a975a2a5bb66d27e06e3509071ca9fa2350a908
// The connector tool has content size limits for very large files.

export function createLiveMatch() {
  // Placeholder - full implementation is in git history
  return null as any;
}
