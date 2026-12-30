import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, ClipboardCheck, ShieldAlert } from 'lucide-react';
import type { BoardMeetingSession, GameState } from '../types/game';
import { formatMoney } from '../engine/utils';
import { displayClubName, displayText, tL, useLang } from '../i18n';
import { ClubBadge } from './ClubBadge';
import { playBoardAmbience, playSuccess } from '../utils/sound';
import { agendaLabel, BOARD_FACTION_LABELS, boardFactionView } from '../engine/managerReputationEngine';

interface BoardMeetingModalProps {
  session: BoardMeetingSession;
  state: GameState;
  onAttend: (optionId: string) => void;
}

// English mappings for known option IDs so English mode is fully native even if session was generated in Chinese
const OPTION_EN: Record<string, { label: string; objective?: string; feedback?: string }> = {
  ambitious: {
    label: 'Publicly commit to title / top-4 challenge and request extra transfer funds',
    objective: 'Win the league title and challenge for European trophies',
    feedback: 'The board applaud your ambition and have approved extra funds, but expectations are now higher.'
  },
  balanced: {
    label: 'Confirm the existing season objective and keep squad & finances balanced',
    feedback: 'The board view this as a realistic target and have given solid support (+4% confidence).'
  },
  youth_project: {
    label: 'Prioritise youth development and long-term building, request lower short-term pressure',
    objective: 'Secure a solid mid-table finish while focusing on young players',
    feedback: 'The board support the long-term vision. Tolerance increased (+6%) with some budget shifted to youth.'
  },
  push_winter: {
    label: 'Push for winter reinforcements and commit to taking maximum points',
    feedback: 'Winter boost approved. Confidence increased.'
  },
  internal_tactics: {
    label: 'Extract more from the current squad with tactical tweaks instead of big spending',
    feedback: 'The board appreciate the prudent approach and expect maximum from the dressing room.'
  },
  firm_defense: {
    label: 'Highlight fixture congestion and injuries; ask for patience',
    feedback: 'Some directors are unimpressed by external excuses. Results remain the priority.'
  },
  celebrate_build: {
    label: 'Praise the squad and request stronger pre-season budget to continue growth',
    feedback: 'Excellent season review. Extra off-season funds approved.'
  },
  humble_review: {
    label: 'Thank the staff and players and promise to start fresh next season',
    feedback: 'Your measured response has been well received by the board.'
  }
};

export const BoardMeetingModal: React.FC<BoardMeetingModalProps> = ({
  session,
  state,
  onAttend
}) => {
  const lang = useLang();
  const club = state.clubs[state.userClubId];
  const [selectedId, setSelectedId] = useState<string>(session.options[0]?.id ?? '');
  useEffect(() => { playBoardAmbience(); }, []);

  const phaseLabel =
    session.phase === 'season_start'
      ? tL(lang, '赛季前战略定调', 'Pre-Season Targets')
      : session.phase === 'mid_season'
        ? tL(lang, '季中半程评估', 'Mid-Season Review')
        : tL(lang, '赛季末总评问责', 'End-of-Season Review');

  const agendaEn =
    session.phase === 'season_start'
      ? [
          'Set league and cup targets for the season',
          `Review summer transfer budget (${formatMoney(club?.transferBudget ?? 0)}) and wage structure`,
          'Define first-season red lines and long-term youth plan'
        ]
      : session.phase === 'mid_season'
        ? [
            `Mid-season review: currently ${session.currentRank ? `#${session.currentRank}` : 'unranked'}`,
            `Check progress against original objective`,
            'Agree winter window plans and coaching support level'
          ]
        : [
            `Final ranking summary: ${session.currentRank ? `#${session.currentRank}` : 'unranked'}`,
            'Assess achievement against the season objective',
            'Decide manager confidence and off-season direction'
          ];

  const assessmentEn =
    session.phase === 'season_start'
      ? `Club reputation is ${club?.reputation ?? 70}. The board expect you to deliver on paper strength.`
      : session.phase === 'mid_season'
        ? (session.currentRank ?? 10) <= 5
          ? 'Strong first half. The board are pleased with the competitive position.'
          : 'Results are behind target. The board want to hear your winter plan.'
        : (session.currentRank ?? 10) <= 4
          ? 'Excellent season. The board highly commend the results.'
          : (session.currentRank ?? 10) <= 10
            ? 'Solid season overall with room for improvement in certain areas.'
            : 'Final position is below expectations. A thorough review is required.';

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/95 backdrop-blur-md flex flex-col overflow-hidden">
      <div className="px-4 pb-3 safe-modal-top bg-slate-900 border-b border-amber-500/35 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          {club && <ClubBadge club={club} size="sm" />}
          <div>
            <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5" /> {tL(lang, `俱乐部董事会强制必席会议 · ${phaseLabel}`, `Mandatory Board Meeting · ${phaseLabel}`)}
            </div>
            <h2 className="text-sm sm:text-base font-black text-white">
              {lang === 'en'
                ? `${session.season}/${String(session.season + 1).slice(-2)} ${phaseLabel}`
                : displayText(session.title)}
            </h2>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black shrink-0">
          {tL(lang, '主教练必席', 'Mandatory')}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 max-w-2xl w-full mx-auto space-y-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <p className="text-xs text-slate-300 leading-relaxed">
            {lang === 'en'
              ? `${displayClubName(club, false, lang)} board requests your presence to review and confirm key objectives for the season.`
              : displayText(session.subtitle)}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
              <div className="text-[10px] text-slate-400">{tL(lang, '当前联赛排名', 'League Position')}</div>
              <div className="font-black text-white mt-0.5">
                {session.currentRank
                  ? tL(lang, `第 ${session.currentRank} 名`, `#${session.currentRank}`)
                  : tL(lang, '季前准备中', 'Pre-Season')}
              </div>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
              <div className="text-[10px] text-slate-400">{tL(lang, '既定核心目标', 'Core Objective')}</div>
              <div className="font-bold text-amber-300 mt-0.5 truncate">
                {lang === 'en' ? 'Confirm Season Objective' : displayText(session.objectiveTarget)}
              </div>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 col-span-2 sm:col-span-1">
              <div className="text-[10px] text-slate-400">{tL(lang, '当前董事会信心', 'Board Confidence')}</div>
              <div className="font-black text-emerald-400 mt-0.5">{club?.boardConfidence ?? 75}%</div>
            </div>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-1.5">
            <div className="text-[11px] font-bold text-sky-400 flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5" /> {tL(lang, '本次会议核心议程', 'Meeting Agenda')}
            </div>
            {(lang === 'en' ? agendaEn : session.agendaItems).map((ag, idx) => (
              <div key={idx} className="text-xs text-slate-200 flex items-start gap-1.5">
                <span className="text-amber-400 font-bold">{idx + 1}.</span>
                <span>{displayText(ag)}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {boardFactionView(state).map((f) => (
              <div key={f.id} className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-white">
                    {lang === 'en' ? BOARD_FACTION_LABELS[f.id].en : BOARD_FACTION_LABELS[f.id].zh}
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${f.support >= 58 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : f.support >= 42 ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-rose-500/15 text-rose-300 border-rose-500/30'}`}>
                    {lang === 'en' ? f.stanceEn : f.stanceZh}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">{lang === 'en' ? agendaLabel(f.agenda).en : agendaLabel(f.agenda).zh}</p>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200">
            <span className="font-bold">{tL(lang, '董事局述职评价：', 'Board Assessment: ')}</span>
            {lang === 'en' ? assessmentEn : displayText(session.achievementSummary)}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-emerald-400" /> {tL(lang, '请主教练明确表态与抉择：', 'Select your response:')}
          </div>
          {session.options.map((opt) => {
            const active = selectedId === opt.id;
            const en = OPTION_EN[opt.id];
            const label = lang === 'en' && en ? en.label : displayText(opt.label);
            const objectiveText = lang === 'en' && en?.objective ? en.objective : opt.objectiveText ? displayText(opt.objectiveText) : opt.objectiveText;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedId(opt.id)}
                className={`w-full text-left p-3.5 rounded-2xl border transition space-y-1.5 ${
                  active
                    ? 'bg-emerald-600/20 border-emerald-400 shadow-lg'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold text-white">{label}</span>
                  {active && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {objectiveText && (
                    <span className="px-2 py-0.5 rounded bg-slate-950 text-amber-300 border border-slate-700">
                      {tL(lang, `目标定调：${objectiveText}`, `Target: ${objectiveText}`)}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded border ${
                      opt.confidenceDelta >= 0
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {opt.confidenceDelta >= 4
                      ? tL(lang, '董事会颇为满意', 'Board well pleased')
                      : opt.confidenceDelta > 0
                        ? tL(lang, '董事会态度积极', 'Board receptive')
                        : opt.confidenceDelta === 0
                          ? tL(lang, '董事会保持观望', 'Board watchful')
                          : tL(lang, '董事会略有保留', 'Board reserved')}
                  </span>
                  {typeof opt.budgetDelta === 'number' && opt.budgetDelta !== 0 && (
                    <span
                      className={`px-2 py-0.5 rounded border ${
                        opt.budgetDelta > 0
                          ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {opt.budgetDelta > 0
                        ? tL(lang, '追加引援预算', 'Extra transfer funds')
                        : tL(lang, '部分预算转向青训', 'Funds shifted to youth')}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 bg-slate-900 border-t border-slate-800 shrink-0">
        <div className="max-w-2xl mx-auto">
          <button
            type="button"
            disabled={!selectedId}
            onClick={() => { playSuccess(); onAttend(selectedId); }}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 font-black text-sm shadow-lg"
          >
            {tL(lang, '签署会议纪要并继续执教', 'Confirm & Continue')}
          </button>
        </div>
      </div>
    </div>
  );
};
