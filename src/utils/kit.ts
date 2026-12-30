/**
 * REQ-E5 kit identity: a club's shirt must be recognisable at broadcast
 * distance — pattern (stripes / hoops / halves / sash / sleeves / solid)
 * plus body, accent, shorts and socks colours.
 *
 * Famous kits are pinned by club id (Arsenal's white sleeves, Celtic's
 * hoops, Ajax's chest band...). Everything else derives from the club's
 * crest pattern + colours, with a contrast guard so a pattern never
 * collapses into an invisible same-colour shirt.
 */
import type { Club } from '../types/game';

export type KitPattern =
  | 'solid'
  | 'stripes'
  | 'hoops'
  | 'halves'
  | 'sash'
  | 'sleeves'
  | 'band';

export interface KitSpec {
  pattern: KitPattern;
  /** Main shirt body colour. */
  body: string;
  /** Pattern / sleeve / trim colour. */
  accent: string;
  shorts: string;
  socks: string;
}

/** Pinned famous kits: [pattern, body, accent, shorts, socks]. */
const PINNED: Record<string, [KitPattern, string, string, string, string]> = {
  arsenal: ['sleeves', '#ef0107', '#ffffff', '#ffffff', '#ef0107'],
  liverpool: ['solid', '#c8102e', '#f6eb61', '#c8102e', '#c8102e'],
  chelsea: ['solid', '#034694', '#ffffff', '#034694', '#ffffff'],
  man_city: ['solid', '#6cabdd', '#ffffff', '#ffffff', '#6cabdd'],
  man_utd: ['solid', '#da291c', '#ffffff', '#ffffff', '#111111'],
  tottenham: ['solid', '#ffffff', '#132257', '#132257', '#ffffff'],
  newcastle: ['stripes', '#ffffff', '#241f20', '#241f20', '#241f20'],
  everton: ['solid', '#003399', '#ffffff', '#ffffff', '#003399'],
  west_ham: ['sleeves', '#7a263a', '#1bb1e7', '#ffffff', '#7a263a'],
  brighton: ['stripes', '#0057b8', '#ffffff', '#0057b8', '#0057b8'],
  southampton: ['stripes', '#d71920', '#ffffff', '#111111', '#d71920'],
  real_madrid: ['solid', '#ffffff', '#febe10', '#ffffff', '#ffffff'],
  barcelona: ['stripes', '#a50044', '#004d98', '#004d98', '#a50044'],
  atletico: ['stripes', '#cb3524', '#ffffff', '#cb3524', '#cb3524'],
  sevilla: ['solid', '#ffffff', '#f43333', '#ffffff', '#ffffff'],
  valencia: ['solid', '#ffffff', '#111111', '#111111', '#ffffff'],
  inter: ['stripes', '#0068a8', '#111111', '#111111', '#111111'],
  ac_milan: ['stripes', '#fb090b', '#111111', '#ffffff', '#111111'],
  juventus: ['stripes', '#ffffff', '#111111', '#111111', '#ffffff'],
  napoli: ['solid', '#12a0d7', '#ffffff', '#ffffff', '#12a0d7'],
  roma: ['solid', '#8e1f2f', '#f0bc42', '#8e1f2f', '#8e1f2f'],
  lazio: ['solid', '#87d8f7', '#ffffff', '#ffffff', '#87d8f7'],
  atalanta: ['stripes', '#1e71b8', '#111111', '#111111', '#1e71b8'],
  bayern: ['solid', '#dc052d', '#ffffff', '#dc052d', '#dc052d'],
  dortmund: ['solid', '#fde100', '#111111', '#111111', '#fde100'],
  psg: ['band', '#004170', '#ffffff', '#004170', '#004170'],
  ajax: ['band', '#ffffff', '#d2122e', '#ffffff', '#ffffff'],
  celtic: ['hoops', '#ffffff', '#018749', '#ffffff', '#ffffff'],
  porto: ['stripes', '#ffffff', '#003da5', '#003da5', '#ffffff'],
  benfica: ['solid', '#e30613', '#ffffff', '#ffffff', '#e30613'],
  sporting: ['hoops', '#008057', '#ffffff', '#111111', '#008057']
};

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Perceived colour distance 0..~441; used for the contrast guard. */
export function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = hexRgb(a);
  const [r2, g2, b2] = hexRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function luminance(hex: string): number {
  const [r, g, b] = hexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Pick a readable accent when body/secondary are too close. */
function readableAccent(body: string, accent: string): string {
  if (colorDistance(body, accent) >= 90) return accent;
  return luminance(body) > 0.55 ? '#1e293b' : '#f8fafc';
}

const CREST_TO_KIT: Record<Club['crestPattern'], KitPattern> = {
  stripes: 'stripes',
  hoops: 'hoops',
  halves: 'halves',
  sash: 'sash',
  solid: 'solid'
};

/** Resolve the full kit spec for a club (pinned famous kit or derived). */
export function kitSpecFor(club: Pick<Club, 'id' | 'primaryColor' | 'secondaryColor' | 'crestPattern'>): KitSpec {
  const pinned = PINNED[club.id];
  if (pinned) {
    const [pattern, body, accent, shorts, socks] = pinned;
    return { pattern, body, accent, shorts, socks };
  }
  const body = club.primaryColor;
  const accent = readableAccent(body, club.secondaryColor || '#f8fafc');
  const pattern = CREST_TO_KIT[club.crestPattern] ?? 'solid';
  // Shorts: secondary colour when it reads against the shirt, else a
  // dark/light neutral opposite the body.
  const shorts =
    colorDistance(body, club.secondaryColor || '') >= 70
      ? club.secondaryColor
      : luminance(body) > 0.55
        ? '#1e293b'
        : '#f8fafc';
  return { pattern, body, accent, shorts, socks: body };
}

/** Pattern id for the 3D kit shader uniform. */
export const KIT_PATTERN_ID: Record<KitPattern, number> = {
  solid: 0,
  stripes: 1,
  hoops: 2,
  halves: 3,
  sash: 4,
  sleeves: 5,
  band: 6
};

/**
 * Two kits clash when bodies are close AND patterns match — the away side
 * then flips to its accent as the body colour (change kit), like real
 * kit-clash rules. Returns the away spec to actually wear.
 */
export function resolveKitClash(home: KitSpec, away: KitSpec): KitSpec {
  const clash =
    colorDistance(home.body, away.body) < 85 &&
    (home.pattern === away.pattern || home.pattern === 'solid' || away.pattern === 'solid');
  if (!clash) return away;
  const flippedBody = readableAccent(home.body, away.accent);
  return {
    pattern: away.pattern === 'solid' ? 'sash' : away.pattern,
    body: flippedBody,
    accent: away.body,
    shorts: away.shorts,
    socks: flippedBody
  };
}
