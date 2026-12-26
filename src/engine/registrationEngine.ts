import type { Club, GameState, Player } from '../types/game';
import { displayClubName, displayPlayerName, getLanguage, t } from '../i18n';
import { displayCountry } from '../i18n/gameLabels';
import { clamp, getSquadTier } from './utils';

const NON_EU_NATIONS = new Set([
  '巴西', '阿根廷', '哥伦比亚', '乌拉圭', '智利', '厄瓜多尔', '委内瑞拉', '巴拉圭', '秘鲁', '墨西哥', '美国', '加拿大',
  '日本', '韩国', '中国', '澳大利亚', '新西兰',
  '尼日利亚', '喀麦隆', '加纳', '科特迪瓦', '阿尔及利亚', '摩洛哥', '塞内加尔', '埃及', '几内亚', '布基纳法索', '多米尼加', '中非', '马里', '突尼斯'
]);

export interface RegistrationRule {
  title: string;
  maxSenior: number;
  minGK: number;
  minHG: number;
  minClubTrained: number;
  maxNonEU: number;
  u21Exempt: boolean;
  summary: string;
}

export interface RegistrationAudit {
  comp: 'league' | 'europe';
  rule: RegistrationRule;
  registeredIds: string[];
  exemptIds: string[];
  regCount: number;
  gkCount: number;
  hgCount: number;
  clubTrainedCount: number;
  nonEuCount: number;
  valid: boolean;
  errors: string[];
}

export function isPlayerNonEU(player: Player): boolean {
  if (player.clubTrained) return false;
  return NON_EU_NATIONS.has(player.nationality);
}

export function isPlayerU21Exempt(player: Player): boolean {
  return player.age <= 21 || getSquadTier(player) !== 'first';
}

export function isPlayerHomegrown(player: Player, clubCountry: string): boolean {
  return (
    Boolean(player.homegrownCountry) ||
    Boolean(player.clubTrained) ||
    player.nationality === clubCountry
  );
}

export function getRegistrationRule(
  club: Club,
  comp: 'league' | 'europe'
): RegistrationRule {
  if (comp === 'europe') {
    return {
      title: t('欧足联 A/B 名单注册规则', 'UEFA List A / B Registration Rules'),
      maxSenior: 25,
      minGK: 2,
      minHG: 8,
      minClubTrained: 4,
      maxNonEU: 25,
      u21Exempt: true,
      summary: t(
        'A名单最多25人（至少2名门将、8名本国青训且其中4名为本队培养），21岁及以下B名单自由出战。',
        'List A allows up to 25 players (min. 2 GK, 8 homegrown incl. 4 club-trained). Players aged 21 or under qualify freely via List B.'
      )
    };
  }
  if (club.country === '英格兰') {
    return {
      title: t('英足总/英超 25人注册规则', 'FA / Premier League 25-Man Squad Rules'),
      maxSenior: 25,
      minGK: 2,
      minHG: 8,
      minClubTrained: 0,
      maxNonEU: 25,
      u21Exempt: true,
      summary: t(
        '一线队至多注册25人，非本国青训 (Non-HG) 至多17人（即至少保留8个本土名额/空位），U21免注册。',
        'Max 25 senior players with at most 17 non-homegrown players (reserving at least 8 HG slots or open spaces). U21 players are exempt.'
      )
    };
  }
  if (club.country === '西班牙') {
    return {
      title: t('西甲/西乙 25人一线队注册规则', 'La Liga / Segunda 25-Man Squad Rules'),
      maxSenior: 25,
      minGK: 2,
      minHG: 0,
      minClubTrained: 0,
      maxNonEU: 3,
      u21Exempt: true,
      summary: t(
        '一线队注册上限25人（含至少2名门将），最多仅可注册 3 名非欧盟外援，U21/B队小将豁免。',
        'Max 25 senior players (min. 2 GK) and up to 3 non-EU players. U21 and B-team players are exempt.'
      )
    };
  }
  if (club.country === '意大利') {
    return {
      title: t('意甲 4+4 25人注册规则', 'Serie A 4+4 (25-Man) Squad Rules'),
      maxSenior: 25,
      minGK: 2,
      minHG: 8,
      minClubTrained: 4,
      maxNonEU: 25,
      u21Exempt: true,
      summary: t(
        '最多25名21岁以上一线队球员：需满足至少4名意大利青训+4名俱乐部青训，U21球员豁免。',
        'Max 25 players over age 21: requires at least 4 association-trained and 4 club-trained players. U21 players are exempt.'
      )
    };
  }
  const enCountry = displayCountry(club.country, getLanguage());
  return {
    title: t(`${club.country}联赛 25人注册规则`, `${enCountry} League 25-Man Squad Rules`),
    maxSenior: 25,
    minGK: 2,
    minHG: 6,
    minClubTrained: 0,
    maxNonEU: club.country === '法国' ? 4 : 25,
    u21Exempt: true,
    summary: t(
      `一线队最多注册25人（含至少2名门将），U21梯队及年轻才俊可免占名额随时驰援。`,
      'Max 25 senior players (min. 2 GK). U21 academy players are exempt and eligible without registration.'
    )
  };
}

export function isPlayerRegisteredForComp(
  player: Player,
  comp: 'league' | 'europe'
): boolean {
  if (isPlayerU21Exempt(player)) return true;
  return comp === 'europe'
    ? player.registeredEurope !== false
    : player.registeredLeague !== false;
}

export function auditClubRegistration(
  state: GameState,
  clubId: string,
  comp: 'league' | 'europe'
): RegistrationAudit {
  const club = state.clubs[clubId];
  const rule = getRegistrationRule(club, comp);
  const clubPlayers = Object.values(state.players).filter((p) => p.clubId === clubId);

  const exempt = clubPlayers.filter((p) => isPlayerU21Exempt(p));
  const seniors = clubPlayers.filter((p) => !isPlayerU21Exempt(p));
  const registered = seniors.filter((p) =>
    comp === 'europe' ? p.registeredEurope !== false : p.registeredLeague !== false
  );

  const gkCount = registered.filter((p) => p.position === 'GK').length;
  const hgCount = registered.filter((p) => isPlayerHomegrown(p, club.country)).length;
  const clubTrainedCount = registered.filter((p) => p.clubTrained).length;
  const nonEuCount = registered.filter((p) => isPlayerNonEU(p)).length;

  const errors: string[] = [];
  if (registered.length > rule.maxSenior) {
    errors.push(
      t(
        `已注册超员：${registered.length}/${rule.maxSenior} 人`,
        `Squad over limit: ${registered.length}/${rule.maxSenior} registered`
      )
    );
  }
  if (gkCount < rule.minGK && seniors.some((p) => p.position === 'GK')) {
    errors.push(
      t(`注册门将不足 ${rule.minGK} 人`, `Fewer than ${rule.minGK} registered goalkeepers`)
    );
  }
  if (rule.maxNonEU < 25 && nonEuCount > rule.maxNonEU) {
    errors.push(
      t(
        `非欧盟外援超标：${nonEuCount}/${rule.maxNonEU} 人`,
        `Non-EU quota exceeded: ${nonEuCount}/${rule.maxNonEU}`
      )
    );
  }
  const nonHGCount = registered.length - hgCount;
  const maxAllowedNonHG = rule.maxSenior - rule.minHG;
  if (rule.minHG > 0 && nonHGCount > maxAllowedNonHG) {
    errors.push(
      t(
        `非本土球员过多：${nonHGCount}/${maxAllowedNonHG} 人（需腾出本土名额）`,
        `Too many non-homegrown players: ${nonHGCount}/${maxAllowedNonHG} (free up homegrown slots)`
      )
    );
  }
  if (rule.minClubTrained > 0 && registered.length > rule.maxSenior - rule.minClubTrained) {
    const emptySlots = rule.maxSenior - registered.length;
    if (clubTrainedCount + emptySlots < rule.minClubTrained) {
      errors.push(
        t(
          `本队青训 (HG-Club) 名额不足：需至少 ${rule.minClubTrained} 个本队名额/空位`,
          `Club-trained (HG-Club) quota unmet: need at least ${rule.minClubTrained} club-trained players or open slots`
        )
      );
    }
  }

  return {
    comp,
    rule,
    registeredIds: registered.map((p) => p.id),
    exemptIds: exempt.map((p) => p.id),
    regCount: registered.length,
    gkCount,
    hgCount,
    clubTrainedCount,
    nonEuCount,
    valid: errors.length === 0,
    errors
  };
}

export function autoRegisterClubSquad(
  state: GameState,
  clubId: string,
  comp: 'league' | 'europe'
): { registered: number; audit: RegistrationAudit } {
  const club = state.clubs[clubId];
  const rule = getRegistrationRule(club, comp);
  const seniors = Object.values(state.players)
    .filter((p) => p.clubId === clubId && !isPlayerU21Exempt(p))
    .sort((a, b) => b.ca - a.ca);

  const selected = new Set<string>();
  const setFlag = (p: Player, v: boolean) => {
    if (comp === 'europe') p.registeredEurope = v;
    else p.registeredLeague = v;
  };
  seniors.forEach((p) => setFlag(p, false));

  let nonEuUsed = 0;
  let nonHgUsed = 0;
  const maxAllowedNonHG = rule.maxSenior - rule.minHG;

  // Step 1: guarantee at least minGK goalkeepers
  for (const gk of seniors.filter((p) => p.position === 'GK')) {
    if (selected.size >= rule.maxSenior) break;
    if (selected.size < rule.minGK) {
      selected.add(gk.id);
      setFlag(gk, true);
      if (isPlayerNonEU(gk)) nonEuUsed++;
      if (!isPlayerHomegrown(gk, club.country)) nonHgUsed++;
    }
  }

  // Step 1.5: prioritize club-trained players when competition requires HG-Club quota
  if (rule.minClubTrained > 0) {
    let ctUsed = Array.from(selected).filter((id) => seniors.find((p) => p.id === id)?.clubTrained).length;
    for (const p of seniors) {
      if (ctUsed >= rule.minClubTrained || selected.size >= rule.maxSenior) break;
      if (selected.has(p.id) || !p.clubTrained) continue;
      if (rule.maxNonEU < 25 && isPlayerNonEU(p) && nonEuUsed >= rule.maxNonEU) continue;
      selected.add(p.id);
      setFlag(p, true);
      ctUsed++;
      if (isPlayerNonEU(p)) nonEuUsed++;
      if (!isPlayerHomegrown(p, club.country)) nonHgUsed++;
    }
  }

  // Step 2: fill highest CA players within non-EU & HG quotas
  for (const p of seniors) {
    if (selected.has(p.id)) continue;
    if (selected.size >= rule.maxSenior) break;
    if (rule.maxNonEU < 25 && isPlayerNonEU(p) && nonEuUsed >= rule.maxNonEU) continue;
    if (rule.minHG > 0 && !isPlayerHomegrown(p, club.country) && nonHgUsed >= maxAllowedNonHG) continue;
    selected.add(p.id);
    setFlag(p, true);
    if (isPlayerNonEU(p)) nonEuUsed++;
    if (!isPlayerHomegrown(p, club.country)) nonHgUsed++;
  }

  const audit = auditClubRegistration(state, clubId, comp);
  return { registered: selected.size, audit };
}

export function togglePlayerRegistration(
  state: GameState,
  playerId: string,
  comp: 'league' | 'europe'
): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const club = state.clubs[state.userClubId];
  if (!p || p.clubId !== club.id) {
    return { ok: false, message: t('未找到本队球员。', 'Player not found in your squad.') };
  }
  const pLabel = displayPlayerName(p);
  if (isPlayerU21Exempt(p)) {
    return {
      ok: true,
      message: t(
        `${p.name}（${p.age}岁）符合 U21/梯队免注册资格，无需占用 25 人名额即可出战！`,
        `${pLabel} (${p.age}) is U21/youth exempt and eligible without using a 25-man squad slot!`
      )
    };
  }

  const rule = getRegistrationRule(club, comp);
  const current = comp === 'europe' ? p.registeredEurope !== false : p.registeredLeague !== false;

  if (!current) {
    const audit = auditClubRegistration(state, club.id, comp);
    if (audit.regCount >= rule.maxSenior) {
      return {
        ok: false,
        message: t(
          `${rule.title}已达上限 ${rule.maxSenior} 人，请先取消一名已注册球员或下放至 U21 梯队。`,
          `${rule.title} limit of ${rule.maxSenior} reached. Deregister a player or move one to the U21s first.`
        )
      };
    }
    if (rule.maxNonEU < 25 && isPlayerNonEU(p) && audit.nonEuCount >= rule.maxNonEU) {
      return {
        ok: false,
        message: t(
          `${club.country}联赛最多注册 ${rule.maxNonEU} 名非欧盟外援，当前名额已满！`,
          `${displayCountry(club.country, getLanguage())} allows at most ${rule.maxNonEU} non-EU players—quota is full!`
        )
      };
    }
    const maxNonHG = rule.maxSenior - rule.minHG;
    const currentNonHG = audit.regCount - audit.hgCount;
    if (rule.minHG > 0 && !isPlayerHomegrown(p, club.country) && currentNonHG >= maxNonHG) {
      return {
        ok: false,
        message: t(
          `非本土青训 (Non-HG) 名额已达 ${maxNonHG} 人上限，无法新增非本土球员！`,
          `Non-homegrown limit of ${maxNonHG} reached. Cannot register another non-HG player!`
        )
      };
    }
    if (comp === 'europe') p.registeredEurope = true;
    else p.registeredLeague = true;
    return {
      ok: true,
      message: t(
        `已将 ${p.name} 注册至${comp === 'europe' ? '欧战' : '联赛'}大名单！`,
        `${pLabel} registered for the ${comp === 'europe' ? 'European' : 'league'} squad!`
      )
    };
  }

  if (comp === 'europe') p.registeredEurope = false;
  else p.registeredLeague = false;
  const remaining = clamp(auditClubRegistration(state, club.id, comp).regCount, 0, 25);
  return {
    ok: true,
    message: t(
      `已将 ${p.name} 移出${comp === 'europe' ? '欧战' : '联赛'}注册名单（当前 ${remaining}/${rule.maxSenior}）。`,
      `${pLabel} removed from the ${comp === 'europe' ? 'European' : 'league'} squad (${remaining}/${rule.maxSenior}).`
    )
  };
}

/**
 * Ensures matchday starting XI strictly obeys official League / UEFA 25-man registration rules.
 */
export function enforceCompetitionLineup(
  state: GameState,
  clubId: string,
  comp: 'league' | 'europe',
  preGroupedClubPlayers?: Player[]
): { replaced: string[] } {
  const club = state.clubs[clubId];
  if (!club) return { replaced: [] };

  // Fast O(18) precheck so compliant lineups/benches incur near-zero overhead
  const hasInvalid =
    club.tactics.lineup.some((pid) => {
      const p = state.players[pid];
      return Boolean(p && !isPlayerRegisteredForComp(p, comp));
    }) ||
    club.tactics.bench.some((pid) => {
      const p = state.players[pid];
      return Boolean(p && !isPlayerRegisteredForComp(p, comp));
    });
  if (!hasInvalid) return { replaced: [] };

  const replaced: string[] = [];
  const usedIds = new Set<string>(club.tactics.lineup.filter(Boolean));
  const clubPoolSource =
    preGroupedClubPlayers ?? Object.values(state.players).filter((p) => p.clubId === clubId);
  const pool = clubPoolSource
    .filter(
      (p) =>
        p.injuryDays === 0 &&
        p.suspendedMatches === 0 &&
        isPlayerRegisteredForComp(p, comp)
    )
    .sort((a, b) => b.ca - a.ca);

  club.tactics.lineup = club.tactics.lineup.map((pid) => {
    const p = state.players[pid];
    if (!p || isPlayerRegisteredForComp(p, comp)) return pid;
    // Prefer same-position compliant replacement so GKs aren't replaced by strikers
    const replacement =
      pool.find((cand) => !usedIds.has(cand.id) && cand.position === p.position) ??
      pool.find((cand) => !usedIds.has(cand.id));
    if (replacement) {
      usedIds.add(replacement.id);
      club.tactics.bench = club.tactics.bench.filter((bid) => bid !== replacement.id);
      replaced.push(`${displayPlayerName(p)}→${displayPlayerName(replacement)}`);
      return replacement.id;
    }
    return pid;
  });

  // Also scrub unregistered players out of matchday bench
  const nextBench: string[] = [];
  for (const bid of club.tactics.bench) {
    const bp = state.players[bid];
    if (!bp || isPlayerRegisteredForComp(bp, comp)) {
      if (!usedIds.has(bid)) {
        nextBench.push(bid);
        usedIds.add(bid);
      }
      continue;
    }
    const subRep =
      pool.find((cand) => !usedIds.has(cand.id) && cand.position === bp.position) ??
      pool.find((cand) => !usedIds.has(cand.id));
    if (subRep) {
      usedIds.add(subRep.id);
      nextBench.push(subRep.id);
    }
  }
  club.tactics.bench = nextBench;

  if (replaced.length > 0 && clubId === state.userClubId) {
    state.news.unshift({
      id: `reg_fix_${state.currentDate}_${comp}`,
      date: state.currentDate,
      season: state.season,
      title: t(
        `赛事注册审核拦截：已自动替换未报名首发球员`,
        `Registration Check: Unregistered Starters Automatically Replaced`
      ),
      senderName: t(
        `${club.shortName} 领队与竞赛秘书`,
        `${displayClubName(club, true)} Team Secretary`
      ),
      senderRole: t('赛前名单核验', 'Pre-Match Squad Verification'),
      body: t(
        `因未进入本赛季${comp === 'europe' ? '欧战 A 名单' : '联赛 25 人注册名单'}，以下首发席位已按规则自动替换为适龄合规球员：${replaced.join('、')}。`,
        `Because they are not registered in the ${comp === 'europe' ? 'UEFA List A' : '25-man league squad'}, the following starters were automatically replaced with eligible players: ${replaced.join(', ')}.`
      ),
      relatedClubIds: [club.id],
      category: 'staff',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'squad',
      actionLabel: t('核验大名单注册', 'Review Squad Registration')
    });
  }
  return { replaced };
}
