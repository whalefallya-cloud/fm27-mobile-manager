#!/usr/bin/env python3
"""
Fetch verified player career histories & historical market values from the open
dcaribou/transfermarkt-datasets mirror (Cloudflare R2) and merge them into
src/data/realCareerHistory.ts for all real named players in src/data/leagues/*.ts.

Sources:
  https://github.com/dcaribou/transfermarkt-datasets
  https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/{table}.csv.gz
"""

from __future__ import annotations

import csv
import gzip
import json
import os
import re
import sys
import unicodedata
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

BASE_URL = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data"
ROOT = Path(__file__).resolve().parent.parent
LEAGUES_DIR = ROOT / "src" / "data" / "leagues"
OUTPUT_TS = ROOT / "src" / "data" / "realCareerHistory.ts"
CONTRACTS_TS = ROOT / "src" / "data" / "realContracts.ts"
REPORT_JSON = ROOT / "scripts" / "transfermarkt_sync_report.json"
CACHE_DIR = Path(os.environ.get("TM_CACHE_DIR", "/tmp/tm_datasets_cache"))

MIN_SEASON = 2019  # 2019/20 through 2025/26
MAX_SEASON = 2025

COMP_MAP = {
    "GB1": "英超",
    "GB2": "英冠",
    "GB3": "英甲",
    "ES1": "西甲",
    "ES2": "西乙",
    "IT1": "意甲",
    "IT2": "意乙",
    "L1": "德甲",
    "L2": "德乙",
    "FR1": "法甲",
    "FR2": "法乙",
    "NL1": "荷甲",
    "NL2": "荷乙",
    "PO1": "葡超",
    "PO2": "葡甲",
    "TR1": "土超",
    "BE1": "比甲",
    "SC1": "苏超",
    "A1": "奥甲",
    "C1": "瑞超",
    "SA1": "沙特联",
    "TR1": "土超",
    "BE1": "比甲",
    "SC1": "苏超",
    "A1": "奥超",
    "C1": "瑞士超",
    "GR1": "希腊超",
    "DK1": "丹麦超",
    "NO1": "挪超",
    "SE1": "瑞超",
    "UKR1": "乌超",
    "RU1": "俄超",
    "PL1": "波兰超",
    "CZ1": "捷甲",
    "HR1": "克甲",
    "SER1": "塞超",
    "BRA1": "巴甲",
    "ARG1": "阿甲",
    "MLS1": "美职联",
    "SAU1": "沙特联",
    "MEX1": "墨超",
    "JPN1": "J1联赛",
    "CL": "欧冠",
    "EL": "欧联",
    "UCOL": "欧协联",
    "ECLQ": "欧协联",
    "ELQ": "欧联",
    "CLQ": "欧冠",
}

# Common European clubs Chinese mapping (supplemented dynamically from league files)
STATIC_CLUB_CN = {
    "real madrid": "皇家马德里",
    "fc barcelona": "巴塞罗那",
    "barcelona": "巴塞罗那",
    "atletico madrid": "马德里竞技",
    "atlético de madrid": "马德里竞技",
    "athletic bilbao": "毕尔巴鄂竞技",
    "real sociedad": "皇家社会",
    "real betis": "皇家贝蒂斯",
    "villarreal cf": "比利亚雷亚尔",
    "sevilla fc": "塞维利亚",
    "valencia cf": "瓦伦西亚",
    "girona fc": "赫罗纳",
    "rc celta de vigo": "塞尔塔",
    "celta de vigo": "塞尔塔",
    "ca osasuna": "奥萨苏纳",
    "rcd mallorca": "马略卡",
    "getafe cf": "赫塔菲",
    "rayo vallecano": "巴列卡诺",
    "ud las palmas": "拉斯帕尔马斯",
    "deportivo alaves": "阿拉维斯",
    "deportivo alavés": "阿拉维斯",
    "rcd espanyol barcelona": "西班牙人",
    "granada cf": "格拉纳达",
    "real valladolid cf": "巴拉多利德",
    "cd leganes": "莱加内斯",
    "arsenal fc": "阿森纳",
    "manchester city": "曼城",
    "liverpool fc": "利物浦",
    "chelsea fc": "切尔西",
    "manchester united": "曼联",
    "tottenham hotspur": "托特纳姆热刺",
    "newcastle united": "纽卡斯尔联",
    "aston villa": "阿斯顿维拉",
    "brighton & hove albion": "布莱顿",
    "west ham united": "西汉姆联",
    "brentford fc": "布伦特福德",
    "fulham fc": "富勒姆",
    "crystal palace": "水晶宫",
    "wolverhampton wanderers": "狼队",
    "nottingham forest": "诺丁汉森林",
    "afc bournemouth": "伯恩茅斯",
    "everton fc": "埃弗顿",
    "leicester city": "莱斯特城",
    "leeds united": "利兹联",
    "southampton fc": "南安普顿",
    "ipswich town": "伊普斯维奇",
    "burnley fc": "伯恩利",
    "sheffield united": "谢菲尔德联",
    "sunderland afc": "桑德兰",
    "watford fc": "沃特福德",
    "norwich city": "诺维奇",
    "coventry city": "考文垂",
    "middlesbrough fc": "米德尔斯堡",
    "blackburn rovers": "布莱克本",
    "luton town": "卢顿",
    "birmingham city": "伯明翰",
    "hull city": "赫尔城",
    "stoke city": "斯托克城",
    "west bromwich albion": "西布朗",
    "preston north end": "普雷斯顿",
    "derby county": "德比郡",
    "blackpool fc": "布莱克浦",
    "fc bayern munich": "拜仁慕尼黑",
    "bayern munich": "拜仁慕尼黑",
    "borussia dortmund": "多特蒙德",
    "bayer 04 leverkusen": "勒沃库森",
    "rb leipzig": "RB莱比锡",
    "eintracht frankfurt": "法兰克福",
    "vfb stuttgart": "斯图加特",
    "vfl wolfsburg": "沃尔夫斯堡",
    "sc freiburg": "弗赖堡",
    "borussia monchengladbach": "门兴格拉德巴赫",
    "borussia mönchengladbach": "门兴格拉德巴赫",
    "tsg 1899 hoffenheim": "霍芬海姆",
    "sv werder bremen": "云达不莱梅",
    "1.fsv mainz 05": "美因茨",
    "1. fsv mainz 05": "美因茨",
    "1.fc union berlin": "柏林联合",
    "fc augsburg": "奥格斯堡",
    "1.fc heidenheim 1846": "海登海姆",
    "1.fc koln": "科隆",
    "1.fc köln": "科隆",
    "fc st. pauli": "圣保利",
    "holstein kiel": "基尔",
    "vfl bochum": "波鸿",
    "hamburger sv": "汉堡",
    "fc schalke 04": "沙尔克04",
    "hertha bsc": "柏林赫塔",
    "inter milan": "国际米兰",
    "ac milan": "AC米兰",
    "juventus fc": "尤文图斯",
    "ssc napoli": "那不勒斯",
    "as roma": "罗马",
    "ss lazio": "拉齐奥",
    "atalanta bc": "亚特兰大",
    "acf fiorentina": "佛罗伦萨",
    "bologna fc 1909": "博洛尼亚",
    "torino fc": "都灵",
    "ac monza": "蒙扎",
    "udinese calcio": "乌迪内斯",
    "genoa cfc": "热那亚",
    "cagliari calcio": "卡利亚里",
    "empoli fc": "恩波利",
    "us lecce": "莱切",
    "hellas verona": "维罗纳",
    "us sassuolo": "萨索洛",
    "como 1907": "科莫",
    "parma calcio 1913": "帕尔马",
    "venezia fc": "威尼斯",
    "us salernitana 1919": "萨勒尼塔纳",
    "sampdoria": "桑普多利亚",
    "spezia calcio": "斯佩齐亚",
    "paris saint-germain": "巴黎圣日耳曼",
    "olympique de marseille": "马赛",
    "olympique marseille": "马赛",
    "as monaco": "摩纳哥",
    "olympique lyon": "里昂",
    "losc lille": "里尔",
    "ogc nice": "尼斯",
    "rc lens": "朗斯",
    "stade rennais fc": "雷恩",
    "stade brestois 29": "布雷斯特",
    "stade de reims": "兰斯",
    "rc strasbourg alsace": "斯特拉斯堡",
    "fc nantes": "南特",
    "fc toulouse": "图卢兹",
    "montpellier hsc": "蒙彼利埃",
    "fc lorient": "洛里昂",
    "le havre ac": "勒阿弗尔",
    "aj auxerre": "欧塞尔",
    "angers sco": "昂热",
    "as saint-etienne": "圣埃蒂安",
    "ajax amsterdam": "阿贾克斯",
    "psv eindhoven": "埃因霍温",
    "feyenoord rotterdam": "费耶诺德",
    "az alkmaar": "阿尔克马尔",
    "fc twente enschede": "特温特",
    "fc utrecht": "乌得勒支",
    "sc heerenveen": "海伦芬",
    "sparta rotterdam": "鹿特丹斯巴达",
    "vitesse arnhem": "维特斯",
    "nec nijmegen": "奈梅亨",
    "sl benfica": "本菲卡",
    "sporting cp": "葡萄牙体育",
    "fc porto": "波尔图",
    "sc braga": "布拉加",
    "vitoria guimaraes sc": "吉马良斯",
    "vitória guimarães sc": "吉马良斯",
    "fc famalicao": "法马利康",
    "rio ave fc": "里奥阿维",
    "boavista fc": "博阿维斯塔",
    "red bull salzburg": "萨尔茨堡红牛",
    "club brugge kv": "布鲁日",
    "rsc anderlecht": "安德莱赫特",
    "royale union saint-gilloise": "圣吉罗斯联合",
    "celtic fc": "凯尔特人",
    "rangers fc": "流浪者",
    "galatasaray": "加拉塔萨雷",
    "fenerbahce": "费内巴切",
    "besiktas jk": "贝西克塔斯",
    "shakhtar donetsk": "顿涅茨克矿工",
    "dinamo zagreb": "萨格勒布迪纳摩",
    "gnk dinamo zagreb": "萨格勒布迪纳摩",
    "inter miami cf": "迈阿密国际",
    "al-hilal sfc": "利雅得新月",
    "al-nassr fc": "利雅得胜利",
    "al-ittihad club": "吉达联合",
    "al-ahli sfc": "吉达国民",
    "flamengo": "弗拉门戈",
    "se palmeiras": "帕尔梅拉斯",
    "ca river plate": "河床",
    "ca boca juniors": "博卡青年",
    "santos fc": "桑托斯",
    "real zaragoza": "萨拉戈萨",
    "ud almeria": "阿尔梅里亚",
    "sporting gijon": "希洪竞技",
}

def strip_accents(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)
    )

def norm_name(s: str) -> str:
    s = s.strip().lower()
    s = re.sub(r"\s+", " ", s)
    return s

def ascii_name(s: str) -> str:
    return norm_name(strip_accents(s)).replace("ß", "ss").replace("ø", "o").replace("ł", "l")

def download_gz(filename: str) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    dest = CACHE_DIR / filename
    if dest.exists() and dest.stat().st_size > 1000:
        print(f"[cache] {filename} ({dest.stat().st_size // 1024} KB)")
        return dest
    url = f"{BASE_URL}/{filename}"
    print(f"[download] {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "fm27-data-sync/1.0"})
    with urllib.request.urlopen(req, timeout=180) as resp, open(dest, "wb") as out:
        while True:
            chunk = resp.read(1024 * 256)
            if not chunk:
                break
            out.write(chunk)
    print(f"[saved] {filename} ({dest.stat().st_size // 1024} KB)")
    return dest

def read_league_players():
    tier1_exports = {
        "PREMIER_LEAGUE_CLUBS",
        "LA_LIGA_CLUBS",
        "SERIE_A_CLUBS",
        "BUNDESLIGA_CLUBS",
        "LIGUE_1_CLUBS",
        "EREDIVISIE_CLUBS",
        "PRIMEIRA_LIGA_CLUBS",
        "OTHER_EURO_CLUBS",
        "SUPER_LIG_CLUBS",
        "PRO_LEAGUE_CLUBS",
        "SCOTTISH_PREM_CLUBS",
        "AUSTRIAN_BL_CLUBS",
        "SWISS_SUPER_CLUBS",
        "SAUDI_PRO_CLUBS",
    }
    players = {}
    for p in sorted(LEAGUES_DIR.glob("*.ts")):
        if p.name in ("types.ts", "clubHonours.ts"):
            continue
        txt = p.read_text(encoding="utf-8")
        parts = re.split(r"export const (\w+):\s*RealClubSeed\[\]\s*=\s*", txt)
        for i in range(1, len(parts), 2):
            exp_name = parts[i]
            body = parts[i + 1]
            tier = 1 if exp_name in tier1_exports else 2
            # Match individual player object lines
            for m in re.finditer(
                r"\{\s*name:\s*'([^']+)'[^}]*?englishName:\s*'([^']+)'[^}]*?age:\s*(\d+)[^}]*?ca:\s*(\d+)",
                body,
            ):
                cn_name, en_name, age_s, ca_s = m.groups()
                key = norm_name(en_name)
                if key not in players:
                    players[key] = {
                        "key": key,
                        "ascii": ascii_name(en_name),
                        "englishName": en_name,
                        "cnName": cn_name,
                        "age": int(age_s),
                        "ca": int(ca_s),
                        "tier": tier,
                        "leagueExport": exp_name,
                    }
    return players

def parse_existing_entries():
    if not OUTPUT_TS.exists():
        return {}
    txt = OUTPUT_TS.read_text(encoding="utf-8")
    existing = {}
    pattern = re.compile(r"  '([^']+)':\s*\[(.*?)\n  \]", re.S)
    row_re = re.compile(
        r"\{\s*season:\s*(\d+),\s*clubName:\s*'([^']+)',\s*competitionName:\s*'([^']+)',\s*appearances:\s*(\d+),\s*goals:\s*(\d+),\s*assists:\s*(\d+)(?:,\s*avgRating:\s*([0-9.]+))?(?:,\s*marketValue:\s*(\d+))?\s*\}"
    )
    for m in pattern.finditer(txt):
        key = norm_name(m.group(1))
        rows = []
        for rm in row_re.finditer(m.group(2)):
            r = {
                "season": int(rm.group(1)),
                "clubName": rm.group(2),
                "competitionName": rm.group(3),
                "appearances": int(rm.group(4)),
                "goals": int(rm.group(5)),
                "assists": int(rm.group(6)),
            }
            if rm.group(7):
                r["avgRating"] = float(rm.group(7))
            if rm.group(8):
                r["marketValue"] = int(rm.group(8))
            rows.append(r)
        if rows:
            existing[key] = rows
    return existing

def map_club_cn(raw_name: str) -> str:
    n = norm_name(raw_name)
    if n in STATIC_CLUB_CN:
        return STATIC_CLUB_CN[n]
    na = ascii_name(raw_name)
    for k, v in STATIC_CLUB_CN.items():
        if ascii_name(k) == na:
            return v
    # Clean common suffixes if keeping English fallback
    cleaned = raw_name.strip()
    return cleaned.replace("'", "")

def season_from_date(date_str: str) -> int | None:
    if not date_str or len(date_str) < 7:
        return None
    try:
        y = int(date_str[0:4])
        m = int(date_str[5:7])
    except ValueError:
        return None
    return y if m >= 7 else y - 1

def ts_escape(s: str) -> str:
    return s.replace("\\", "\\\\").replace("'", "\\'")

def main() -> int:
    league_players = read_league_players()
    existing_entries = parse_existing_entries()
    print(f"Loaded {len(league_players)} unique players from src/data/leagues/*.ts")
    print(f"Loaded {len(existing_entries)} existing entries from realCareerHistory.ts")

    clubs_path = download_gz("clubs.csv.gz")
    comps_path = download_gz("competitions.csv.gz")
    players_path = download_gz("players.csv.gz")
    apps_path = download_gz("appearances.csv.gz")
    vals_path = download_gz("player_valuations.csv.gz")

    # 1. Clubs map: club_id -> (name, domestic_competition_id)
    clubs = {}
    with gzip.open(clubs_path, "rt", encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            clubs[row["club_id"]] = (
                row.get("name") or "",
                row.get("domestic_competition_id") or "",
            )

    # 2. Competitions map: comp_id -> label
    comps = dict(COMP_MAP)
    with gzip.open(comps_path, "rt", encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            cid = row["competition_id"]
            if cid not in comps:
                nm = (row.get("name") or cid).replace("-", " ").title()
                comps[cid] = nm

    # 3. Index Transfermarkt players by normalized name & ASCII name
    tm_by_norm = defaultdict(list)
    tm_by_ascii = defaultdict(list)
    with gzip.open(players_path, "rt", encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            nm = row.get("name") or ""
            if not nm:
                continue
            dob = row.get("date_of_birth") or ""
            birth_year = int(dob[:4]) if len(dob) >= 4 and dob[:4].isdigit() else None
            last_season = int(row["last_season"]) if (row.get("last_season") or "").isdigit() else 0
            mv = int(float(row["market_value_in_eur"])) if (row.get("market_value_in_eur") or "").replace(".", "", 1).isdigit() else 0
            hmv = int(float(row["highest_market_value_in_eur"])) if (row.get("highest_market_value_in_eur") or "").replace(".", "", 1).isdigit() else 0
            rec = {
                "player_id": row["player_id"],
                "name": nm,
                "birth_year": birth_year,
                "last_season": last_season,
                "mv": max(mv, 0),
                "hmv": max(hmv, 0),
                "club_name": row.get("current_club_name") or "",
                "contract_exp": row.get("contract_expiration_date") or "",
            }
            tm_by_norm[norm_name(nm)].append(rec)
            tm_by_ascii[ascii_name(nm)].append(rec)

    # 4. Match our players -> Transfermarkt player_id
    matched_id_to_key = {}
    key_to_tm = {}
    unmatched = []

    for key, lp in league_players.items():
        cands = list(tm_by_norm.get(key) or [])
        if not cands:
            cands = list(tm_by_ascii.get(lp["ascii"]) or [])
        if not cands:
            unmatched.append(lp)
            continue

        expected_by = 2026 - lp["age"]

        def score(c):
            by = c["birth_year"]
            age_diff = abs(by - expected_by) if by else 6
            age_ok = 1 if age_diff <= 2 else 0
            active = 1 if c["last_season"] >= 2024 else 0
            return (age_ok, active, -age_diff, c["last_season"], c["hmv"], c["mv"])

        best = max(cands, key=score)
        # Guard against wildly wrong homonym matches (>5 years off & no recent season)
        if best["birth_year"] and abs(best["birth_year"] - expected_by) > 5 and best["last_season"] < 2023:
            unmatched.append(lp)
            continue
        key_to_tm[key] = best
        matched_id_to_key[best["player_id"]] = key

    print(f"Matched {len(key_to_tm)} / {len(league_players)} players via Transfermarkt IDs")

    # 5. Aggregate appearances (player_id, season, club_id)
    # Track: apps, goals, assists, minutes, comp_counter
    agg = defaultdict(lambda: [0, 0, 0, 0, Counter()])
    with gzip.open(apps_path, "rt", encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            pid = row.get("player_id")
            if pid not in matched_id_to_key:
                continue
            s = season_from_date(row.get("date") or "")
            if s is None or s < MIN_SEASON or s > MAX_SEASON:
                continue
            cid = row.get("player_club_id") or ""
            comp_id = row.get("competition_id") or ""
            try:
                g = int(row.get("goals") or 0)
                a = int(row.get("assists") or 0)
                mins = int(row.get("minutes_played") or 0)
            except ValueError:
                g, a, mins = 0, 0, 0
            bucket = agg[(pid, s, cid)]
            bucket[0] += 1
            bucket[1] += g
            bucket[2] += a
            bucket[3] += mins
            if comp_id:
                bucket[4][comp_id] += 1

    # 6. Historical market values (latest valuation per player_id, season)
    val_map: dict[tuple[str, int], tuple[str, int]] = {}
    with gzip.open(vals_path, "rt", encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            pid = row.get("player_id")
            if pid not in matched_id_to_key:
                continue
            dt = row.get("date") or ""
            s = season_from_date(dt)
            if s is None or s < MIN_SEASON or s > MAX_SEASON:
                continue
            try:
                mv = int(float(row.get("market_value_in_eur") or 0))
            except ValueError:
                mv = 0
            if mv <= 0:
                continue
            prev = val_map.get((pid, s))
            if prev is None or dt >= prev[0]:
                val_map[(pid, s)] = (dt, mv)

    # 7. Build final merged dictionary
    final_data: dict[str, list[dict]] = {}
    by_player_rows = defaultdict(list)
    for (pid, s, cid), (apps, g, a, mins, comp_counter) in agg.items():
        if apps <= 0:
            continue
        raw_club, dom_comp = clubs.get(cid, ("", ""))
        if not raw_club:
            continue
        club_cn = map_club_cn(raw_club)
        # Pick domestic league label if recognized, else most frequent competition
        comp_label = COMP_MAP.get(dom_comp) if dom_comp in COMP_MAP else None
        if not comp_label and comp_counter:
            top_comp = comp_counter.most_common(1)[0][0]
            comp_label = comps.get(top_comp, top_comp)
        comp_label = comp_label or "联赛"
        mv_entry = val_map.get((pid, s))
        row = {
            "season": s,
            "clubName": club_cn,
            "competitionName": comp_label,
            "appearances": apps,
            "goals": g,
            "assists": a,
        }
        if mv_entry and mv_entry[1] > 0:
            row["marketValue"] = mv_entry[1]
        by_player_rows[pid].append(row)

    tm_populated = 0
    kept_existing = 0
    still_missing = []

    for key, lp in sorted(league_players.items()):
        tm = key_to_tm.get(key)
        rows = sorted(
            by_player_rows.get(tm["player_id"], []),
            key=lambda r: (r["season"], -r["appearances"]),
        ) if tm else []
        if rows:
            # If player had brief loan + main club in same season, keep all rows with >=3 apps
            # (or keep the highest-apps row if all <3)
            filtered = [r for r in rows if r["appearances"] >= 3]
            if not filtered:
                filtered = [max(rows, key=lambda r: r["appearances"])]
            final_data[key] = filtered
            tm_populated += 1
        elif key in existing_entries:
            final_data[key] = existing_entries[key]
            kept_existing += 1
        else:
            still_missing.append({
                "englishName": lp["englishName"],
                "cnName": lp["cnName"],
                "age": lp["age"],
                "ca": lp["ca"],
                "tier": lp["tier"],
                "leagueExport": lp["leagueExport"],
            })

    # Keep any extra manual keys not in current league files (harmless, preserves V2.3 tests)
    for k, v in existing_entries.items():
        if k not in final_data:
            final_data[k] = v

    # 8. Emit TypeScript file
    lines = [
        "import type { PlayerCareerSeason, PlayerValuePoint, Position } from '../types/game';",
        "import { calculateMarketValue, clamp } from '../engine/utils';",
        "",
        "export interface RealCareerSeasonSeed {",
        "  season: number; // e.g. 2022 means 2022/23 season",
        "  clubName: string;",
        "  competitionName: string;",
        "  appearances: number;",
        "  goals: number;",
        "  assists: number;",
        "  avgRating?: number;",
        "  marketValue?: number;",
        "}",
        "",
        "/**",
        " * Verified real club career histories keyed by lowercased player englishName.",
        " * Auto-synced from dcaribou/transfermarkt-datasets (2019/20–2025/26 all-competition",
        " * appearances, goals, assists & historical market values), with curated manual",
        " * entries preserved for any players absent from the upstream dump.",
        " */",
        "export const REAL_CAREER_HISTORY: Record<string, RealCareerSeasonSeed[]> = {",
    ]

    for key in sorted(final_data.keys()):
        rows = final_data[key]
        lines.append(f"  '{ts_escape(key)}': [")
        for r in rows:
            extras = ""
            if "avgRating" in r:
                extras += f", avgRating: {r['avgRating']}"
            if "marketValue" in r:
                extras += f", marketValue: {r['marketValue']}"
            lines.append(
                f"    {{ season: {r['season']}, clubName: '{ts_escape(r['clubName'])}', "
                f"competitionName: '{ts_escape(r['competitionName'])}', "
                f"appearances: {r['appearances']}, goals: {r['goals']}, assists: {r['assists']}{extras} }},"
            )
        lines.append("  ],")

    lines.extend([
        "};",
        "",
        "export function lookupRealCareerHistory(",
        "  englishName: string | undefined,",
        "  pos: Position,",
        "  ca: number,",
        "  age: number,",
        "  currentValue: number,",
        "  currentSeason: number",
        "): { careerHistory: PlayerCareerSeason[]; valueHistory: PlayerValuePoint[] } | null {",
        "  if (!englishName) return null;",
        "  const rows = REAL_CAREER_HISTORY[englishName.trim().toLowerCase()];",
        "  if (!rows || rows.length === 0) return null;",
        "",
        "  const sorted = [...rows].sort((a, b) => a.season - b.season);",
        "  const careerHistory: PlayerCareerSeason[] = [];",
        "  const valueHistory: PlayerValuePoint[] = [];",
        "",
        "  for (const r of sorted) {",
        "    const yearsAgo = Math.max(0, currentSeason - r.season);",
        "    const pastAge = Math.max(16, age - yearsAgo);",
        "    const apps = Math.max(0, r.appearances);",
        "    const contribPerApp = apps > 0 ? (r.goals + r.assists) / apps : 0;",
        "    const baseRating =",
        "      pos === 'GK' || pos === 'DEF'",
        "        ? 6.65 + (ca - 135) * 0.012",
        "        : 6.55 + (ca - 135) * 0.01 + contribPerApp * 0.85;",
        "    const avgRating = Number(",
        "      (r.avgRating ?? clamp(baseRating, 6.25, 8.25)).toFixed(2)",
        "    );",
        "    const derivedValue =",
        "      r.marketValue ??",
        "      Math.max(",
        "        200_000,",
        "        Math.round(",
        "          calculateMarketValue(",
        "            clamp(",
        "              age <= 23 ? ca - yearsAgo * 5 : age >= 30 ? ca + Math.min(8, yearsAgo * 2) : ca - yearsAgo,",
        "              70,",
        "              195",
        "            ),",
        "            Math.max(ca, 140),",
        "            pastAge",
        "          ) / 100_000",
        "        ) * 100_000",
        "      );",
        "",
        "    careerHistory.push({",
        "      season: r.season,",
        "      clubName: r.clubName,",
        "      competitionName: r.competitionName,",
        "      appearances: apps,",
        "      goals: r.goals,",
        "      assists: r.assists,",
        "      avgRating,",
        "      marketValue: derivedValue",
        "    });",
        "    const label = `${String(r.season).slice(-2)}/${String(r.season + 1).slice(-2)}`;",
        "    const existingIdx = valueHistory.findIndex((p) => p.label === label);",
        "    if (existingIdx !== -1) {",
        "      valueHistory[existingIdx] = { label, value: Math.max(valueHistory[existingIdx].value, derivedValue) };",
        "    } else {",
        "      valueHistory.push({ label, value: derivedValue });",
        "    }",
        "  }",
        "",
        "  const lastRealValue = valueHistory.length > 0 ? valueHistory[valueHistory.length - 1].value : currentValue;",
        "  const anchoredCurrentValue =",
        "    sorted.some((r) => typeof r.marketValue === 'number' && r.marketValue > 0)",
        "      ? lastRealValue",
        "      : currentValue;",
        "",
        "  valueHistory.push({",
        "    label: `${String(currentSeason).slice(-2)}/${String(currentSeason + 1).slice(-2)}`,",
        "    value: anchoredCurrentValue",
        "  });",
        "",
        "  return { careerHistory, valueHistory };",
        "}",
        "",
        "export function getLatestRealMarketValue(englishName: string | undefined): number | null {",
        "  if (!englishName) return null;",
        "  const rows = REAL_CAREER_HISTORY[englishName.trim().toLowerCase()];",
        "  if (!rows || rows.length === 0) return null;",
        "  const withVal = rows",
        "    .filter((r) => typeof r.marketValue === 'number' && r.marketValue > 0)",
        "    .sort((a, b) => b.season - a.season || b.appearances - a.appearances);",
        "  return withVal.length > 0 ? (withVal[0].marketValue ?? null) : null;",
        "}",
        "",
    ])

    OUTPUT_TS.write_text("\n".join(lines), encoding="utf-8")

    # Emit verified real contract expiration years (from Transfermarkt players.csv.gz)
    contract_lines = [
        "/**",
        " * Verified real contract expiration years keyed by lowercased player englishName.",
        " * Auto-synced from dcaribou/transfermarkt-datasets (players.csv.gz -> contract_expiration_date).",
        " */",
        "export const REAL_CONTRACT_EXPIRATIONS: Record<string, number> = {",
    ]
    contract_count = 0
    for key in sorted(key_to_tm.keys()):
        exp_raw = (key_to_tm[key].get("contract_exp") or "").strip()
        if len(exp_raw) >= 4 and exp_raw[:4].isdigit():
            yr = int(exp_raw[:4])
            if 2026 <= yr <= 2035:
                contract_lines.append(f"  '{ts_escape(key)}': {yr},")
                contract_count += 1
    contract_lines.extend([
        "};",
        "",
        "export function lookupRealContractEndSeason(",
        "  englishName: string | undefined,",
        "  currentSeason: number,",
        "  age: number",
        "): number {",
        "  if (englishName) {",
        "    const yr = REAL_CONTRACT_EXPIRATIONS[englishName.trim().toLowerCase()];",
        "    if (yr && yr >= currentSeason + 1) return yr;",
        "  }",
        "  // Realistic fallback when upstream contract date is missing or already expired:",
        "  // avoids random mass day-1 renewal spam!",
        "  if (age >= 32) return currentSeason + 2;",
        "  if (age <= 21) return currentSeason + 4;",
        "  return currentSeason + 3;",
        "}",
        "",
    ])
    CONTRACTS_TS.write_text("\n".join(contract_lines), encoding="utf-8")

    tier1_total = sum(1 for p in league_players.values() if p["tier"] == 1)
    tier1_cov = sum(1 for k, p in league_players.items() if p["tier"] == 1 and k in final_data)
    tier2_total = sum(1 for p in league_players.values() if p["tier"] == 2)
    tier2_cov = sum(1 for k, p in league_players.items() if p["tier"] == 2 and k in final_data)

    report = {
        "source": "dcaribou/transfermarkt-datasets",
        "seasons": f"{MIN_SEASON}-{MAX_SEASON} (2019/20 to 2025/26)",
        "totalPlayersInLeagues": len(league_players),
        "tier1Covered": tier1_cov,
        "tier1Total": tier1_total,
        "tier2Covered": tier2_cov,
        "tier2Total": tier2_total,
        "matchedFromTransfermarkt": tm_populated,
        "preservedFromManual": kept_existing,
        "stillMissingCount": len(still_missing),
        "stillMissing": still_missing,
    }
    REPORT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "stillMissing"}, ensure_ascii=False, indent=2))
    return 0

if __name__ == "__main__":
    sys.exit(main())
