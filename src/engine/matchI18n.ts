import { t } from '../i18n';

export const LOCKER_ROOM_SHOUTS_I18N = [
  { id: 'passion', label: t('激情咆哮鼓舞', 'Passionate rally'), desc: t('全情点燃更衣室斗志，要求球员从第一分钟抢攻压迫', 'Fire up the dressing room and demand aggressive pressing from the first minute') },
  { id: 'calm', label: t('沉着降压专注', 'Calm and focused'), desc: t('强调平常心与比赛纪律，减少强强对话或领跑期的紧张感', 'Emphasize composure and discipline to reduce tension') },
  { id: 'tactical', label: t('严明战术执行', 'Strict tactical discipline'), desc: t('逐条敲打站位职责，要求严格落位与紧凑阵型间距', 'Drill positional duties and demand tight shape') },
  { id: 'demanding', label: t('敲打懒散表现', 'Demand more effort'), desc: t('直言近期训练或比赛态度不够专注，要求立刻给出回应', 'Call out lack of focus and demand an immediate response') },
  { id: 'belief', label: t('信任核心发挥', 'Show belief in the team'), desc: t('公开力挺首发阵容与替补奇兵，把进攻主动权交给球员', 'Publicly back the starting XI and give attacking freedom') }
];

export function kickoffText(stadium: string, home: string, away: string, tone: string): string {
  return t(
    `在${stadium}爆满球迷助威下，${home} 迎战 ${away}！今日比赛基调：${tone}。`,
    `At ${stadium}, ${home} face ${away}! Match tone: ${tone}.`
  );
}

export function subText(inName: string, outName: string): string {
  return t(
    `换人调整：${inName} 替补登场，换下 ${outName}。`,
    `Substitution: ${inName} comes on for ${outName}.`
  );
}
