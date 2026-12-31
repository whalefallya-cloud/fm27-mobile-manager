#!/usr/bin/env python3
"""
One-click local Facepack generator for Football Manager Mobile (FM27).

Important:
- This script contains NO portrait images and commits nothing to git.
- Output defaults to `local-facepack/fm27-facepack.zip` (gitignored).
- Uses `ZIP_STORED` (uncompressed container around already-compressed WebP/JPG images)
  so importing on iOS/Android WebView is instant and compatible with iOS 14-18.
- Pass `--serve` to expose a temporary LAN URL with CORS so your iPhone can import
  the facepack over home Wi-Fi in one tap.

Examples:
  python scripts/build_facepack.py --tm-players path/to/players.csv.gz
  python scripts/build_facepack.py --tm-players path/to/players.csv.gz --club sporting_cp arsenal --serve
  python scripts/build_facepack.py --tm-players path/to/players.csv.gz --limit 120 --serve
"""
import argparse
import concurrent.futures
import csv
import functools
import glob
import gzip
import http.server
import io
import json
import os
import re
import socket
import unicodedata
import urllib.request
import zipfile
from collections import defaultdict

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DEFAULT_TM_URL = 'https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/players.csv.gz'

# Common naming differences between game seeds and Transfermarkt
ALIASES = {
    'gabriel magalhaes': ['gabriel', 'gabriel dos santos magalhaes'],
    'alisson becker': ['alisson'],
    'andy robertson': ['andrew robertson'],
    'alex grimaldo': ['alejandro grimaldo'],
    'kim min jae': ['min jae kim'],
    'lee kang in': ['kang in lee'],
    'hwang in beom': ['in beom hwang'],
    'son heung min': ['heung min son'],
    'nico o reilly': ['nico oreilly'],
    'illia zabarnyi': ['ilya zabarnyi'],
    'nicolas gonzalez': ['nico gonzalez'],
    'albert gudmundsson': ['albert guomundsson'],
    'emanuel emegha': ['emanuel emegha'],
}


def norm_key(raw: str) -> str:
    if not raw:
        return ''
    s = unicodedata.normalize('NFKD', raw)
    s = ''.join(ch for ch in s if not unicodedata.combining(ch))
    s = s.lower()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s


def norm_space(raw: str) -> str:
    return norm_key(raw).replace('-', ' ')


def load_zh_to_en() -> dict:
    mapping = {}
    path = os.path.join(ROOT, 'src', 'i18n', 'entities.generated.ts')
    if not os.path.exists(path):
        return mapping
    with open(path, 'r', encoding='utf-8') as f:
        txt = f.read()
    m = re.search(r'export const PLAYER_ZH_TO_EN[^=]*=\s*\{(.*?)\n\};', txt, re.S)
    if m:
        for k, v in re.findall(r'["\']([^"\']+)["\']\s*:\s*["\']([^"\']+)["\']', m.group(1)):
            mapping[k] = v
    return mapping


def parse_game_players(zh_to_en: dict, club_filter: set[str] | None = None) -> list[dict]:
    players = []
    seen = set()

    def add_player(zh: str, en: str, cid: str, age: int | None, ca: int, bn: str):
        key = norm_key(en)
        if not key or key in seen:
            return
        seen.add(key)
        players.append({
            'key': key,
            'zh': zh,
            'en': en,
            'clubId': cid,
            'age': age,
            'ca': ca,
            'file': bn,
        })

    # 1. Standard object seeds across src/data/leagues/*.ts
    league_files = sorted(glob.glob(os.path.join(ROOT, 'src', 'data', 'leagues', '*.ts')))
    for path in league_files:
        bn = os.path.basename(path)
        if bn in ('types.ts', 'index.ts', 'realCareerHistory.ts', 'clubHonours.ts'):
            continue
        with open(path, 'r', encoding='utf-8') as f:
            content = f.read()

        # Tuple format used by englandSupplement.ts
        if bn == 'englandSupplement.ts':
            for m_club in re.finditer(r"(\w+):\s*rows\(\[(.*?)\]\)", content, re.S):
                cid = m_club.group(1)
                if club_filter and cid not in club_filter:
                    continue
                for row in re.finditer(
                    r"\[\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'(?:GK|DEF|MID|FWD)'\s*,\s*'[^']+'\s*,\s*(\d+)\s*,\s*'[^']+'\s*,\s*(\d+)",
                    m_club.group(2),
                ):
                    add_player(row.group(1), row.group(2), cid, int(row.group(3)), int(row.group(4)), bn)
            continue

        # Walk club sections to capture club id when available
        club_splits = re.split(r"(?=makeClubSeed\(\{|id:\s*'[a-z0-9_]+',\s*\n\s*name:)", content)
        for chunk in club_splits:
            cm = re.search(r"id:\s*'([a-z0-9_]+)'", chunk)
            cid = cm.group(1) if cm else ''
            if club_filter and cid not in club_filter:
                continue
            for bm in re.finditer(r"\{[^{}]*\bpos:\s*'(?:GK|DEF|MID|FWD)'[^{}]*\}", chunk, re.S):
                blk = bm.group(0)
                nm = re.search(r"\bname:\s*'([^']+)'", blk)
                if not nm:
                    continue
                en_m = re.search(r"\benglishName:\s*'([^']+)'", blk)
                age_m = re.search(r"\bage:\s*(\d+)", blk)
                ca_m = re.search(r"\bca:\s*(\d+)", blk)
                zh = nm.group(1)
                en = en_m.group(1) if en_m else zh_to_en.get(zh, zh)
                add_player(zh, en, cid, int(age_m.group(1)) if age_m else None, int(ca_m.group(1)) if ca_m else 0, bn)

    # 2. Named free-agent stars in worldGenerator.ts
    wg_path = os.path.join(ROOT, 'src', 'data', 'worldGenerator.ts')
    if not club_filter and os.path.exists(wg_path):
        with open(wg_path, 'r', encoding='utf-8') as f:
            wg = f.read()
        for bm in re.finditer(r"\{[^{}]*englishName:\s*'([^']+)'[^{}]*pos:\s*'(?:GK|DEF|MID|FWD)'[^{}]*\}", wg, re.S):
            blk = bm.group(0)
            nm = re.search(r"\bname:\s*'([^']+)'", blk)
            en = bm.group(1)
            age_m = re.search(r"\bage:\s*(\d+)", blk)
            ca_m = re.search(r"\bca:\s*(\d+)", blk)
            add_player(nm.group(1) if nm else en, en, '', int(age_m.group(1)) if age_m else None, int(ca_m.group(1)) if ca_m else 0, 'worldGenerator.ts')

    return players


def load_tm_players(tm_path: str) -> dict[str, list[dict]]:
    if not os.path.exists(tm_path):
        os.makedirs(os.path.dirname(tm_path), exist_ok=True)
        print(f'Downloading players.csv.gz from {DEFAULT_TM_URL} ...')
        req = urllib.request.Request(DEFAULT_TM_URL, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=60) as resp, open(tm_path, 'wb') as out:
            out.write(resp.read())

    by_name = defaultdict(list)
    with gzip.open(tm_path, 'rt', encoding='utf-8') as f:
        for row in csv.DictReader(f):
            url = (row.get('image_url') or '').strip()
            if not url or 'default' in url.lower():
                continue
            for cand_name in (
                row.get('name', ''),
                f"{row.get('first_name', '')} {row.get('last_name', '')}".strip(),
            ):
                k = norm_space(cand_name)
                if k:
                    by_name[k].append(row)
    return by_name


def approx_age(dob: str | None) -> int | None:
    if not dob or len(dob) < 4:
        return None
    try:
        return 2026 - int(dob[:4])
    except ValueError:
        return None


def find_tm_match(player: dict, tm_by_name: dict[str, list[dict]]) -> dict | None:
    ns = norm_space(player['en'])
    lookup_keys = [ns]
    if ns in ALIASES:
        lookup_keys.extend(ALIASES[ns])
    toks = ns.split()
    if len(toks) == 2:
        # Handle East Asian reversed order (e.g. Kim Min-jae <-> Min-jae Kim)
        lookup_keys.append(f'{toks[1]} {toks[0]}')
    elif len(toks) >= 3:
        lookup_keys.append(f'{toks[0]} {toks[-1]}')
        lookup_keys.append(f'{" ".join(toks[1:])} {toks[0]}')
        lookup_keys.append(f'{toks[-1]} {" ".join(toks[:-1])}')

    cands = []
    for k in lookup_keys:
        if k in tm_by_name:
            cands.extend(tm_by_name[k])
    if not cands:
        return None

    uniq = list({c['player_id']: c for c in cands}.values())
    best = sorted(
        uniq,
        key=lambda c: (
            int(c.get('last_season') or 0) >= 2024,
            -abs((approx_age(c.get('date_of_birth')) or 25) - (player['age'] or 25)),
            int(c.get('market_value_in_eur') or 0),
        ),
        reverse=True,
    )[0]
    ba = approx_age(best.get('date_of_birth'))
    if player['age'] and ba and abs(ba - player['age']) > 4:
        return None
    return best


def fetch_and_compress(url: str, size: int, quality: int, has_pillow: bool) -> tuple[bytes, str] | None:
    try:
        req = urllib.request.Request(
            url,
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'},
        )
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = resp.read()
            ctype = (resp.headers.get('Content-Type') or '').lower()
        if not raw or len(raw) < 256:
            return None
        if has_pillow:
            from PIL import Image, ImageEnhance, ImageFilter, ImageOps
            src = Image.open(io.BytesIO(raw)).convert('RGBA')
            alpha_min = src.getchannel('A').getextrema()[0]
            if alpha_min < 220:
                # Transparent cutout (e.g. PNG): clean dark slate studio backdrop
                canvas = Image.new('RGB', (size, size), (30, 41, 59))
            else:
                # Opaque portrait: Gaussian-blurred scaled-cover backdrop for seamless edges
                rgb_src = src.convert('RGB')
                bg = ImageOps.fit(
                    rgb_src,
                    (size, size),
                    method=Image.Resampling.LANCZOS,
                    centering=(0.5, 0.35),
                )
                bg = bg.filter(ImageFilter.GaussianBlur(radius=10))
                canvas = ImageEnhance.Brightness(bg).enhance(0.88)

            # Fit full head + hair + neck + shoulders with subtle breathing room (~92% height)
            inner = max(32, int(round(size * 0.92)))
            src.thumbnail((inner, inner), Image.Resampling.LANCZOS)

            # Feather left/right edges softly (~6px) so there is no hard vertical seam
            fg_w, fg_h = src.size
            fade = max(4, int(round(fg_w * 0.08)))
            mask = src.getchannel('A').copy()
            if alpha_min >= 220:
                ramp = Image.new('L', (fg_w, fg_h), 255)
                px = ramp.load()
                for x in range(fade):
                    a = int(round(255 * (x + 1) / (fade + 1)))
                    for y in range(fg_h):
                        px[x, y] = a
                        px[fg_w - 1 - x, y] = a
                # Subtle top fade too
                top_fade = max(3, int(round(fg_h * 0.05)))
                for y in range(top_fade):
                    a = int(round(255 * (y + 1) / (top_fade + 1)))
                    for x in range(fg_w):
                        if a < px[x, y]:
                            px[x, y] = a
                mask = ramp

            paste_x = (size - fg_w) // 2
            paste_y = max(2, int(round((size - fg_h) * 0.65)))
            canvas.paste(src.convert('RGB'), (paste_x, paste_y), mask)
            buf = io.BytesIO()
            canvas.save(buf, format='WEBP', quality=quality, method=4)
            return buf.getvalue(), 'webp'
        ext = 'png' if 'png' in ctype else 'webp' if 'webp' in ctype else 'jpg'
        return raw, ext
    except Exception:
        return None


def get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return '127.0.0.1'


class CorsHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description='Build local FM27 facepack ZIP (never committed to git).')
    parser.add_argument('--tm-players', default=os.path.join(ROOT, 'local-facepack', 'players.csv.gz'))
    parser.add_argument('--out', default=os.path.join(ROOT, 'local-facepack', 'fm27-facepack.zip'))
    parser.add_argument('--size', type=int, default=128)
    parser.add_argument('--quality', type=int, default=78)
    parser.add_argument('--workers', type=int, default=12)
    parser.add_argument('--limit', type=int, default=0, help='Optional limit (top players by CA) for quick preview.')
    parser.add_argument('--club', nargs='*', help='Optional club ID filter (e.g. sporting_cp arsenal).')
    parser.add_argument('--serve', action='store_true', help='Serve the generated ZIP over LAN with CORS for iPhone.')
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()

    try:
        import PIL  # noqa: F401
        has_pillow = True
    except ImportError:
        has_pillow = False
        print('Pillow not installed; keeping original JPEG/PNG bytes (install Pillow for smaller WebP).')

    zh_to_en = load_zh_to_en()
    club_filter = set(args.club) if args.club else None
    players = parse_game_players(zh_to_en, club_filter)
    players.sort(key=lambda p: -p['ca'])
    if args.limit > 0:
        players = players[: args.limit]
    print(f'Loaded {len(players)} unique game players.')

    tm_by_name = load_tm_players(args.tm_players)
    tasks = []
    for p in players:
        hit = find_tm_match(p, tm_by_name)
        if hit:
            tasks.append((p, hit['image_url']))
    print(f'Matched {len(tasks)} / {len(players)} ({len(tasks) / max(1, len(players)) * 100:.1f}%) real portraits.')

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    ok_count = 0
    total_bytes = 0
    with zipfile.ZipFile(args.out, 'w', compression=zipfile.ZIP_STORED) as zf:
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            future_map = {
                ex.submit(fetch_and_compress, url, args.size, args.quality, has_pillow): p
                for p, url in tasks
            }
            for fut in concurrent.futures.as_completed(future_map):
                p = future_map[fut]
                res = fut.result()
                if not res:
                    continue
                data, ext = res
                zf.writestr(f'{p["key"]}.{ext}', data)
                ok_count += 1
                total_bytes += len(data)
                if ok_count % 200 == 0:
                    print(f'  Packed {ok_count}/{len(tasks)} ({total_bytes / 1024 / 1024:.1f} MB)...')

        manifest = {
            'version': 1,
            'count': ok_count,
            'totalBytes': total_bytes,
            'format': 'webp' if has_pillow else 'original',
        }
        zf.writestr('manifest.json', json.dumps(manifest, indent=2))

    size_mb = os.path.getsize(args.out) / 1024 / 1024
    print(f'\nDONE: {ok_count} portraits packed into {args.out} ({size_mb:.2f} MB, ZIP_STORED).')

    if args.serve:
        serve_dir = os.path.dirname(os.path.abspath(args.out))
        fname = os.path.basename(args.out)
        ip = get_lan_ip()
        print(f'\nLAN URL for iPhone / browser one-tap import:')
        print(f'  http://{ip}:{args.port}/{fname}')
        print(f'Localhost URL:')
        print(f'  http://localhost:{args.port}/{fname}')
        print('Press Ctrl+C to stop server.')
        handler = functools.partial(CorsHandler, directory=serve_dir)
        with http.server.ThreadingHTTPServer(('0.0.0.0', args.port), handler) as httpd:
            httpd.serve_forever()


if __name__ == '__main__':
    main()
