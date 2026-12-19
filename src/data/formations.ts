import type { DetailedRole, FormationId, Position } from '../types/game';

export interface FormationSlot {
  index: number;
  label: string;
  role: Position;
  detailedRole: DetailedRole;
  /** Normalized horizontal position (0 = own goal line, 100 = opponent goal line) */
  x: number;
  /** Normalized vertical position (0 = top touchline, 68 = bottom touchline) */
  y: number;
}

export const FORMATIONS: Record<FormationId, FormationSlot[]> = {
  '4-3-3': [
    { index: 0, label: 'GK', role: 'GK', detailedRole: 'GK', x: 7, y: 34 },
    { index: 1, label: 'LB', role: 'DEF', detailedRole: 'LB', x: 25, y: 11 },
    { index: 2, label: 'LCB', role: 'DEF', detailedRole: 'CB', x: 22, y: 26 },
    { index: 3, label: 'RCB', role: 'DEF', detailedRole: 'CB', x: 22, y: 42 },
    { index: 4, label: 'RB', role: 'DEF', detailedRole: 'RB', x: 25, y: 57 },
    { index: 5, label: 'DM', role: 'MID', detailedRole: 'DM', x: 42, y: 34 },
    { index: 6, label: 'LCM', role: 'MID', detailedRole: 'CM', x: 54, y: 19 },
    { index: 7, label: 'RCM', role: 'MID', detailedRole: 'CM', x: 54, y: 49 },
    { index: 8, label: 'LW', role: 'FWD', detailedRole: 'LW', x: 75, y: 12 },
    { index: 9, label: 'ST', role: 'FWD', detailedRole: 'ST', x: 83, y: 34 },
    { index: 10, label: 'RW', role: 'FWD', detailedRole: 'RW', x: 75, y: 56 }
  ],
  '4-2-3-1': [
    { index: 0, label: 'GK', role: 'GK', detailedRole: 'GK', x: 7, y: 34 },
    { index: 1, label: 'LB', role: 'DEF', detailedRole: 'LB', x: 24, y: 11 },
    { index: 2, label: 'LCB', role: 'DEF', detailedRole: 'CB', x: 21, y: 26 },
    { index: 3, label: 'RCB', role: 'DEF', detailedRole: 'CB', x: 21, y: 42 },
    { index: 4, label: 'RB', role: 'DEF', detailedRole: 'RB', x: 24, y: 57 },
    { index: 5, label: 'LDM', role: 'MID', detailedRole: 'DM', x: 41, y: 24 },
    { index: 6, label: 'RDM', role: 'MID', detailedRole: 'DM', x: 41, y: 44 },
    { index: 7, label: 'LAM', role: 'MID', detailedRole: 'LW', x: 64, y: 13 },
    { index: 8, label: 'CAM', role: 'MID', detailedRole: 'CAM', x: 65, y: 34 },
    { index: 9, label: 'RAM', role: 'MID', detailedRole: 'RW', x: 64, y: 55 },
    { index: 10, label: 'ST', role: 'FWD', detailedRole: 'ST', x: 83, y: 34 }
  ],
  '4-4-2': [
    { index: 0, label: 'GK', role: 'GK', detailedRole: 'GK', x: 7, y: 34 },
    { index: 1, label: 'LB', role: 'DEF', detailedRole: 'LB', x: 24, y: 11 },
    { index: 2, label: 'LCB', role: 'DEF', detailedRole: 'CB', x: 21, y: 26 },
    { index: 3, label: 'RCB', role: 'DEF', detailedRole: 'CB', x: 21, y: 42 },
    { index: 4, label: 'RB', role: 'DEF', detailedRole: 'RB', x: 24, y: 57 },
    { index: 5, label: 'LM', role: 'MID', detailedRole: 'LM', x: 52, y: 11 },
    { index: 6, label: 'LCM', role: 'MID', detailedRole: 'CM', x: 49, y: 26 },
    { index: 7, label: 'RCM', role: 'MID', detailedRole: 'CM', x: 49, y: 42 },
    { index: 8, label: 'RM', role: 'MID', detailedRole: 'RM', x: 52, y: 57 },
    { index: 9, label: 'LST', role: 'FWD', detailedRole: 'ST', x: 79, y: 24 },
    { index: 10, label: 'RST', role: 'FWD', detailedRole: 'CF', x: 79, y: 44 }
  ],
  '3-5-2': [
    { index: 0, label: 'GK', role: 'GK', detailedRole: 'GK', x: 7, y: 34 },
    { index: 1, label: 'LCB', role: 'DEF', detailedRole: 'CB', x: 22, y: 18 },
    { index: 2, label: 'CCB', role: 'DEF', detailedRole: 'CB', x: 20, y: 34 },
    { index: 3, label: 'RCB', role: 'DEF', detailedRole: 'CB', x: 22, y: 50 },
    { index: 4, label: 'LWB', role: 'MID', detailedRole: 'LWB', x: 47, y: 10 },
    { index: 5, label: 'LCM', role: 'MID', detailedRole: 'CM', x: 45, y: 26 },
    { index: 6, label: 'CAM', role: 'MID', detailedRole: 'CAM', x: 60, y: 34 },
    { index: 7, label: 'RCM', role: 'MID', detailedRole: 'CM', x: 45, y: 42 },
    { index: 8, label: 'RWB', role: 'MID', detailedRole: 'RWB', x: 47, y: 58 },
    { index: 9, label: 'LST', role: 'FWD', detailedRole: 'ST', x: 80, y: 24 },
    { index: 10, label: 'RST', role: 'FWD', detailedRole: 'CF', x: 80, y: 44 }
  ],
  '5-3-2': [
    { index: 0, label: 'GK', role: 'GK', detailedRole: 'GK', x: 7, y: 34 },
    { index: 1, label: 'LWB', role: 'DEF', detailedRole: 'LWB', x: 30, y: 9 },
    { index: 2, label: 'LCB', role: 'DEF', detailedRole: 'CB', x: 20, y: 22 },
    { index: 3, label: 'CCB', role: 'DEF', detailedRole: 'CB', x: 18, y: 34 },
    { index: 4, label: 'RCB', role: 'DEF', detailedRole: 'CB', x: 20, y: 46 },
    { index: 5, label: 'RWB', role: 'DEF', detailedRole: 'RWB', x: 30, y: 59 },
    { index: 6, label: 'LCM', role: 'MID', detailedRole: 'CM', x: 49, y: 19 },
    { index: 7, label: 'CM', role: 'MID', detailedRole: 'DM', x: 45, y: 34 },
    { index: 8, label: 'RCM', role: 'MID', detailedRole: 'CM', x: 49, y: 49 },
    { index: 9, label: 'LST', role: 'FWD', detailedRole: 'ST', x: 78, y: 25 },
    { index: 10, label: 'RST', role: 'FWD', detailedRole: 'CF', x: 78, y: 43 }
  ],
  '4-1-4-1': [
    { index: 0, label: 'GK', role: 'GK', detailedRole: 'GK', x: 7, y: 34 },
    { index: 1, label: 'LB', role: 'DEF', detailedRole: 'LB', x: 24, y: 11 },
    { index: 2, label: 'LCB', role: 'DEF', detailedRole: 'CB', x: 21, y: 26 },
    { index: 3, label: 'RCB', role: 'DEF', detailedRole: 'CB', x: 21, y: 42 },
    { index: 4, label: 'RB', role: 'DEF', detailedRole: 'RB', x: 24, y: 57 },
    { index: 5, label: 'DM', role: 'MID', detailedRole: 'DM', x: 38, y: 34 },
    { index: 6, label: 'LM', role: 'MID', detailedRole: 'LM', x: 57, y: 11 },
    { index: 7, label: 'LCM', role: 'MID', detailedRole: 'CM', x: 56, y: 26 },
    { index: 8, label: 'RCM', role: 'MID', detailedRole: 'CM', x: 56, y: 42 },
    { index: 9, label: 'RM', role: 'MID', detailedRole: 'RM', x: 57, y: 57 },
    { index: 10, label: 'ST', role: 'FWD', detailedRole: 'ST', x: 82, y: 34 }
  ]
};

export const FORMATION_DESCRIPTIONS: Record<FormationId, string> = {
  '4-3-3': '边路推进与高压控球兼具，三前锋持续压迫防线',
  '4-2-3-1': '双后腰稳固中路，前腰串联创造大量肋部机会',
  '4-4-2': '经典双前锋阵型，两翼齐飞与攻守平衡的典范',
  '3-5-2': '中场人数优势极强，翼卫上下往返覆盖边路',
  '5-3-2': '五后卫铁桶阵，稳固防守后依靠双前锋快速反击',
  '4-1-4-1': '单后腰扫荡拦截，中场四重奏层层推进控制节奏'
};
