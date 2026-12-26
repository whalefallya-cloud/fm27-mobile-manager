import React from 'react';
import { ArrowLeftRight, CheckCircle2, X } from 'lucide-react';
import type { GameState, PendingLoanDecision } from '../types/game';
import { formatCALabel, formatMoney, shouldHideCA } from '../engine/utils';
import { displayClubName, displayPlayerName, tL, useLang } from '../i18n';

interface LoanDecisionModalProps {
  decision: PendingLoanDecision;
  state: GameState;
  onResolve: (loanDealId: string, exerciseBuyout: boolean) => void;
  onClose: () => void;
}

export const LoanDecisionModal: React.FC<LoanDecisionModalProps> = ({
  decision,
  state,
  onResolve,
  onClose
}) => {
  const lang = useLang();
  const userClub = state.clubs[state.userClubId];
  const origClub = state.clubs[decision.fromClubId];
  const loanedPlayer = state.players[decision.playerId];
  const playerDisplay = loanedPlayer
    ? displayPlayerName(loanedPlayer, lang)
    : displayPlayerName({ name: decision.playerName }, lang);
  const affordable =
    userClub.balance >= decision.buyOptionFee && userClub.transferBudget >= decision.buyOptionFee;

  const caGradeEn = (ca: number) =>
    ca >= 180 ? 'World-Class' : ca >= 165 ? 'Elite' : ca >= 150 ? 'Star' : ca >= 135 ? 'Top-Flight' : ca >= 120 ? 'Squad' : ca >= 100 ? 'Backup' : 'Prospect';

  return (
    <div className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700/80 p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1">
              <ArrowLeftRight className="w-3.5 h-3.5" /> {tL(lang, '租借协议期满 · 买断条款抉择', 'Loan Expired · Option to Buy')}
            </div>
            <h3 className="text-lg font-black text-white mt-0.5">{playerDisplay}</h3>
            <p className="text-xs text-slate-400">
              {tL(lang, '原东家：', 'Parent Club: ')}
              {origClub ? displayClubName(origClub, false, lang) : tL(lang, '原俱乐部', 'Parent Club')} ·{' '}
              {shouldHideCA()
                ? lang === 'en'
                  ? caGradeEn(decision.playerCA)
                  : formatCALabel(decision.playerCA, { compact: true })
                : `CA ${decision.playerCA}`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300"
            aria-label={tL(lang, '稍后决定', 'Decide later')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center bg-slate-950/75 rounded-xl p-3 border border-slate-800 text-xs">
          <div>
            <div className="text-[10px] text-slate-400">{tL(lang, '赛季表现', 'Season Record')}</div>
            <div className="font-black text-white mt-0.5">
              {tL(
                lang,
                `${decision.seasonApps}场 ${decision.seasonGoals}球`,
                `${decision.seasonApps} Apps · ${decision.seasonGoals} G`
              )}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">{tL(lang, '赛季均分', 'Avg Rating')}</div>
            <div className="font-black text-amber-400 mt-0.5">{decision.avgRating.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">{tL(lang, '当前市场身价', 'Market Value')}</div>
            <div className="font-black text-emerald-400 mt-0.5">
              {formatMoney(decision.currentMarketValue)}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-slate-800/50 border border-slate-700/70 p-3 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-300">{tL(lang, '协议约定买断金额', 'Agreed Buy Option')}</span>
            <span className="font-black text-amber-300">{formatMoney(decision.buyOptionFee)}</span>
          </div>
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>{tL(lang, '俱乐部当前转会预算', 'Available Transfer Budget')}</span>
            <span className={affordable ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              {formatMoney(userClub.transferBudget)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => onResolve(decision.loanDealId, true)}
            disabled={!affordable}
            className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-black text-xs flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            {tL(
              lang,
              `激活买断（${formatMoney(decision.buyOptionFee)}）`,
              `Trigger Clause (${formatMoney(decision.buyOptionFee)})`
            )}
          </button>
          <button
            onClick={() => onResolve(decision.loanDealId, false)}
            className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs"
          >
            {tL(lang, '放弃买断 · 归还原队', 'Decline & Return')}
          </button>
        </div>
      </div>
    </div>
  );
};
