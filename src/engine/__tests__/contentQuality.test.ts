import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createNewGameWorld } from '../../data/worldGenerator';
import { advanceDay } from '../seasonEngine';
import { buildDocumentary } from '../documentaryEngine';
import { buildNewsContextParagraphs, newsTier } from '../worldMemory';
import type { NewsItem } from '../../types/game';

/**
 * Content-quality acceptance samples: 20 full-text news items spread
 * across categories + one full documentary, generated from a real
 * simulated stretch of a season. Written to CONTENT_SAMPLES_OUT
 * (default /tmp/content-samples-v4.md) for blind review, with
 * automated checks: collage markers = 0, meta narration = 0, and the
 * repeated-sentence rate across the samples.
 */
const COLLAGE_MARKERS = ['【背景】', '【当事人状态】', '【前情】', '[Context]', '[Previously]', '[The people involved]'];
const META_PHRASES = [
  '这也是这条消息在此刻被放大的原因',
  'why this story matters right now',
  '把这条消息放回这条时间线里看',
  '下一步动作并不难猜',
  '放大解读',
  '后续影响将在接下来几轮显现'
];

function fullText(state: ReturnType<typeof createNewGameWorld>, n: NewsItem): string {
  const paras = n.paragraphs?.length ? n.paragraphs : buildNewsContextParagraphs(state, n, 'zh');
  return [
    `### ${n.title}`,
    '',
    `- 日期：${n.date} · 分类：${n.category} · 署名：${n.senderName}（${n.senderRole}）`,
    n.subtitle ? `- 导语：${n.subtitle}` : '',
    '',
    n.body,
    ...paras.flatMap((para) => ['', para]),
    n.quote ? `\n> ${n.quote}` : ''
  ]
    .filter((line) => line !== '')
    .join('\n');
}


/** Depth-source annotation: which real-context layers the text actually cites. */
function depthSources(text: string): string {
  const layers: [string, RegExp][] = [
    ['为什么（战术/需求/因果）', /战术|需求|深度|伤停|压迫|效率|机会质量|挡在|空缺|薄弱/],
    ['利害（排名/目标线/帅位/预算）', /排名第|距前四|降级区|榜首|保级|争冠|欧冠|欧战|帅位|预算|目标/],
    ['历史回响（连胜连败/交锋/卫冕/纪录）', /连胜|连败|不败|不胜|上次交锋|首回合|卫冕|纪录|队史|生涯/],
    ['人物处境（合同/定位/出场）', /合同|定位|出场|首发|替补|袖标|队长/],
    ['下一步（赛程/抉择）', /下一场|接下来|续约|抉择|竞争|重新竞争|赶得上/]
  ];
  const hit = layers.filter(([, re]) => re.test(text)).map(([name]) => name);
  return hit.length ? hit.join('；') : '无额外层（短讯，仅事实本身）';
}

describe('content quality samples', () => {
  it('generates 20 news full texts + 1 documentary with zero collage/meta', () => {
    // Fixed world seed: without it createNewGameWorld draws a crypto
    // seed (freshWorldSeed), making the repeat-rate assertion a coin
    // flip near the threshold (CI run #33: 5.39% vs 5% ceiling).
    // Distribution over 8 seeds: 1.3%-5.2%, median ~2.9% — the 5%
    // ceiling is a real quality bound, but only a seeded sample can
    // assert it deterministically. Seed 777 sits at the median
    // (3.0%), so genuine template-repetition regressions still trip
    // it. CONTENT_SAMPLES_SEED overrides for distribution checks.
    const state = createNewGameWorld(
      'brighton',
      '样本主帅',
      undefined,
      Number(process.env.CONTENT_SAMPLES_SEED ?? 777)
    );
    const startIds = new Set(state.news.map((n) => n.id));
    // Simulate into the season so transfers, injuries, rumours, match
    // reports and board business all occur naturally.
    for (let i = 0; i < 150; i++) advanceDay(state);
    const fresh = state.news.filter(
      (n) => !startIds.has(n.id) && newsTier(n, state.userClubId) !== 'background'
    );
    expect(fresh.length).toBeGreaterThanOrEqual(20);

    // Reserve the consistency-critical items first: a match report
    // together with its post-match reaction (same MOTM must be named
    // in both), an award ranking, and the scoring chart if present.
    const picked: NewsItem[] = [];
    const reserve = (n: NewsItem | undefined) => {
      if (n && !picked.includes(n) && picked.length < 20) picked.push(n);
    };
    const report = fresh.find((n) => n.title.startsWith('赛后战报'));
    reserve(report);
    if (report?.relatedFixtureId) {
      reserve(
        fresh.find(
          (n) => n.relatedFixtureId === report.relatedFixtureId && n.id !== report.id
        )
      );
    }
    reserve(fresh.find((n) => n.category === 'award'));
    reserve(fresh.find((n) => n.title.includes('射手榜')));
    reserve(fresh.find((n) => n.category === 'scouting'));
    // Spread across categories first, then fill by recency.
    const seenCats = new Set<string>(picked.map((n) => n.category));
    for (const n of fresh) {
      if (picked.length >= 20) break;
      if (seenCats.has(n.category)) continue;
      seenCats.add(n.category);
      picked.push(n);
    }
    const familyOf = (n: NewsItem) =>
      n.dedupKey?.split(':')[0] ?? n.title.replace(/[\d\s]/g, '').slice(0, 12);
    const seenFamilies = new Set(picked.map(familyOf));
    for (const n of fresh) {
      if (picked.length >= 20) break;
      if (picked.includes(n) || seenFamilies.has(familyOf(n))) continue;
      seenFamilies.add(familyOf(n));
      picked.push(n);
    }
    for (const n of fresh) {
      if (picked.length >= 20) break;
      if (!picked.includes(n)) picked.push(n);
    }
    expect(picked).toHaveLength(20);

    const doc = buildDocumentary(state, { nameMode: 'real' });
    const docText = [
      `## 纪录片：${doc.title.zh}`,
      '',
      `- 副标题：${doc.subtitle.zh}`,
      `- 叙事弧：${doc.arcLabel.zh}${doc.degraded ? '（素材不足，降级为赛季回顾）' : ''} · 章节数：${doc.chapters.length}`,
      `- 数据卡：${doc.dataCards.map((c) => `${c.label.zh} ${c.value.zh}`).join('；')}`,
      '',
      ...doc.chapters.flatMap((ch) => [
        `### ${ch.title.zh}`,
        '',
        ...ch.paragraphs.flatMap((para) => [para.zh, '']),
        ...ch.beats.map(
          (b) => `- ${b.date} ${b.headline.zh}${b.detail ? `（${b.detail.zh}）` : ''}`
        ),
        ''
      ]),
      ...(doc.protagonists.length
        ? [
            '### 主角',
            '',
            ...doc.protagonists.flatMap((person) => [
              `**${person.name.zh} · ${person.stage.zh}**`,
              '',
              ...person.lines.map((line) => line.zh),
              ''
            ])
          ]
        : [])
    ].join('\n');

    const newsText = picked.map((n, i) => { const ft = fullText(state, n); return `## 新闻 ${i + 1}\n\n${ft}\n\n> 深度来源：${depthSources(ft)}`; }).join('\n\n');
    const allText = `${newsText}\n\n${docText}`;

    // Automated checks.
    const markerHits = COLLAGE_MARKERS.reduce(
      (sum, marker) => sum + allText.split(marker).length - 1,
      0
    );
    const metaHits = META_PHRASES.reduce(
      (sum, phrase) => sum + allText.split(phrase).length - 1,
      0
    );
    const bracketLabels = (allText.match(/【[^】]{1,12}】/g) ?? []).length;
    const sentences = allText
      .split('\n')
      .filter((line) => !line.startsWith('- 日期') && !line.startsWith('> 深度来源') && !line.startsWith('#'))
      .join('\n')
      .split(/[。！？\n]/)
      .map((x) => x.replace(/[\d€.,:：;；%()（）\-—\s]/g, '').trim())
      .filter((x) => x.length >= 8);
    const seen = new Map<string, number>();
    for (const sentence of sentences) seen.set(sentence, (seen.get(sentence) ?? 0) + 1);
    const repeated = [...seen.values()].reduce((sum, c) => sum + (c - 1), 0);
    const repeatRate = sentences.length ? repeated / sentences.length : 0;

    const leakPatterns: [string, RegExp][] = [
      ['士气数字', /士气\s*[+-]?\d/],
      ['体能百分比', /体能\s*\d+\s*%/],
      ['熟练度数字', /熟练度\s*[+-]?\d/],
      ['了解度', /了解度/],
      ['能力▲', /能力\s*▲/]
    ];
    const leakHits = leakPatterns.reduce(
      (sum, [, pattern]) => sum + (pattern.test(allText) ? 1 : 0),
      0
    );
    const chapterDates = doc.chapters.map((ch) =>
      ch.beats.map((b) => b.date).sort()
    );
    const chronologyOk = chapterDates.every(
      (dates, i) =>
        i === 0 ||
        dates.length === 0 ||
        chapterDates[i - 1].length === 0 ||
        dates[0] >= chapterDates[i - 1][chapterDates[i - 1].length - 1]
    );

    const header = [
      '# 内容样本 v4（深度盲评材料）',
      '',
      `生成方式：布莱顿存档模拟 150 天后，取可见层新闻 20 条（跨分类）+ 同存档纪录片 1 篇，均为全文。每条附深度来源标注（文本实际引用的真实上下文层），供核查无硬塞。`,
      '',
      '## 自动化检查',
      '',
      `- 栏目拼贴标记（【背景】【当事人状态】【前情】[Context][Previously] 等）出现数：${markerHits}`,
      `- 任意【栏目】标记出现数：${bracketLabels}`,
      `- 元叙述短语出现数：${metaHits}`,
      `- 重复句率：${(repeatRate * 100).toFixed(1)}%（${repeated}/${sentences.length} 句，数字归一化后完全相同才算重复）`,
      `- 新闻分类分布：${[...new Set(picked.map((n) => n.category))].join('、')}`,
      `- 原始数值泄漏（士气数字/体能%/熟练度数字/了解度/能力▲）：${leakHits} 类命中`,
      `- 纪录片章节时序单调（后章最早节拍不早于前章最晚节拍）：${chronologyOk ? '是' : '否'}`,,
      '',
      '---',
      ''
    ].join('\n');

    writeFileSync(
      process.env.CONTENT_SAMPLES_OUT ?? '/tmp/content-samples-v4.md',
      `${header}\n${newsText}\n\n---\n\n${docText}\n`
    );

    expect(markerHits).toBe(0);
    expect(bracketLabels).toBe(0);
    expect(metaHits).toBe(0);
    expect(repeatRate).toBeLessThan(0.05);
    expect(leakHits).toBe(0);
    expect(chronologyOk).toBe(true);
    expect(allText).not.toContain('收官');
    expect(allText).not.toContain('双方均无进球');
  }, 300_000);
});
