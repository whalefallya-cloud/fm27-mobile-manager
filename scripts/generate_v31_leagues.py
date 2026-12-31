#!/usr/bin/env python3
"""
Generate 6 real top-flight league seed files from dcaribou/transfermarkt-datasets:
  - TR1 -> src/data/leagues/turkey.ts      (SUPER_LIG_CLUBS, 18 clubs)
  - BE1 -> src/data/leagues/belgium.ts     (PRO_LEAGUE_CLUBS, 16 clubs)
  - SC1 -> src/data/leagues/scotland.ts    (SCOTTISH_PREM_CLUBS, 12 clubs)
  - A1  -> src/data/leagues/austria.ts     (AUSTRIAN_BL_CLUBS, 12 clubs)
  - C1  -> src/data/leagues/switzerland.ts (SWISS_SUPER_CLUBS, 12 clubs)
  - SA1 -> src/data/leagues/saudi.ts       (SAUDI_PRO_CLUBS, 18 clubs)

Preserves the exact existing club IDs for the 15 clubs migrated out of
OTHER_EURO_CLUBS in netherlandsPortugal.ts so UEFA/honours/save IDs stay stable.
"""
from __future__ import annotations

import csv
import gzip
import json
import math
import os
import re
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = Path(
    os.environ.get(
        "TM_CACHE_DIR",
        r"C:\Users\neware\.gemini\antigravity\brain\2ea69f13-acd4-4d38-b899-075afe54a8da\scratch\tm_cache",
    )
)
LEAGUES_DIR = ROOT / "src" / "data" / "leagues"
REPORT_PATH = ROOT / "scripts" / "v31_leagues_report.json"

REF_DATE = date(2026, 7, 15)

# league_code -> (file_name, export_name, zh_country, league_en, max_ucl, max_uel, max_uecl, rep_floor, rep_cap)
LEAGUE_META = {
    "TR1": ("turkey.ts", "SUPER_LIG_CLUBS", "土耳其", "Süper Lig", 1, 1, 1, 63, 83),
    "BE1": ("belgium.ts", "PRO_LEAGUE_CLUBS", "比利时", "Jupiler Pro League", 1, 1, 1, 62, 79),
    "SC1": ("scotland.ts", "SCOTTISH_PREM_CLUBS", "苏格兰", "Scottish Premiership", 1, 1, 1, 60, 77),
    "A1": ("austria.ts", "AUSTRIAN_BL_CLUBS", "奥地利", "Austrian Bundesliga", 1, 1, 1, 59, 76),
    "C1": ("switzerland.ts", "SWISS_SUPER_CLUBS", "瑞士", "Swiss Super League", 1, 1, 1, 59, 75),
    "SA1": ("saudi.ts", "SAUDI_PRO_CLUBS", "沙特阿拉伯", "Saudi Pro League", 0, 0, 0, 62, 82),
}

# club_id (Transfermarkt int str) -> (game_id, zh_name, zh_short, zh_city, primary, secondary, euro_comp_or_none, fixed_rep_or_none)
CLUB_INFO = {
    # --- TR1 (Turkey, 18) ---
    "141": ("galatasaray", "加拉塔萨雷", "加拉塔", "伊斯坦布尔", "#a90432", "#fdb912", "ucl", 82),
    "36": ("fenerbahce", "费内巴切", "费内巴切", "伊斯坦布尔", "#002b5c", "#facc15", "uel", 80),
    "114": ("besiktas", "贝西克塔斯", "贝西克塔", "伊斯坦布尔", "#111827", "#ffffff", None, 77),
    "449": ("trabzonspor", "特拉布宗体育", "特拉布宗", "特拉布宗", "#7d1d3f", "#38bdf8", None, 75),
    "6890": ("basaksehir", "巴萨克赛尔", "巴萨克赛", "伊斯坦布尔", "#ea580c", "#1e3a8a", None, 73),
    "152": ("samsunspor", "萨姆松体育", "萨姆松", "萨姆松", "#e30613", "#ffffff", "uecl", 71),
    "1467": ("goztepe", "哥兹塔比", "哥兹塔比", "伊兹密尔", "#eab308", "#dc2626", None, None),
    "7160": ("eyupspor", "埃尤普体育", "埃尤普", "伊斯坦布尔", "#581c87", "#facc15", None, None),
    "10484": ("kasimpasa", "卡斯帕萨", "卡斯帕萨", "伊斯坦布尔", "#1e3a8a", "#ffffff", None, None),
    "126": ("rizespor", "里泽体育", "里泽体育", "里泽", "#15803d", "#2563eb", None, None),
    "11282": ("alanyaspor", "阿拉尼亚体育", "阿拉尼亚", "阿拉尼亚", "#f97316", "#16a34a", None, None),
    "589": ("antalyaspor", "安塔利亚体育", "安塔利亚", "安塔利亚", "#dc2626", "#ffffff", None, None),
    "2293": ("konyaspor", "科尼亚体育", "科尼亚", "科尼亚", "#15803d", "#ffffff", None, None),
    "2832": ("gaziantep_fk", "加济安泰普", "加济安泰", "加济安泰普", "#dc2626", "#111827", None, None),
    "3205": ("kayserispor", "开塞利体育", "开塞利", "开塞利", "#dc2626", "#facc15", None, None),
    "6646": ("karagumruk", "法蒂赫卡拉古鲁克", "卡拉古鲁", "伊斯坦布尔", "#dc2626", "#111827", None, None),
    "820": ("genclerbirligi", "根克勒比利吉", "根克勒", "安卡拉", "#dc2626", "#111827", None, None),
    "120": ("kocaelispor", "科贾埃利体育", "科贾埃利", "伊兹米特", "#15803d", "#111827", None, None),

    # --- BE1 (Belgium, 16) ---
    "2282": ("club_brugge", "布鲁日", "布鲁日", "布鲁日", "#0071bb", "#000000", "ucl", 78),
    "3948": ("union_sg", "圣吉罗斯联合", "圣吉罗斯", "布鲁塞尔", "#f6d100", "#003a70", "ucl", 76),
    "1184": ("genk", "亨克", "亨克", "亨克", "#00509e", "#ffffff", "uel", 74),
    "58": ("anderlecht", "安德莱赫特", "安德莱赫", "布鲁塞尔", "#4c1d95", "#ffffff", None, 75),
    "157": ("gent", "根特", "根特", "根特", "#1d4ed8", "#ffffff", None, 73),
    "1096": ("antwerp", "安特卫普", "安特卫普", "安特卫普", "#dc2626", "#ffffff", None, 73),
    "3057": ("standard_liege", "标准列日", "标准列日", "列日", "#dc2626", "#ffffff", None, None),
    "172": ("charleroi", "沙勒罗瓦", "沙勒罗瓦", "沙勒罗瓦", "#111827", "#ffffff", None, None),
    "520": ("cercle_brugge", "色格拉布鲁日", "色格拉", "布鲁日", "#15803d", "#111827", None, None),
    "354": ("mechelen", "梅赫伦", "梅赫伦", "梅赫伦", "#facc15", "#dc2626", None, None),
    "968": ("westerlo", "韦斯特洛", "韦斯特洛", "韦斯特洛", "#facc15", "#1d4ed8", None, None),
    "2727": ("oh_leuven", "鲁汶", "鲁汶", "鲁汶", "#f8fafc", "#111827", None, None),
    "475": ("st_truiden", "圣图尔登", "圣图尔登", "圣图尔登", "#facc15", "#1d4ed8", None, None),
    "3508": ("zulte_waregem", "聚尔特瓦雷赫姆", "聚尔特", "瓦雷赫姆", "#7f1d1d", "#15803d", None, None),
    "9010": ("dender", "登德", "登德", "登德尔莱乌", "#1d4ed8", "#111827", None, None),
    "3901": ("la_louviere", "拉卢维耶尔", "拉卢维耶", "拉卢维耶尔", "#15803d", "#ffffff", None, None),

    # --- SC1 (Scotland, 12) ---
    "371": ("celtic", "凯尔特人", "凯尔特人", "格拉斯哥", "#018749", "#ffffff", "uel", 77),
    "124": ("rangers", "流浪者", "流浪者", "格拉斯哥", "#1b458f", "#ffffff", "uel", 76),
    "370": ("aberdeen", "阿伯丁", "阿伯丁", "阿伯丁", "#e30613", "#ffffff", "uecl", 71),
    "43": ("hearts", "哈茨", "哈茨", "爱丁堡", "#7f1d1d", "#ffffff", None, None),
    "903": ("hibernian", "希伯尼安", "希伯尼安", "爱丁堡", "#15803d", "#ffffff", None, None),
    "1519": ("dundee_utd", "邓迪联", "邓迪联", "邓迪", "#ea580c", "#111827", None, None),
    "511": ("dundee_fc", "邓迪 FC", "邓迪", "邓迪", "#1e3a8a", "#ffffff", None, None),
    "987": ("motherwell", "马瑟韦尔", "马瑟韦尔", "马瑟韦尔", "#d97706", "#7f1d1d", None, None),
    "2553": ("kilmarnock", "基尔马诺克", "基尔马诺", "基尔马诺克", "#1d4ed8", "#ffffff", None, None),
    "465": ("st_mirren", "圣米伦", "圣米伦", "佩斯利", "#111827", "#ffffff", None, None),
    "1241": ("livingston", "利文斯顿", "利文斯顿", "利文斯顿", "#facc15", "#111827", None, None),
    "1191": ("falkirk", "福尔柯克", "福尔柯克", "福尔柯克", "#1e3a8a", "#ffffff", None, None),

    # --- A1 (Austria, 12) ---
    "409": ("salzburg", "萨尔茨堡红牛", "萨尔茨堡", "萨尔茨堡", "#db0a40", "#ffffff", "uel", 76),
    "122": ("sturm_graz", "格拉茨风暴", "格拉茨", "格拉茨", "#111827", "#ffffff", "uel", 72),
    "170": ("rapid_wien", "维也纳快速", "维快速", "维也纳", "#007a3d", "#ffffff", "uecl", 72),
    "14": ("austria_wien", "奥地利维也纳", "奥维也纳", "维也纳", "#6d28d9", "#ffffff", None, None),
    "413": ("lask", "林茨 LASK", "林茨", "林茨", "#111827", "#ffffff", None, None),
    "4441": ("wolfsberger", "沃尔夫斯贝格", "沃尔夫斯", "沃尔夫斯贝格", "#111827", "#f8fafc", None, None),
    "2157": ("bw_linz", "林茨蓝白", "蓝白林茨", "林茨", "#1d4ed8", "#ffffff", None, None),
    "4467": ("hartberg", "哈特贝格", "哈特贝格", "哈特贝格", "#1d4ed8", "#ffffff", None, None),
    "3551": ("altach", "阿尔塔奇", "阿尔塔奇", "阿尔塔奇", "#111827", "#facc15", None, None),
    "2446": ("wsg_tirol", "蒂罗尔", "蒂罗尔", "因斯布鲁克", "#15803d", "#ffffff", None, None),
    "316": ("grazer_ak", "格拉茨 AK", "格拉茨AK", "格拉茨", "#dc2626", "#ffffff", None, None),
    "266": ("sv_ried", "里德", "里德", "里德", "#15803d", "#111827", None, None),

    # --- C1 (Switzerland, 12) ---
    "26": ("basel", "巴塞尔", "巴塞尔", "巴塞尔", "#e30613", "#003a70", "uel", 74),
    "452": ("young_boys", "伯尔尼年轻人", "年轻人", "伯尔尼", "#f6d100", "#000000", "uel", 73),
    "527": ("lausanne", "洛桑体育", "洛桑", "洛桑", "#00569c", "#ffffff", "uecl", 70),
    "2790": ("lugano", "卢加诺", "卢加诺", "卢加诺", "#111827", "#ffffff", None, None),
    "61": ("servette", "塞尔维特", "塞尔维特", "日内瓦", "#7f1d1d", "#ffffff", None, None),
    "260": ("fc_zurich", "苏黎世", "苏黎世", "苏黎世", "#1d4ed8", "#ffffff", None, None),
    "257": ("st_gallen", "圣加仑", "圣加仑", "圣加仑", "#15803d", "#ffffff", None, None),
    "434": ("luzern", "卢塞恩", "卢塞恩", "卢塞恩", "#1d4ed8", "#ffffff", None, None),
    "504": ("grasshopper", "草蜢", "草蜢", "苏黎世", "#2563eb", "#ffffff", None, None),
    "321": ("fc_sion", "锡永", "锡永", "锡永", "#dc2626", "#ffffff", None, None),
    "242": ("winterthur", "温特图尔", "温特图尔", "温特图尔", "#dc2626", "#ffffff", None, None),
    "938": ("fc_thun", "图恩", "图恩", "图恩", "#dc2626", "#ffffff", None, None),

    # --- SA1 (Saudi Pro League, 18 — AFC, NO UEFA comp!) ---
    "1114": ("al_hilal", "利雅得新月", "利雅新月", "利雅得", "#1d4ed8", "#ffffff", None, 81),
    "18544": ("al_nassr", "利雅得胜利", "利雅胜利", "利雅得", "#facc15", "#1e3a8a", None, 80),
    "8023": ("al_ittihad", "吉达联合", "吉达联合", "吉达", "#facc15", "#111827", None, 79),
    "18487": ("al_ahli_sa", "吉达国民", "吉达国民", "吉达", "#15803d", "#ffffff", None, 79),
    "26069": ("al_qadsiah", "卡迪西亚", "卡迪西亚", "胡拜尔", "#dc2626", "#facc15", None, 74),
    "9840": ("al_shabab", "利雅得青年", "利雅青年", "利雅得", "#111827", "#ffffff", None, None),
    "7732": ("al_ettifaq", "达曼协作", "达曼协作", "达曼", "#15803d", "#dc2626", None, None),
    "28844": ("al_taawoun", "布赖代合作", "合作", "布赖代", "#facc15", "#1d4ed8", None, None),
    "27221": ("al_fateh", "哈萨征服", "征服", "胡富夫", "#1d4ed8", "#ffffff", None, None),
    "6070": ("al_khaleej", "卡利杰", "卡利杰", "赛哈特", "#15803d", "#facc15", None, None),
    "50532": ("damac", "达马克", "达马克", "海米斯穆谢特", "#dc2626", "#facc15", None, None),
    "50531": ("al_fayha", "费哈", "费哈", "迈季迈阿", "#ea580c", "#1d4ed8", None, None),
    "31008": ("al_riyadh", "利雅得", "利雅得", "利雅得", "#dc2626", "#111827", None, None),
    "71665": ("al_okhdood", "阿科多", "阿科多", "奈季兰", "#1d4ed8", "#ffffff", None, None),
    "91427": ("al_kholood", "库鲁德", "库鲁德", "拉斯", "#dc2626", "#ffffff", None, None),
    "9131": ("al_hazem", "哈森姆", "哈森姆", "拉斯", "#facc15", "#1d4ed8", None, None),
    "32328": ("al_najma", "纳杰马", "纳杰马", "乌奈宰", "#15803d", "#ffffff", None, None),
    "34911": ("neom_sc", "新未来城体育", "新未来城", "塔布克", "#111827", "#f59e0b", None, None),
}

# English display names for clubs (used for entities.generated.ts / i18n reference)
CLUB_EN_CLEAN = {
    "galatasaray": "Galatasaray",
    "fenerbahce": "Fenerbahçe",
    "besiktas": "Beşiktaş",
    "trabzonspor": "Trabzonspor",
    "basaksehir": "Başakşehir FK",
    "samsunspor": "Samsunspor",
    "goztepe": "Göztepe",
    "eyupspor": "Eyüpspor",
    "kasimpasa": "Kasımpaşa",
    "rizespor": "Çaykur Rizespor",
    "alanyaspor": "Alanyaspor",
    "antalyaspor": "Antalyaspor",
    "konyaspor": "Konyaspor",
    "gaziantep_fk": "Gaziantep FK",
    "kayserispor": "Kayserispor",
    "karagumruk": "Fatih Karagümrük",
    "genclerbirligi": "Gençlerbirliği",
    "kocaelispor": "Kocaelispor",
    "club_brugge": "Club Brugge",
    "union_sg": "Union SG",
    "genk": "KRC Genk",
    "anderlecht": "RSC Anderlecht",
    "gent": "KAA Gent",
    "antwerp": "Royal Antwerp",
    "standard_liege": "Standard Liège",
    "charleroi": "Charleroi",
    "cercle_brugge": "Cercle Brugge",
    "mechelen": "KV Mechelen",
    "westerlo": "KVC Westerlo",
    "oh_leuven": "OH Leuven",
    "st_truiden": "Sint-Truiden",
    "zulte_waregem": "Zulte Waregem",
    "dender": "FCV Dender",
    "la_louviere": "RAAL La Louvière",
    "celtic": "Celtic",
    "rangers": "Rangers",
    "aberdeen": "Aberdeen",
    "hearts": "Hearts",
    "hibernian": "Hibernian",
    "dundee_utd": "Dundee United",
    "dundee_fc": "Dundee FC",
    "motherwell": "Motherwell",
    "kilmarnock": "Kilmarnock",
    "st_mirren": "St. Mirren",
    "livingston": "Livingston",
    "falkirk": "Falkirk",
    "salzburg": "RB Salzburg",
    "sturm_graz": "Sturm Graz",
    "rapid_wien": "Rapid Wien",
    "austria_wien": "Austria Wien",
    "lask": "LASK",
    "wolfsberger": "Wolfsberger AC",
    "bw_linz": "Blau-Weiß Linz",
    "hartberg": "TSV Hartberg",
    "altach": "SCR Altach",
    "wsg_tirol": "WSG Tirol",
    "grazer_ak": "Grazer AK",
    "sv_ried": "SV Ried",
    "basel": "FC Basel",
    "young_boys": "Young Boys",
    "lausanne": "Lausanne-Sport",
    "lugano": "FC Lugano",
    "servette": "Servette FC",
    "fc_zurich": "FC Zürich",
    "st_gallen": "St. Gallen",
    "luzern": "FC Luzern",
    "grasshopper": "Grasshopper",
    "fc_sion": "FC Sion",
    "winterthur": "FC Winterthur",
    "fc_thun": "FC Thun",
    "al_hilal": "Al-Hilal",
    "al_nassr": "Al-Nassr",
    "al_ittihad": "Al-Ittihad",
    "al_ahli_sa": "Al-Ahli",
    "al_qadsiah": "Al-Qadsiah",
    "al_shabab": "Al-Shabab",
    "al_ettifaq": "Al-Ettifaq",
    "al_taawoun": "Al-Taawoun",
    "al_fateh": "Al-Fateh",
    "al_khaleej": "Al-Khaleej",
    "damac": "Damac",
    "al_fayha": "Al-Fayha",
    "al_riyadh": "Al-Riyadh",
    "al_okhdood": "Al-Okhdood",
    "al_kholood": "Al-Kholood",
    "al_hazem": "Al-Hazem",
    "al_najma": "Al-Najma",
    "neom_sc": "Neom SC",
}

# Common country names -> Chinese
NAT_ZH = {
    "Türkiye": "土耳其", "Turkey": "土耳其",
    "Belgium": "比利时", "Scotland": "苏格兰", "Austria": "奥地利", "Switzerland": "瑞士",
    "Saudi Arabia": "沙特阿拉伯",
    "England": "英格兰", "Spain": "西班牙", "Italy": "意大利", "Germany": "德国", "France": "法国",
    "Netherlands": "荷兰", "Portugal": "葡萄牙", "Brazil": "巴西", "Argentina": "阿根廷",
    "Uruguay": "乌拉圭", "Colombia": "哥伦比亚", "Chile": "智利", "Ecuador": "厄瓜多尔",
    "Mexico": "墨西哥", "United States": "美国", "Canada": "加拿大", "Jamaica": "牙买加",
    "Croatia": "克罗地亚", "Serbia": "塞尔维亚", "Bosnia-Herzegovina": "波黑", "Slovenia": "斯洛文尼亚",
    "Slovakia": "斯洛伐克", "Czech Republic": "捷克", "Poland": "波兰", "Hungary": "匈牙利",
    "Romania": "罗马尼亚", "Bulgaria": "保加利亚", "Ukraine": "乌克兰", "Russia": "俄罗斯",
    "Greece": "希腊", "Cyprus": "塞浦路斯", "Albania": "阿尔巴尼亚", "Kosovo": "科索沃",
    "North Macedonia": "北马其顿", "Montenegro": "黑山", "Georgia": "格鲁吉亚", "Armenia": "亚美尼亚",
    "Denmark": "丹麦", "Norway": "挪威", "Sweden": "瑞典", "Finland": "芬兰", "Iceland": "冰岛",
    "Ireland": "爱尔兰", "Northern Ireland": "北爱尔兰", "Wales": "威尔士",
    "Nigeria": "尼日利亚", "Ghana": "加纳", "Senegal": "塞内加尔", "Morocco": "摩洛哥",
    "Algeria": "阿尔及利亚", "Tunisia": "突尼斯", "Egypt": "埃及", "Cameroon": "喀麦隆",
    "Cote d'Ivoire": "科特迪瓦", "Côte d'Ivoire": "科特迪瓦", "Mali": "马里",
    "Burkina Faso": "布基纳法索", "Guinea": "几内亚", "DR Congo": "民主刚果", "Congo": "刚果",
    "Gabon": "加蓬", "Gambia": "冈比亚", "Angola": "安哥拉", "Cape Verde": "佛得角",
    "South Africa": "南非", "Zambia": "赞比亚", "Zimbabwe": "津巴布韦", "Mozambique": "莫桑比克",
    "Japan": "日本", "Korea, South": "韩国", "South Korea": "韩国", "Iran": "伊朗",
    "Iraq": "伊拉克", "Australia": "澳大利亚", "New Zealand": "新西兰", "China": "中国",
    "Uzbekistan": "乌兹别克斯坦", "Jordan": "约旦", "Israel": "以色列", "Venezuela": "委内瑞拉",
    "Paraguay": "巴拉圭", "Peru": "秘鲁", "Costa Rica": "哥斯达黎加", "Panama": "巴拿马",
    "Honduras": "洪都拉斯", "Suriname": "苏里南", "Curaçao": "库拉索", "Haiti": "海地",
    "Togo": "多哥", "Benin": "贝宁", "Sierra Leone": "塞拉利昂", "Guinea-Bissau": "几内亚比绍",
    "Madagascar": "马达加斯加", "Azerbaijan": "阿塞拜疆", "Kazakhstan": "哈萨克斯坦",
    "Luxembourg": "卢森堡", "Liechtenstein": "列支敦士登", "Estonia": "爱沙尼亚",
    "Latvia": "拉脱维亚", "Lithuania": "立陶宛", "Belarus": "白俄罗斯", "Moldova": "摩尔多瓦",
    "Equatorial Guinea": "赤道几内亚", "Comoros": "科摩罗", "Mauritania": "毛里塔尼亚",
    "Kenya": "肯尼亚", "Tanzania": "坦桑尼亚", "Uganda": "乌干达", "Liberia": "利比里亚",
    "Libya": "利比亚", "Syria": "叙利亚", "Lebanon": "黎巴嫩", "Palestine": "巴勒斯坦",
    "Qatar": "卡塔尔", "UAE": "阿联酋", "United Arab Emirates": "阿联酋", "Bahrain": "巴林",
    "Kuwait": "科威特", "Oman": "阿曼", "Yemen": "也门", "Thailand": "泰国", "Indonesia": "印度尼西亚",
}

# Well-known stars Chinese names (exact match on Transfermarkt name)
STAR_ZH_NAMES = {
    "Victor Osimhen": "维克托·奥斯梅恩",
    "Mauro Icardi": "毛罗·伊卡尔迪",
    "Lucas Torreira": "卢卡斯·托雷拉",
    "Davinson Sánchez": "达文森·桑切斯",
    "Leroy Sané": "勒鲁瓦·萨内",
    "İlkay Gündoğan": "伊尔卡伊·京多安",
    "Gabriel Sara": "加布里埃尔·萨拉",
    "Barış Alper Yılmaz": "巴里斯·阿尔珀·伊尔马兹",
    "Fred": "弗雷德",
    "Ederson": "埃德森",
    "Youssef En-Nesyri": "优素福·恩-内斯里",
    "Sebastian Szymański": "塞巴斯蒂安·希曼斯基",
    "Anderson Talisca": "安德森·塔利斯卡",
    "Milan Škriniar": "米兰·什克里尼亚尔",
    "Çağlar Söyüncü": "恰拉尔·瑟云聚",
    "Sofyan Amrabat": "索菲扬·阿姆拉巴特",
    "Ciro Immobile": "奇罗·因莫比莱",
    "Rafa": "拉法·席尔瓦",
    "Orkun Kökçü": "奥尔昆·科克屈",
    "Gedson Fernandes": "热德松·费尔南德斯",
    "Cristiano Ronaldo": "克里斯蒂亚诺·罗纳尔多",
    "Karim Benzema": "卡里姆·本泽马",
    "N'Golo Kanté": "恩戈洛·坎特",
    "Sadio Mané": "萨迪奥·马内",
    "Riyad Mahrez": "里亚德·马赫雷斯",
    "Ivan Toney": "伊万·托尼",
    "Rúben Neves": "鲁本·内维斯",
    "Sergej Milinković-Savić": "谢尔盖·米林科维奇",
    "Aleksandar Mitrović": "亚历山大·米特罗维奇",
    "João Cancelo": "若昂·坎塞洛",
    "Kalidou Koulibaly": "卡利杜·库利巴利",
    "Yassine Bounou": "亚辛·布努",
    "Malcom": "马尔科姆",
    "Theo Hernández": "特奥·埃尔南德斯",
    "Darwin Núñez": "达尔文·努涅斯",
    "Fabinho": "法比尼奥",
    "Moussa Diaby": "穆萨·迪亚比",
    "Steven Bergwijn": "史蒂文·贝尔温",
    "Aymeric Laporte": "艾梅里克·拉波尔特",
    "Marcelo Brozović": "马塞洛·布罗佐维奇",
    "Otávio": "奥塔维奥",
    "Kingsley Coman": "金斯利·科曼",
    "João Félix": "若昂·菲利克斯",
    "Franck Kessié": "弗兰克·凯西",
    "Roger Ibañez": "罗热·伊巴涅斯",
    "Édouard Mendy": "爱德华·门迪",
    "Roberto Firmino": "罗伯托·菲尔米诺",
    "Pierre-Emerick Aubameyang": "皮埃尔-埃默里克·奥巴梅扬",
    "Nacho Fernández": "纳乔",
    "Mateo Retegui": "马泰奥·雷特吉",
    "Yannick Carrasco": "扬尼克·卡拉斯科",
    "Georginio Wijnaldum": "乔治尼奥·维纳尔杜姆",
    "Salem Al-Dawsari": "萨勒姆·达瓦萨里",
    "Alexandre Lacazette": "亚历山大·拉卡泽特",
    "Xherdan Shaqiri": "谢尔丹·沙奇里",
    "Hans Vanaken": "汉斯·瓦纳肯",
    "Christos Tzolis": "克里斯托斯·佐利斯",
    "Kasper Schmeichel": "卡斯帕·舒梅切尔",
    "Kyogo Furuhashi": "古桥亨梧",
    "Daizen Maeda": "前田大然",
    "Callum McGregor": "卡勒姆·麦格雷戈",
    "Cameron Carter-Vickers": "卡梅伦·卡特-维克斯",
    "James Tavernier": "詹姆斯·塔弗尼尔",
    "Jack Butland": "杰克·巴特兰",
    "Oscar Gloukh": "奥斯卡·格卢赫",
    "Karim Konaté": "卡里姆·科纳特",
    "Nicolas Seiwald": "尼古拉斯·赛瓦尔德",
}

ROLE_MAP = {
    "Goalkeeper": ("GK", "GK"),
    "Centre-Back": ("DEF", "CB"),
    "Left-Back": ("DEF", "LB"),
    "Right-Back": ("DEF", "RB"),
    "Defender": ("DEF", "CB"),
    "Defensive Midfield": ("MID", "DM"),
    "Central Midfield": ("MID", "CM"),
    "Attacking Midfield": ("MID", "CAM"),
    "Left Midfield": ("MID", "LM"),
    "Right Midfield": ("MID", "RM"),
    "Midfield": ("MID", "CM"),
    "Left Winger": ("FWD", "LW"),
    "Right Winger": ("FWD", "RW"),
    "Second Striker": ("FWD", "CAM"),
    "Centre-Forward": ("FWD", "ST"),
    "Attack": ("FWD", "ST"),
}


def compute_age(dob_str: str) -> int:
    if not dob_str:
        return 24
    try:
        y, m, d = (int(x) for x in dob_str[:10].split("-"))
        age = REF_DATE.year - y - ((REF_DATE.month, REF_DATE.day) < (m, d))
        return max(16, min(42, age))
    except Exception:
        return 24


def compute_ca_pa(mv_eur: int, highest_mv: int, age: int, league_code: str) -> tuple[int, int]:
    """Smooth log calibration matching existing Eredivisie/Primeira Liga CA scale."""
    eff_mv = max(mv_eur, int(highest_mv * 0.45) if age >= 30 else 0, 150_000)
    # €100M -> ~175, €50M -> ~163, €20M -> ~149, €10M -> ~138, €5M -> ~127, €2M -> ~113, €0.5M -> ~98
    raw = 104.0 + 16.5 * math.log10(max(0.15, eff_mv / 1_000_000.0) * 2.5)
    # Small adjustment for Saudi inflated values / older legends
    if league_code == "SA1" and age >= 32:
        raw += 6.0 if highest_mv >= 30_000_000 else 2.0
    elif age >= 33 and highest_mv >= 25_000_000:
        raw += 5.0
    ca = int(max(88, min(174, round(raw))))

    if age <= 19:
        pa = min(186, ca + 26)
    elif age <= 21:
        pa = min(182, ca + 19)
    elif age <= 23:
        pa = min(178, ca + 12)
    elif age <= 25:
        pa = min(176, ca + 6)
    else:
        pa = ca
    return ca, max(ca, pa)


def ts_str(s: str) -> str:
    return s.replace("\\", "\\\\").replace("'", "\\'")


def select_balanced_squad(players: list[dict], max_size: int = 24) -> list[dict]:
    """Select balanced real players (target 3 GK, 7 DEF, 6 MID, 5 FWD, fill up to max_size)."""
    if len(players) <= max_size:
        return sorted(players, key=lambda x: (-x["mv"], -x["ca"], x["en"]))

    targets = {"GK": 3, "DEF": 7, "MID": 6, "FWD": 5}
    chosen_ids = set()
    chosen: list[dict] = []

    ranked = sorted(players, key=lambda x: (-x["mv"], -x["ca"], x["en"]))
    for pos, tgt in targets.items():
        cnt = 0
        for p in ranked:
            if p["pid"] in chosen_ids or p["pos"] != pos:
                continue
            chosen.append(p)
            chosen_ids.add(p["pid"])
            cnt += 1
            if cnt >= tgt:
                break

    for p in ranked:
        if len(chosen) >= max_size:
            break
        if p["pid"] in chosen_ids:
            continue
        chosen.append(p)
        chosen_ids.add(p["pid"])

    pos_order = {"GK": 0, "DEF": 1, "MID": 2, "FWD": 3}
    chosen.sort(key=lambda x: (pos_order[x["pos"]], -x["mv"], -x["ca"]))
    return chosen


def assign_shirt_numbers(squad: list[dict]) -> list[int]:
    used = set()
    nums = []
    for p in squad:
        prefs = (
            [1, 12, 13, 22, 23, 25]
            if p["pos"] == "GK"
            else [2, 3, 4, 5, 6, 15, 19, 24, 26, 28, 30, 32, 33, 34, 35]
            if p["pos"] == "DEF"
            else [8, 6, 10, 14, 16, 18, 20, 21, 27, 29, 31, 36]
            if p["pos"] == "MID"
            else [9, 7, 11, 17, 19, 20, 29, 45, 77, 99]
        )
        pick = next((n for n in prefs if n not in used), None)
        if pick is None:
            pick = next(n for n in range(1, 100) if n not in used)
        used.add(pick)
        nums.append(pick)
    return nums


def main() -> None:
    with gzip.open(CACHE_DIR / "clubs.csv.gz", "rt", encoding="utf-8") as f:
        all_clubs = list(csv.DictReader(f))

    clubs_by_league: dict[str, list[dict]] = defaultdict(list)
    active_club_ids = set()
    for c in all_clubs:
        lc = c.get("domestic_competition_id", "")
        if lc in LEAGUE_META and c.get("last_season") == "2025":
            clubs_by_league[lc].append(c)
            active_club_ids.add(c["club_id"])

    # Load all players belonging to active clubs (last_season == '2025', fallback '2024' only if squad < 18)
    p_2025: dict[str, list[dict]] = defaultdict(list)
    p_2024: dict[str, list[dict]] = defaultdict(list)
    with gzip.open(CACHE_DIR / "players.csv.gz", "rt", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            cid = r.get("current_club_id", "")
            if cid not in active_club_ids:
                continue
            ls = r.get("last_season", "")
            if ls not in ("2025", "2024"):
                continue
            en_name = (r.get("name") or "").strip()
            if not en_name:
                continue
            lc = r.get("current_club_domestic_competition_id", "")
            if lc not in LEAGUE_META:
                continue
            mv = int(float(r["market_value_in_eur"])) if r.get("market_value_in_eur") else 0
            hmv = int(float(r["highest_market_value_in_eur"])) if r.get("highest_market_value_in_eur") else 0
            age = compute_age(r.get("date_of_birth", ""))
            pos, role = ROLE_MAP.get(r.get("sub_position") or r.get("position") or "", ROLE_MAP.get(r.get("position") or "", ("MID", "CM")))
            ca, pa = compute_ca_pa(mv, hmv, age, lc)
            foot_raw = (r.get("foot") or "").lower()
            foot = "L" if foot_raw == "left" else "R" if foot_raw == "right" else "Both" if foot_raw == "both" else None
            nat_en = (r.get("country_of_citizenship") or "").strip()
            nat_zh = NAT_ZH.get(nat_en, nat_en or "未知")
            zh_name = STAR_ZH_NAMES.get(en_name, en_name)
            entry = {
                "pid": r["player_id"],
                "en": en_name,
                "zh": zh_name,
                "pos": pos,
                "role": role,
                "age": age,
                "nat": nat_zh,
                "ca": ca,
                "pa": pa,
                "mv": mv,
                "hmv": hmv,
                "foot": foot,
                "has_contract": bool(r.get("contract_expiration_date")),
            }
            if ls == "2025":
                p_2025[cid].append(entry)
            else:
                p_2024[cid].append(entry)

    report = {"leagues": {}, "totalClubs": 0, "totalPlayers": 0, "withMarketValue": 0, "withContract": 0, "clubEnMap": {}}

    for lc, (fname, export_name, zh_country, league_en, _ucl, _uel, _uecl, rep_floor, rep_cap) in LEAGUE_META.items():
        clubs = clubs_by_league[lc]
        # Compute total real squad MV for reputation scaling
        club_mv_totals = {}
        club_squads = {}
        for c in clubs:
            cid = c["club_id"]
            pool = list(p_2025[cid])
            if len(pool) < 18:
                seen_p = {x["pid"] for x in pool}
                for fb in sorted(p_2024[cid], key=lambda x: -x["mv"]):
                    if fb["pid"] not in seen_p:
                        pool.append(fb)
                        seen_p.add(fb["pid"])
                    if len(pool) >= 20:
                        break
            squad = select_balanced_squad(pool, max_size=24)
            club_squads[cid] = squad
            club_mv_totals[cid] = sum(x["mv"] for x in pool) or 1_000_000

        max_mv = max(club_mv_totals.values())
        min_mv = min(club_mv_totals.values())

        def calc_rep(cid: str) -> int:
            info = CLUB_INFO[cid]
            if info[7] is not None:
                return info[7]
            if max_mv <= min_mv:
                return (rep_floor + rep_cap) // 2
            ratio = (math.log10(club_mv_totals[cid]) - math.log10(min_mv)) / max(0.001, (math.log10(max_mv) - math.log10(min_mv)))
            return int(max(rep_floor, min(rep_cap - 2, round(rep_floor + ratio * (rep_cap - 3 - rep_floor)))))

        clubs_sorted = sorted(clubs, key=lambda c: (-calc_rep(c["club_id"]), -club_mv_totals[c["club_id"]]))

        lines = [
            "import { makeClubSeed, type RealClubSeed } from './types';",
            "",
            f"// Auto-generated from dcaribou/transfermarkt-datasets ({lc} · {league_en}, 2025/26 active clubs & players).",
            f"export const {export_name}: RealClubSeed[] = [",
        ]

        l_players = 0
        l_mv = 0
        l_ct = 0
        for c in clubs_sorted:
            cid = c["club_id"]
            gid, zh_name, zh_short, zh_city, p_col, s_col, euro_comp, _ = CLUB_INFO[cid]
            rep = calc_rep(cid)
            cap_raw = re.sub(r"[^0-9]", "", c.get("stadium_seats") or "")
            cap = int(cap_raw) if cap_raw and int(cap_raw) >= 1500 else 12000
            stadium = (c.get("stadium_name") or f"{CLUB_EN_CLEAN[gid]} Stadium").strip()
            squad = club_squads[cid]
            nums = assign_shirt_numbers(squad)
            report["clubEnMap"][gid] = CLUB_EN_CLEAN[gid]

            lines.append("  makeClubSeed({")
            lines.append(f"    id: '{gid}',")
            lines.append(f"    name: '{ts_str(zh_name)}',")
            lines.append(f"    shortName: '{ts_str(zh_short)}',")
            lines.append(f"    country: '{zh_country}',")
            lines.append(f"    city: '{ts_str(zh_city)}',")
            lines.append(f"    stadiumName: '{ts_str(stadium)}',")
            lines.append(f"    stadiumCapacity: {cap},")
            lines.append(f"    foundedYear: 1920,")
            lines.append(f"    primaryColor: '{p_col}',")
            lines.append(f"    secondaryColor: '{s_col}',")
            lines.append(f"    reputation: {rep},")
            if euro_comp:
                lines.append(f"    europeanComp: '{euro_comp}',")
            if lc == "SA1" and rep >= 79:
                # Realistic Saudi PIF spending power
                lines.append(f"    transferBudget: {45_000_000 if rep >= 80 else 35_000_000},")
                lines.append(f"    balance: {95_000_000 if rep >= 80 else 75_000_000},")
            lines.append("    stars: [")
            for p, num in zip(squad, nums):
                l_players += 1
                if p["mv"] > 0:
                    l_mv += 1
                if p["has_contract"]:
                    l_ct += 1
                parts = [
                    f"name: '{ts_str(p['zh'])}'",
                    f"englishName: '{ts_str(p['en'])}'",
                    f"pos: '{p['pos']}'",
                    f"primaryRole: '{p['role']}'",
                    f"age: {p['age']}",
                    f"nat: '{ts_str(p['nat'])}'",
                    f"ca: {p['ca']}",
                ]
                if p["pa"] > p["ca"]:
                    parts.append(f"pa: {p['pa']}")
                parts.append(f"num: {num}")
                if p["foot"]:
                    parts.append(f"foot: '{p['foot']}'")
                if p["nat"] == zh_country:
                    parts.append("clubTrained: true")
                lines.append("      { " + ", ".join(parts) + " },")
            lines.append("    ]")
            lines.append("  }),")
        lines.append("];")
        lines.append("")

        out_path = LEAGUES_DIR / fname
        out_path.write_text("\n".join(lines), encoding="utf-8")
        report["leagues"][lc] = {
            "file": fname,
            "export": export_name,
            "clubs": len(clubs_sorted),
            "players": l_players,
            "withMarketValue": l_mv,
            "withContract": l_ct,
        }
        report["totalClubs"] += len(clubs_sorted)
        report["totalPlayers"] += l_players
        report["withMarketValue"] += l_mv
        report["withContract"] += l_ct
        print(f"Wrote {fname}: {len(clubs_sorted)} clubs, {l_players} real players (MV={l_mv}, contract={l_ct})")

    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"TOTAL: {report['totalClubs']} clubs, {report['totalPlayers']} real players (MV={report['withMarketValue']}, contract={report['withContract']})")


if __name__ == "__main__":
    main()
