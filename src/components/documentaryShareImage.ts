/**
 * v3.5 纪录片分享长图: hand-drawn canvas export, zero dependencies.
 *
 * Layout is computed separately from drawing so it can be unit-tested in
 * Node (pass a measurer; in the browser we pass ctx.measureText). In
 * real name mode (the default) the club's real badge image is drawn;
 * the procedural shield is only the fictional-mode replacement (and
 * the fallback if a badge asset fails to load).
 */
import { assetUrl } from '../utils/assetUrl';
import type { Documentary } from '../engine/documentaryEngine';

export type ShareLang = 'zh' | 'en';

export interface ShareTextLine {
  text: string;
  x: number;
  y: number;
  size: number;
  weight: number;
  color: string;
  align: 'left' | 'center';
}

export interface ShareRect {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  radius: number;
}

export interface ShareLayout {
  width: number;
  height: number;
  lines: ShareTextLine[];
  rects: ShareRect[];
  shield: { cx: number; cy: number; size: number; initials: string; badgeClubId: string | null };
  trajectory: { x: number; y: number; w: number; h: number; ranks: number[]; leagueSize: number } | null;
}

type Measurer = (text: string, size: number, weight: number) => number;

/** Rough measurer for tests / SSR: CJK ~1em, latin ~0.55em. */
export const estimateMeasurer: Measurer = (text, size) => {
  let w = 0;
  for (const ch of text) {
    w += /[\u4e00-\u9fff\u3000-\u30ff\uff00-\uffef]/.test(ch) ? size : size * 0.55;
  }
  return w;
};

function wrapText(text: string, maxWidth: number, size: number, weight: number, measure: Measurer): string[] {
  const tokens = text.match(/[\u4e00-\u9fff\u3000-\u30ff\uff00-\uffef]|[A-Za-z0-9'’.-]+|\s+|./g) ?? [];
  const lines: string[] = [];
  let cur = '';
  for (const tok of tokens) {
    const next = cur + tok;
    if (cur.trim() && measure(next, size, weight) > maxWidth) {
      lines.push(cur.trim());
      cur = tok.trimStart();
    } else {
      cur = next;
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.length ? lines : [''];
}

const COLORS = {
  bg: '#0b111e',
  panel: '#131c2e',
  text: '#f1f5f9',
  muted: '#94a3b8',
  accent: '#f59e0b',
  line: '#26334d'
};

export function buildShareImageLayout(
  doc: Documentary,
  lang: ShareLang,
  width = 750,
  measure: Measurer = estimateMeasurer
): ShareLayout {
  const pick = (t: { zh: string; en: string }) => (lang === 'en' ? t.en : t.zh);
  const pad = 44;
  const contentW = width - pad * 2;
  const lines: ShareTextLine[] = [];
  const rects: ShareRect[] = [];
  let y = 0;

  const addText = (
    text: string,
    size: number,
    weight: number,
    color: string,
    opts: { align?: 'left' | 'center'; lineGap?: number; maxLines?: number } = {}
  ) => {
    const wrapped = wrapText(text, contentW, size, weight, measure);
    const shown = opts.maxLines ? wrapped.slice(0, opts.maxLines) : wrapped;
    for (const line of shown) {
      y += size;
      lines.push({
        text: line,
        x: opts.align === 'center' ? width / 2 : pad,
        y,
        size,
        weight,
        color,
        align: opts.align ?? 'left'
      });
      y += opts.lineGap ?? Math.round(size * 0.45);
    }
  };

  // Header: shield + arc badge + title + subtitle.
  y = 56;
  const shieldSize = 132;
  const shield = {
    cx: width / 2,
    cy: y + shieldSize / 2,
    size: shieldSize,
    // Real badge by default; fictional mode hides it behind the shield.
    badgeClubId: doc.nameMode === 'fictional' ? null : doc.clubId,
    initials:
      lang === 'en'
        ? doc.clubShortName.en.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase() || 'FC'
        : doc.clubShortName.zh.slice(0, 2)
  };
  y += shieldSize + 30;
  addText(
    `${doc.arcLabel[lang]} · ${lang === 'en' ? 'SEASON DOCUMENTARY' : '赛季纪录片'}`,
    22,
    700,
    COLORS.accent,
    { align: 'center', lineGap: 14 }
  );
  addText(pick(doc.title), 40, 900, COLORS.text, { align: 'center', lineGap: 16 });
  addText(pick(doc.subtitle), 23, 500, COLORS.muted, { align: 'center', lineGap: 30 });

  // Data cards: 3 per row.
  if (doc.dataCards.length > 0) {
    const cols = 3;
    const gap = 14;
    const cardW = (contentW - gap * (cols - 1)) / cols;
    const cardH = 96;
    doc.dataCards.slice(0, 6).forEach((card, i) => {
      const cx = pad + (i % cols) * (cardW + gap);
      const cy = y + Math.floor(i / cols) * (cardH + gap);
      rects.push({ x: cx, y: cy, w: cardW, h: cardH, color: COLORS.panel, radius: 14 });
      const valueText = pick(card.value);
      let valueSize = 27;
      while (valueSize > 17 && measure(valueText, valueSize, 800) > cardW - 16) valueSize -= 2;
      lines.push({
        text: valueText,
        x: cx + cardW / 2,
        y: cy + 44,
        size: valueSize,
        weight: 800,
        color: COLORS.text,
        align: 'center'
      });
      lines.push({
        text: pick(card.label),
        x: cx + cardW / 2,
        y: cy + 76,
        size: 19,
        weight: 500,
        color: COLORS.muted,
        align: 'center'
      });
    });
    y += Math.ceil(Math.min(doc.dataCards.length, 6) / cols) * (cardH + gap) + 26;
  }

  // Rank trajectory bars.
  let trajectory: ShareLayout['trajectory'] = null;
  if (doc.rankTrajectory.length >= 4) {
    addText(lang === 'en' ? 'Rank journey' : '排名轨迹', 22, 700, COLORS.muted, { lineGap: 10 });
    const h = 110;
    trajectory = {
      x: pad,
      y,
      w: contentW,
      h,
      ranks: doc.rankTrajectory.map((t) => t.rank),
      leagueSize: Math.max(...doc.rankTrajectory.map((t) => t.rank), 20)
    };
    rects.push({ x: pad, y, w: contentW, h, color: COLORS.panel, radius: 14 });
    y += h + 34;
  }

  // Chapters: title, first paragraph (clamped), quoted beats.
  for (const chapter of doc.chapters) {
    rects.push({ x: pad, y: y + 6, w: 6, h: 34, color: COLORS.accent, radius: 3 });
    y += 4;
    // Chapter title sits right of the accent bar.
    const titleLines = wrapText(pick(chapter.title), contentW - 24, 30, 900, measure);
    for (const line of titleLines) {
      y += 30;
      lines.push({ text: line, x: pad + 22, y, size: 30, weight: 900, color: COLORS.text, align: 'left' });
      y += 14;
    }
    if (chapter.paragraphs[0]) {
      addText(pick(chapter.paragraphs[0]), 24, 400, '#cbd5e1', { lineGap: 12, maxLines: 5 });
    }
    for (const beat of chapter.beats.slice(0, 4)) {
      const beatText = `${beat.date.slice(5)}  ${pick(beat.headline)}`;
      const wrapped = wrapText(beatText, contentW - 28, 23, 600, measure).slice(0, 2);
      wrapped.forEach((line, i) => {
        y += 23;
        lines.push({
          text: (i === 0 ? '▸ ' : '   ') + line,
          x: pad + 8,
          y,
          size: 23,
          weight: 600,
          color: COLORS.accent,
          align: 'left'
        });
        y += 10;
      });
    }
    y += 30;
  }

  // Protagonists.
  if (doc.protagonists.length > 0) {
    addText(lang === 'en' ? 'The Protagonists' : '主角们', 28, 900, COLORS.text, { lineGap: 16 });
    for (const person of doc.protagonists) {
      addText(`${pick(person.name)} · ${pick(person.stage)}`, 25, 800, COLORS.text, { lineGap: 8 });
      if (person.lines[person.lines.length - 1]) {
        addText(pick(person.lines[person.lines.length - 1]), 22, 400, COLORS.muted, {
          lineGap: 20,
          maxLines: 3
        });
      }
    }
    y += 6;
  }

  // Footer.
  rects.push({ x: pad, y, w: contentW, h: 2, color: COLORS.line, radius: 1 });
  y += 22;
  addText(
    lang === 'en'
      ? 'Football Manager Mobile · Every score, date and decision above really happened in this save'
      : '绿茵传奇足球经理 · 以上比分、日期与决定，皆为本存档真实发生',
    20,
    500,
    COLORS.muted,
    { align: 'center', lineGap: 8 }
  );
  if (doc.nameMode === 'fictional') {
    addText(
      lang === 'en' ? 'Fictional names & crest' : '虚构名称与盾徽',
      19,
      500,
      COLORS.muted,
      { align: 'center', lineGap: 8 }
    );
  }
  y += 36;

  return { width, height: Math.ceil(y), lines, rects, shield, trajectory };
}

// ---------------------------------------------------------------------------
// Canvas rendering
// ---------------------------------------------------------------------------

function shieldPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  style: Documentary['crest']['crestStyle']
) {
  const s = size / 100;
  const x = cx - 50 * s;
  const y = cy - 50 * s;
  ctx.beginPath();
  if (style === 'circle') {
    ctx.arc(cx, cy, 44 * s, 0, Math.PI * 2);
  } else if (style === 'diamond') {
    ctx.moveTo(x + 50 * s, y + 4 * s);
    ctx.lineTo(x + 94 * s, y + 50 * s);
    ctx.lineTo(x + 50 * s, y + 96 * s);
    ctx.lineTo(x + 6 * s, y + 50 * s);
    ctx.closePath();
  } else if (style === 'banner') {
    ctx.moveTo(x + 14 * s, y + 8 * s);
    ctx.lineTo(x + 86 * s, y + 8 * s);
    ctx.lineTo(x + 86 * s, y + 62 * s);
    ctx.lineTo(x + 50 * s, y + 94 * s);
    ctx.lineTo(x + 14 * s, y + 62 * s);
    ctx.closePath();
  } else {
    ctx.moveTo(x + 14 * s, y + 8 * s);
    ctx.lineTo(x + 86 * s, y + 8 * s);
    ctx.lineTo(x + 86 * s, y + 48 * s);
    ctx.quadraticCurveTo(x + 86 * s, y + 73 * s, x + 50 * s, y + 94 * s);
    ctx.quadraticCurveTo(x + 14 * s, y + 73 * s, x + 14 * s, y + 48 * s);
    ctx.closePath();
  }
}

function drawShield(
  ctx: CanvasRenderingContext2D,
  doc: Documentary,
  shield: ShareLayout['shield']
) {
  const { cx, cy, size, initials } = shield;
  const { primaryColor, secondaryColor, crestStyle, crestPattern } = doc.crest;
  ctx.save();
  shieldPath(ctx, cx, cy, size, crestStyle);
  ctx.clip();
  ctx.fillStyle = primaryColor;
  ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
  ctx.fillStyle = secondaryColor;
  if (crestPattern === 'stripes') {
    for (let i = -2; i < 3; i += 2) {
      ctx.fillRect(cx + i * size * 0.14 - size * 0.07, cy - size / 2, size * 0.14, size);
    }
  } else if (crestPattern === 'halves') {
    ctx.fillRect(cx, cy - size / 2, size / 2, size);
  } else if (crestPattern === 'hoops') {
    for (let i = -2; i < 3; i += 2) {
      ctx.fillRect(cx - size / 2, cy + i * size * 0.14 - size * 0.07, size, size * 0.14);
    }
  } else if (crestPattern === 'sash') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 4);
    ctx.fillRect(-size, -size * 0.13, size * 2, size * 0.26);
    ctx.restore();
  }
  ctx.restore();
  shieldPath(ctx, cx, cy, size, crestStyle);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(size * 0.3)}px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 6;
  ctx.fillText(initials, cx, cy + size * 0.02);
  ctx.shadowBlur = 0;
}

export function renderDocumentaryShareCanvas(
  doc: Documentary,
  lang: ShareLang,
  badgeImage?: HTMLImageElement | null
): HTMLCanvasElement {
  const width = 750;
  const scale = 2;
  // First pass with a real measurer so wrapping matches the drawn font.
  const probe = document.createElement('canvas').getContext('2d')!;
  const measure: Measurer = (text, size, weight) => {
    probe.font = `${weight} ${size}px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`;
    return probe.measureText(text).width;
  };
  const layout = buildShareImageLayout(doc, lang, width, measure);

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = layout.height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const grad = ctx.createLinearGradient(0, 0, 0, layout.height);
  grad.addColorStop(0, '#101a2e');
  grad.addColorStop(0.25, COLORS.bg);
  grad.addColorStop(1, '#070d18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, layout.height);
  // Club-colour glow behind the shield.
  const glow = ctx.createRadialGradient(layout.shield.cx, layout.shield.cy, 10, layout.shield.cx, layout.shield.cy, 260);
  glow.addColorStop(0, doc.crest.primaryColor + '55');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, 420);

  for (const r of layout.rects) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, r.radius);
    ctx.fill();
  }

  if (layout.trajectory) {
    const t = layout.trajectory;
    const barW = t.w / t.ranks.length;
    t.ranks.forEach((rank, i) => {
      const frac = 1 - (rank - 1) / Math.max(1, t.leagueSize - 1);
      const bh = Math.max(6, frac * (t.h - 24));
      ctx.fillStyle = rank <= 4 ? '#34d399' : rank > t.leagueSize - 3 ? '#f87171' : '#64748b';
      ctx.beginPath();
      ctx.roundRect(t.x + i * barW + 1.5, t.y + t.h - 12 - bh, Math.max(2, barW - 3), bh, 2);
      ctx.fill();
    });
  }

  if (badgeImage && layout.shield.badgeClubId) {
    const { cx, cy, size } = layout.shield;
    const scale = Math.min(size / badgeImage.naturalWidth, size / badgeImage.naturalHeight);
    const w = badgeImage.naturalWidth * scale;
    const h = badgeImage.naturalHeight * scale;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 12;
    ctx.drawImage(badgeImage, cx - w / 2, cy - h / 2, w, h);
    ctx.restore();
  } else {
    drawShield(ctx, doc, layout.shield);
  }

  for (const line of layout.lines) {
    ctx.font = `${line.weight} ${line.size}px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillStyle = line.color;
    ctx.textAlign = line.align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(line.text, line.x, line.y);
  }
  return canvas;
}

export function documentaryShareFileName(doc: Documentary): string {
  return `documentary-${doc.season}-${doc.arc}.png`;
}

async function loadRealBadge(doc: Documentary): Promise<HTMLImageElement | null> {
  if (doc.nameMode === 'fictional' || !doc.clubId) return null;
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 3000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = assetUrl(`/assets/badges/${doc.clubId}.png`);
  });
}

export async function renderDocumentarySharePng(doc: Documentary, lang: ShareLang): Promise<Blob> {
  const badgeImage = await loadRealBadge(doc);
  const canvas = renderDocumentaryShareCanvas(doc, lang, badgeImage);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('canvas.toBlob returned null'))),
      'image/png'
    );
  });
}
