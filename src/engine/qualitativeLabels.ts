/**
 * Qualitative labels for internal 0..100 simulation values.
 *
 * Editorial rule (settled with wang): news copy and other narrative
 * surfaces never print raw internal numbers — morale, fitness, tactical
 * familiarity, cohesion, scouting knowledge, ability deltas. Real
 * football data (scores, goals, points, ratings, fees) stays numeric;
 * everything that only exists inside the simulation is described in
 * words. Every generator that used to interpolate `${player.morale}`
 * or `${club.tacticalFamiliarity}%` into a sentence goes through here.
 */
import { t } from '../i18n';

/** Morale 0..100 -> dressing-room words. */
export function moraleLabel(morale: number): string {
  return t(
    morale >= 85
      ? '士气高涨'
      : morale >= 70
        ? '情绪稳定'
        : morale >= 55
          ? '有些郁闷'
          : morale >= 40
            ? '明显不满'
            : '非常低落',
    morale >= 85
      ? 'in high spirits'
      : morale >= 70
        ? 'settled'
        : morale >= 55
          ? 'a little frustrated'
          : morale >= 40
            ? 'clearly unhappy'
            : 'deeply unhappy'
  );
}

/** Fitness 0..100 -> load words. */
export function fitnessLabel(fitness: number): string {
  return t(
    fitness >= 92
      ? '体能充沛'
      : fitness >= 84
        ? '状态正常'
        : fitness >= 74
          ? '有些疲劳'
          : fitness >= 62
            ? '疲劳明显'
            : '体能告急',
    fitness >= 92
      ? 'fully fresh'
      : fitness >= 84
        ? 'in normal condition'
        : fitness >= 74
          ? 'carrying some fatigue'
          : fitness >= 62
            ? 'visibly fatigued'
            : 'running on empty'
  );
}

/** Tactical familiarity / cohesion 0..100 -> how drilled the side looks. */
export function familiarityLabel(value: number): string {
  return t(
    value >= 85
      ? '如臂使指'
      : value >= 70
        ? '运转流畅'
        : value >= 55
          ? '基本成型'
          : value >= 40
            ? '仍在磨合'
            : '生疏混乱',
    value >= 85
      ? 'second nature'
      : value >= 70
        ? 'fluent'
        : value >= 55
          ? 'taking shape'
          : value >= 40
            ? 'still gelling'
            : 'raw and disjointed'
  );
}

export function cohesionLabel(value: number): string {
  return t(
    value >= 85
      ? '更衣室非常团结'
      : value >= 70
        ? '团队氛围不错'
        : value >= 55
          ? '默契还在建立'
          : value >= 40
            ? '配合生疏'
            : '各踢各的',
    value >= 85
      ? 'a tight-knit dressing room'
      : value >= 70
        ? 'a healthy team spirit'
        : value >= 55
          ? 'still building understanding'
          : value >= 40
            ? 'short on understanding'
            : 'playing as individuals'
  );
}

/** Scouting knowledge 0..100 -> how complete the file is. */
export function scoutKnowledgeLabel(progress: number): string {
  return t(
    progress >= 85
      ? '档案已经比较完整'
      : progress >= 55
        ? '已有初步评估'
        : progress >= 25
          ? '只看了个大概'
          : '档案还几乎是空白',
    progress >= 85
      ? 'the file is fairly complete'
      : progress >= 55
        ? 'an initial assessment exists'
        : progress >= 25
          ? 'only a rough look so far'
          : 'the file is still almost blank'
  );
}

/** Ability growth (CA delta) -> training-ground words, never ▲+N. */
export function abilityGrowthLabel(delta: number): string {
  return t(
    delta >= 5 ? '进步非常明显' : delta >= 3 ? '进步明显' : '有所进步',
    delta >= 5 ? 'improved markedly' : delta >= 3 ? 'improved clearly' : 'has improved'
  );
}
