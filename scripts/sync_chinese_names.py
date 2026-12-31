#!/usr/bin/env python3
"""
Fill real Simplified Chinese player names in src/data/leagues/{turkey,belgium,scotland,austria,switzerland,saudi}.ts
from Wikidata (P106 = Q937857 association football player), preferring zh-hans -> zh-cn -> zh.
Updates both `name` in the league files and `PLAYER_ZH_TO_EN` in src/i18n/entities.generated.ts.
"""
from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEAGUES_DIR = ROOT / "src/data/leagues"
TARGET_FILES = ["turkey.ts", "belgium.ts", "scotland.ts", "austria.ts", "switzerland.ts", "saudi.ts"]
UA = "FM27MobileOpenSource/3.1 (https://github.com/whalefallya-cloud/football-manager-mobile)"


def has_cjk(s: str) -> bool:
    return any("\u4e00" <= ch <= "\u9fff" for ch in s)


def query_batch(names: list[str]) -> dict[str, str]:
    escaped = []
    for n in names:
        clean = n.replace("\\", "\\\\").replace('"', '\\"')
        escaped.append(f'"{clean}"@en')
    values = " ".join(escaped)
    q = f"""
SELECT ?enLabel ?zhLabel ?lang WHERE {{
  VALUES ?enLabel {{ {values} }}
  ?item rdfs:label ?enLabel ;
        wdt:P106 wd:Q937857 ;
        rdfs:label ?zhLabel .
  BIND(LANG(?zhLabel) AS ?lang)
  FILTER(?lang IN ("zh-hans", "zh-cn", "zh", "zh-sg"))
}}
"""
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    # Rank: zh-hans (0) > zh-cn (1) > zh-sg (2) > zh (3)
    rank = {"zh-hans": 0, "zh-cn": 1, "zh-sg": 2, "zh": 3}
    best: dict[str, tuple[int, str]] = {}
    for row in data.get("results", {}).get("bindings", []):
        en = row["enLabel"]["value"]
        zh = row["zhLabel"]["value"].strip()
        lang = row["lang"]["value"]
        if not has_cjk(zh):
            continue
        # Strip disambiguation suffix like "(足球运动员)" if present
        zh = re.sub(r"\s*[（(][^）)]*[）)]\s*$", "", zh).strip()
        if not zh:
            continue
        r = rank.get(lang, 9)
        if en not in best or r < best[en][0]:
            best[en] = (r, zh)
    return {k: v[1] for k, v in best.items()}


def ts_escape(s: str) -> str:
    return s.replace("\\", "\\\\").replace("'", "\\'")


def main() -> None:
    need: set[str] = set()
    for fn in TARGET_FILES:
        txt = (LEAGUES_DIR / fn).read_text(encoding="utf-8")
        for m in re.finditer(r"name:\s*'((?:\\'|[^'])+)',\s*englishName:\s*'((?:\\'|[^'])+)'", txt):
            cn = m.group(1).replace("\\'", "'")
            en = m.group(2).replace("\\'", "'")
            if not has_cjk(cn):
                need.add(en)

    names = sorted(need)
    print(f"Querying Wikidata for {len(names)} players without Chinese names...")
    mapping: dict[str, str] = {}
    batch_size = 75
    for i in range(0, len(names), batch_size):
        chunk = names[i : i + batch_size]
        try:
            got = query_batch(chunk)
            mapping.update(got)
            print(f"  Batch {i // batch_size + 1}/{(len(names) + batch_size - 1) // batch_size}: +{len(got)} (total {len(mapping)})")
        except Exception as e:
            print(f"  Batch {i // batch_size + 1} error: {e}")
        time.sleep(0.35)

    # Also query English Wikipedia page titles -> Wikidata Chinese labels using mwapi for misses?
    # Keep first pass fast & clean; apply exact matches to the 6 files.
    updated_total = 0
    zh_to_en_add: dict[str, str] = {}
    for fn in TARGET_FILES:
        p = LEAGUES_DIR / fn
        txt = p.read_text(encoding="utf-8")
        cnt = 0

        def repl(m: re.Match) -> str:
            nonlocal cnt
            cn = m.group(1).replace("\\'", "'")
            en = m.group(2).replace("\\'", "'")
            if has_cjk(cn) or en not in mapping:
                return m.group(0)
            zh = mapping[en]
            cnt += 1
            zh_to_en_add[zh] = en
            return f"name: '{ts_escape(zh)}', englishName: '{ts_escape(en)}'"

        new_txt = re.sub(r"name:\s*'((?:\\'|[^'])+)',\s*englishName:\s*'((?:\\'|[^'])+)'", repl, txt)
        if cnt:
            p.write_text(new_txt, encoding="utf-8")
        updated_total += cnt
        print(f"  Updated {fn}: {cnt} players -> Chinese")

    # Sync new Chinese names into PLAYER_ZH_TO_EN in src/i18n/entities.generated.ts
    ent_path = ROOT / "src/i18n/entities.generated.ts"
    ent = ent_path.read_text(encoding="utf-8")
    m_pl = re.search(r"(export const PLAYER_ZH_TO_EN: Record<string, string> = \{.*?)(^\};)", ent, re.S | re.M)
    existing = set(re.findall(r'"([^"]+)":', m_pl.group(1)))
    add_lines = [
        f'  "{k.replace(chr(34), chr(92) + chr(34))}": "{v.replace(chr(34), chr(92) + chr(34))}",'
        for k, v in sorted(zh_to_en_add.items())
        if k not in existing
    ]
    if add_lines:
        body = m_pl.group(1).rstrip()
        if not body.endswith(","):
            body += ","
        ent = body + "\n" + "\n".join(add_lines) + "\n" + ent[m_pl.start(2):]
        ent_path.write_text(ent, encoding="utf-8")
    print(f"Done! Filled {updated_total} real Wikidata Chinese names (+{len(add_lines)} PLAYER_ZH_TO_EN entries).")


if __name__ == "__main__":
    main()
