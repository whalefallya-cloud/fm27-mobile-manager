import { CLUB_ZH_TO_EN, PLAYER_ZH_TO_EN } from './entities.generated';
import { UI_ZH_TO_EN } from './uiDict';

export const CJK_RE = /[\u4e00-\u9fff]/;

// Unified exact full-string lookup dictionary (UI + clubs + players)
const EXACT_MAP: Record<string, string> = {
  ...CLUB_ZH_TO_EN,
  ...PLAYER_ZH_TO_EN,
  ...UI_ZH_TO_EN,
};

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_MAP: Record<string, string> = {
  一: 'Mon', 二: 'Tue', 三: 'Wed', 四: 'Thu', 五: 'Fri', 六: 'Sat', 日: 'Sun', 天: 'Sun',
};

function fmtAmount(numStr: string, unit: string): string {
  const n = parseFloat(numStr.replace(/,/g, ''));
  if (!Number.isFinite(n)) return numStr + unit;
  if (unit === '亿') {
    const m = n * 100;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (n >= 100) {
    const m = n / 100;
    return `${m >= 10 ? m.toFixed(1) : m.toFixed(2)}M`;
  }
  const k = Math.round(n * 10);
  return `${k}k`;
}

/**
 * Translates ONLY when the result is 100% pure English with zero residual CJK.
 * If any Chinese character remains after exact lookup and clean structural
 * regexes, returns the ORIGINAL unmodified Chinese string — NEVER partial Chinglish!
 */
export function translateTextToEnglish(input: string): string {
  if (!input || !CJK_RE.test(input)) return input;

  const trimmed = input.trim();
  const leadingWs = input.slice(0, input.length - input.trimStart().length);
  const trailingWs = input.slice(input.trimEnd().length);

  // 1. Exact O(1) dictionary hit (UI labels, clubs, players, licenses, enums)
  const exact = EXACT_MAP[trimmed];
  if (exact !== undefined) return leadingWs + exact + trailingWs;

  let s = trimmed;

  // 2. Clean structural regexes (dates, currency, counters, tab badges)
  // Full date: 2026年7月22日 · 星期三
  s = s.replace(/(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*[·•,]\s*星期([一二三四五六日天]))?/g, (_, y, m, d, wd) => {
    const mi = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
    const datePart = `${MONTH_ABBR[mi]} ${parseInt(d, 10)}, ${y}`;
    return wd ? `${datePart} · ${WEEKDAY_MAP[wd] || ''}` : datePart;
  });
  // Year + Month: 2030年6月
  s = s.replace(/^(\d{4})年(\d{1,2})月$/g, (_, y, m) => {
    const mi = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
    return `${MONTH_ABBR[mi]} ${y}`;
  });
  // Duration: 6年6个月 / 21年7个月
  s = s.replace(/^(\d+)年(\d+)个?月$/g, '$1y $2m');
  s = s.replace(/^至\s*(\d{4})\s*年底$/g, 'until $1');
  s = s.replace(/^(\d{4})\s*年底$/g, 'End of $1');
  s = s.replace(/(\d{4})\/(\d{2})\s*赛季/g, '$1/$2 Season');
  s = s.replace(/^第\s*(\d{4})\s*赛季$/g, 'Season $1');
  s = s.replace(/^建于\s*(\d{4})年?$/g, 'Est. $1');
  s = s.replace(/^建队\s*(\d{4})年?$/g, 'Est. $1');
  s = s.replace(/^(\d{4})年$/g, '$1');
  s = s.replace(/^(\d+)\s*年[)）]$/g, '$1y)');
  s = s.replace(/^(\d+)\s*年$/g, '$1y');

  // Transfer windows & dates
  s = s.replace(/^(\d{4})\s*夏窗转会$/g, '$1 Summer Transfer');
  s = s.replace(/^(\d{4})\s*冬窗转会$/g, '$1 Winter Transfer');
  s = s.replace(/^夏窗\s*([\d/-]+)$/g, 'Summer $1');
  s = s.replace(/^冬窗\s*([\d/-]+)$/g, 'Winter $1');
  s = s.replace(/^保存于\s*(.+)$/g, 'Saved $1');
  s = s.replace(/^季前热身赛\s*#(\d+)$/g, 'Pre-Season #$1');

  // Money & capacities
  s = s.replace(/([€£$])\s*([+-]?[\d,]+(?:\.\d+)?)\s*(亿|万)(\/周)?/g, (_, sym, num, unit, perWk) => {
    return `${sym}${fmtAmount(num, unit)}${perWk ? '/wk' : ''}`;
  });
  s = s.replace(/^([€£$])\s*([\d,]+)\s*\/\s*周$/g, '$1$2/wk');
  s = s.replace(/^([\d,]+)\s*人$/g, '$1');
  s = s.replace(/^([\d,]+)\s*座$/g, '$1 seats');
  s = s.replace(/^可容纳\s*([\d,]+)\s*人?$/g, 'Capacity $1');
  s = s.replace(/^覆盖\s*(\d+)\s*人$/g, '$1 Players');
  s = s.replace(/^解约\s*\(赔\s*([€£$][\d.KMk]+)\)$/g, 'Release ($1 fee)');

  // Common pure UI counters & badges
  s = s.replace(/^第\s*(\d+)\s*名$/g, '#$1');
  s = s.replace(/^距下场还有\s*(\d+)\s*天$/g, '$1d to next match');
  s = s.replace(/^(\d+)\s*胜\s*(\d+)\s*平\s*(\d+)\s*负$/g, '$1W $2D $3L');
  s = s.replace(/^胜率\s*([\d.]+%)\s*\((\d+)\/(\d+)\/(\d+)\)$/g, 'Win $1 ($2/$3/$4)');
  s = s.replace(/^(\d+)\s*场\s*[·•\s]\s*(\d+)\s*球\s*(\d+)\s*助$/g, '$1 apps · $2G $3A');
  s = s.replace(/^(\d+)\s*场$/g, '$1 apps');
  s = s.replace(/^(\d+)\s*球$/g, '$1G');
  s = s.replace(/^(\d+)\s*助$/g, '$1A');
  s = s.replace(/^(\d+)\s*分$/g, '$1 pts');
  s = s.replace(/^(\d+)\s*岁$/g, '$1 yo');
  s = s.replace(/^(\d+)\s*天$/g, '$1d');
  s = s.replace(/^(\d+)\s*次$/g, '$1x');
  s = s.replace(/^剩\s*(\d+)\s*年$/g, '$1y left');
  s = s.replace(/^合同至\s*(\d{4})\s*\((\d+)\s*年\)$/g, 'Exp $1 ($2y)');
  s = s.replace(/^合同至\s*(\d{4})$/g, 'Exp $1');
  s = s.replace(/^均分\s*([\d.-]+)$/g, 'Avg $1');
  s = s.replace(/^当前熟练\s*(\d+)[%％]$/g, 'Current $1%');
  s = s.replace(/^(\d+)\s*人\s*\((\d+)\s*卓越\)$/g, '$1 ($2 Nat)');
  s = s.replace(/^(\d+)\s*\/(\d+)\s*个已用槽位$/g, '$1/$2 used slots');
  s = s.replace(/^已签\s*(\d+)\s*份$/g, '$1 active');
  s = s.replace(/^(\d+)\s*项$/g, '$1 items');
  s = s.replace(/^共\s*收藏\s*(\d+)\s*名目标$/g, '$1 shortlisted');
  s = s.replace(/^第\s*(\d+)\s*\/\s*(\d+)\s*轮$/g, 'Rd $1/$2');
  s = s.replace(/^第\s*(\d+)\s*轮$/g, 'Round $1');
  s = s.replace(/^(\d+)\s*强$/g, 'Round of $1');
  s = s.replace(/^年龄[（(]([^）)]+)[）)]$/g, (_, range) => `Age (${range.replace(/岁/g, '')})`);

  // Tab buttons with counts
  s = s.replace(/^一线队\s*\((\d+)\)$/g, 'First Team ($1)');
  s = s.replace(/^替补席\s*\((\d+\/\d+)\)$/g, 'Bench ($1)');
  s = s.replace(/^职员\s*\((\d+)\)$/g, 'Staff ($1)');
  s = s.replace(/^青训\s*\((\d+)\)$/g, 'Youth ($1)');
  s = s.replace(/^医学\s*\((\d+)\)$/g, 'Medical ($1)');
  s = s.replace(/^收件箱\s*\((\d+)\)$/g, 'Inbox ($1)');
  s = s.replace(/^足坛资讯\s*\((\d+)\)$/g, 'World News ($1)');
  s = s.replace(/^全部\s*\((\d+)\)$/g, 'All ($1)');
  s = s.replace(/^未读\s*\((\d+)\)$/g, 'Unread ($1)');
  s = s.replace(/^关注\s*\((\d+)\)$/g, 'Shortlist ($1)');
  s = s.replace(/^推销\s*\((\d+)\)$/g, 'Agent Offers ($1)');
  s = s.replace(/^自由\s*\((\d+)\)$/g, 'Free ($1)');
  s = s.replace(/^球探\s*\((\d+)\)$/g, 'Scouts ($1)');
  s = s.replace(/^报价\s*\((\d+)\)$/g, 'Offers ($1)');
  s = s.replace(/^换人\s*\((\d+\/\d+)\)$/g, 'Subs ($1)');
  s = s.replace(/^参赛注册\s*\((\d+\/\d+)\)$/g, 'Register ($1)');
  s = s.replace(/^抽签\s*\((\d+)\)$/g, 'Draws ($1)');
  s = s.replace(/^在任职能团队\s*\((\d+\/\d+)\)$/g, 'Current Staff ($1)');
  s = s.replace(/^自由职员市场\s*\((\d+)\)$/g, 'Free Staff ($1)');
  s = s.replace(/^高负荷与易伤体质预防预警\s*\((\d+)\)$/g, 'High Load & Injury Risk ($1)');
  s = s.replace(/^当前伤病康复名单\s*\((\d+)\)$/g, 'Injury List ($1)');
  s = s.replace(/^已载入\s+(.+?)\s+存档$/g, (_, clubName) => {
    const enClub = EXACT_MAP[clubName.trim()] ?? clubName.trim();
    return CJK_RE.test(enClub) ? `Loaded ${clubName}` : `Loaded ${enClub}`;
  });
  s = s.replace(/^签约执教\s+(.+?)[，,]\s*开启主帅生涯$/g, (_, clubName) => {
    const enClub = EXACT_MAP[clubName.trim()] ?? clubName.trim();
    return CJK_RE.test(enClub) ? s : `Manage ${enClub}`;
  });
  s = s.replace(/^(.+?)\s*\(射(\d+)\/传(\d+)\)$/g, (_, name, fin, pas) => {
    const enName = EXACT_MAP[name.trim()] ?? name.trim();
    return CJK_RE.test(enName) ? s : `${enName} (Fin ${fin} / Pas ${pas})`;
  });
  s = s.replace(/^#(\d+)\s+(.+?)\s*\(射(\d+)\/传(\d+)\)$/g, (_, num, name, fin, pas) => {
    const enName = EXACT_MAP[name.trim()] ?? name.trim();
    return CJK_RE.test(enName) ? s : `#${num} ${enName} (Fin ${fin} / Pas ${pas})`;
  });

  // Strict check: if ANY Chinese remains, return the clean original Chinese!
  // NEVER return mixed Chinglish soup!
  if (CJK_RE.test(s)) {
    // Re-check exact dictionary one final time after trimming
    const after = EXACT_MAP[s.trim()];
    if (after !== undefined && !CJK_RE.test(after)) {
      return leadingWs + after + trailingWs;
    }
    return input;
  }

  return leadingWs + normalizeSpacing(s) + trailingWs;
}

function normalizeSpacing(s: string): string {
  return s
    .replace(/（/g, ' (')
    .replace(/）/g, ')')
    .replace(/％/g, '%')
    .replace(/Lv\.\s*Lv\./gi, 'Lv.')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?%)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .replace(/(\d)(yo|apps)/g, '$1 $2')
    .replace(/([a-z0-9])(Season)/g, '$1 $2')
    .trim();
}
