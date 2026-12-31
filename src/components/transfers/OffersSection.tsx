import React from 'react';
import {
  Check,
  Handshake,
  Inbox,
  UserPlus,
  X
} from 'lucide-react';
import type { GameState, Player, TransferOffer } from '../../types/game';
import {
  formatCALabel,
  formatMoney,
  positionColor,
  positionLabel
} from '../../engine/utils';
import { getBuyerWealthProfile } from '../../engine/transferEngine';
import { ClubBadge } from '../ClubBadge';
import { PlayerAvatar } from '../PlayerAvatar';
import {
  displayClubName,
  displayPlayerName,
  type LanguageCode,
  tL
} from '../../i18n';
import { POSITION_EN } from '../../i18n/gameLabels';

interface OffersSectionProps {
  state: GameState;
  hideCA: boolean;
  lang: LanguageCode;
  onSelectPlayer: (p: Player) => void;
  onSelectClub: (clubId: string) => void;
  onRespondOffer: (offerId: string, accept: boolean, kind: 'transfer' | 'loan') => void;
  onNegotiateOffer: (offer: TransferOffer) => void;
}

export const OffersSection: React.FC<OffersSectionProps> = ({
  state,
  hideCA,
  lang,
  onSelectPlayer,
  onSelectClub,
  onRespondOffer,
  onNegotiateOffer
}) => {
  const offers = state.transferOffers;

  return (
    <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-bold text-white flex items-center gap-2">
          <Inbox className="w-4 h-4 text-emerald-400" />
          {tL(lang, '收到的转会与租借报价', 'Incoming Transfer & Loan Offers')}
        </div>
        <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
          {tL(lang, `共 ${offers.length} 份`, `${offers.length} total`)}
        </span>
      </div>

      {offers.length === 0 ? (
        <div className="text-xs text-slate-400 py-8 text-center flex flex-col items-center gap-2 bg-slate-950/50 rounded-xl border border-slate-800">
          <UserPlus className="w-6 h-6 text-slate-500" />
          {tL(
            lang,
            '暂无其他俱乐部报价。您可以在球员详情页「挂牌出售」或「挂牌外租练级」。',
            'No incoming offers yet. List players for sale or loan from their profile page.'
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {offers.map((offer) => {
            const p = state.players[offer.playerId];
            const buyer = state.clubs[offer.fromClubId];
            if (!p || !buyer) return null;

            const isLoan = offer.kind === 'loan';
            const isOpen = offer.status === 'pending' || offer.status === 'countered';
            const wealth = !isLoan ? getBuyerWealthProfile(buyer, p) : null;
            const round = Math.min(4, Math.max(1, offer.round ?? 1));
            const diffPct =
              !isLoan && p.marketValue > 0
                ? Math.round(((offer.fee - p.marketValue) / p.marketValue) * 100)
                : 0;

            return (
              <div
                key={offer.id}
                className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                  isOpen
                    ? 'bg-slate-950/70 border-slate-700'
                    : 'bg-slate-950/40 border-slate-800 opacity-85'
                }`}
              >
                {/* Header: Buyer Club + Type + Date */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectClub(buyer.id)}
                    className="flex items-center gap-2 min-w-0 text-left group"
                  >
                    <ClubBadge club={buyer} size="xs" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-sky-300 group-hover:underline truncate">
                        {displayClubName(buyer, false, lang)}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {offer.date}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                    {wealth && wealth.tier !== 'standard' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-amber-500/15 border-amber-500/40 text-amber-300 whitespace-nowrap">
                        {lang === 'en' ? wealth.labelEn : wealth.labelZh}
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border whitespace-nowrap ${
                        isLoan
                          ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      }`}
                    >
                      {isLoan ? tL(lang, '租借', 'Loan') : tL(lang, '转会', 'Transfer')}
                    </span>
                  </div>
                </div>

                {/* Middle: Player info + Big Offer Figure */}
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectPlayer(p)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  >
                    <span className="shrink-0">
                      <PlayerAvatar
                        avatar={p.avatar}
                        primaryColor={state.clubs[state.userClubId]?.primaryColor}
                        secondaryColor={state.clubs[state.userClubId]?.secondaryColor}
                        size="sm"
                        playerKey={p.englishName ?? p.name}
                        playerId={p.id}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-white truncate">
                        {displayPlayerName(p, lang)}
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[10px] font-bold px-1 rounded border ${positionColor(p.position)}`}>
                          {lang === 'en' ? POSITION_EN[p.position] : positionLabel(p.position)}
                        </span>
                        <span className="tabular-nums">{tL(lang, `${p.age}岁`, `${p.age}y`)}</span>
                        <span>·</span>
                        <span className="tabular-nums font-semibold text-slate-300">
                          CA {hideCA ? formatCALabel(p.ca, { compact: true }) : p.ca}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="text-right shrink-0">
                    <div className="text-base sm:text-lg font-black text-emerald-400 tabular-nums leading-tight">
                      {isLoan ? `${offer.wagePct ?? 80}%` : formatMoney(offer.fee)}
                    </div>
                    <div className="text-[10px] tabular-nums flex items-center justify-end gap-1 mt-0.5">
                      {isLoan ? (
                        <span className="text-slate-400">
                          {tL(lang, `周薪分担 · 租费 ${formatMoney(offer.fee)}`, `Wage share · Fee ${formatMoney(offer.fee)}`)}
                        </span>
                      ) : (
                        <>
                          <span className="text-slate-400">{tL(lang, `估值 ${formatMoney(p.marketValue)}`, `Val ${formatMoney(p.marketValue)}`)}</span>
                          <span
                            className={`font-bold ${
                              diffPct >= 10
                                ? 'text-emerald-400'
                                : diffPct < 0
                                  ? 'text-rose-400'
                                  : 'text-slate-300'
                            }`}
                          >
                            {diffPct >= 0 ? `+${diffPct}%` : `${diffPct}%`}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Round Progress Bar */}
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold text-slate-400 shrink-0 tabular-nums">
                    {tL(lang, `谈判第 ${round}/4 轮`, `Round ${round}/4`)}
                  </span>
                  <div className="flex-1 grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full ${
                          step <= round
                            ? !isOpen && offer.status === 'rejected'
                              ? 'bg-rose-500'
                              : !isOpen && offer.status === 'accepted'
                                ? 'bg-emerald-500'
                                : 'bg-amber-400'
                            : 'bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                  {(offer.sellOnPct ?? 0) > 0 && (
                    <span className="text-[10px] font-bold text-sky-300 shrink-0 tabular-nums">
                      {tL(lang, `二转 ${offer.sellOnPct}%`, `${offer.sellOnPct}% sell-on`)}
                    </span>
                  )}
                </div>

                {offer.lastMessage && (
                  <div className="text-[11px] text-amber-300 bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5 leading-snug">
                    {offer.lastMessage}
                  </div>
                )}

                {/* Action Row */}
                {isOpen ? (
                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onRespondOffer(offer.id, true, offer.kind)}
                      className="min-h-[34px] px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{tL(lang, '接受', 'Accept')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNegotiateOffer(offer)}
                      className="min-h-[34px] px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Handshake className="w-3.5 h-3.5 shrink-0" />
                      <span>{isLoan ? tL(lang, '谈判', 'Negotiate') : tL(lang, '还价', 'Counter')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondOffer(offer.id, false, offer.kind)}
                      className="min-h-[34px] px-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <X className="w-3.5 h-3.5 shrink-0" />
                      <span>{tL(lang, '拒绝', 'Reject')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-0.5 text-[11px] font-semibold">
                    <span
                      className={`px-2 py-0.5 rounded border ${
                        offer.status === 'accepted'
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      {offer.status === 'accepted'
                        ? tL(lang, '已成交', 'Accepted')
                        : tL(lang, '已拒绝', 'Rejected')}
                    </span>
                    {offer.status === 'rejected' && (
                      <span className="text-slate-400">
                        {tL(lang, '14 天内不再接触', '14d cooldown')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
