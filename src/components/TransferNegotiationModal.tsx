import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Handshake,
  Hourglass,
  ShieldAlert,
  X
} from 'lucide-react';
import type { GameState, Player, SquadStatus, TransferOffer } from '../types/game';
import {
  cancelPendingTransferDeal,
  counterIncomingOffer,
  getActivePendingDealForPlayer,
  getClubExpectedValuation,
  getTransferCooldownRemaining,
  submitPendingClubBid,
  submitPendingContractOffer,
  submitPendingLoanBid,
  type ContractTerms,
  type TransferBidTerms
} from '../engine/transferEngine';
import { calculateFairWage, formatMoney, formatWage } from '../engine/utils';
import { areArchRivals, computeAgentCommissionFee, getRecommendedAgentPct } from '../engine/rivalryAndAgentEngine';
import { pushBackHandler } from '../utils/nativeDisplay';
import { DualBidControl } from './DualBidControl';
import { PlayerAvatar } from './PlayerAvatar';

interface TransferNegotiationModalProps {
  player: Player;
  state: GameState;
  initialMode?: 'transfer' | 'loan';
  incomingOffer?: TransferOffer; // When negotiating an incoming bid on user's player!
  onClose: () => void;
  onCommitState: (
    mutator: (draft: GameState) => { ok?: boolean; message?: string } | void,
    toastMsg: string
  ) => void;
}

const parseNum = (raw: string) => parseInt(raw, 10) || 0;

export const TransferNegotiationModal: React.FC<TransferNegotiationModalProps> = ({
  player,
  state,
  initialMode = 'transfer',
  incomingOffer,
  onClose,
  onCommitState
}) => {
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const userClub = state.clubs[state.userClubId];
  const sellingClub = player.clubId ? state.clubs[player.clubId] : null;
  const buyerClub = incomingOffer ? state.clubs[incomingOffer.fromClubId] : null;
  const fairWage = calculateFairWage(player.ca);
  const cooldownDays = incomingOffer ? 0 : getTransferCooldownRemaining(state, player.id);
  const isArchRival = Boolean(
    !incomingOffer && player.clubId && areArchRivals(state.clubs, state.userClubId, player.clubId)
  );
  const valStrategy = getClubExpectedValuation(state, player);
  const activeDeal = incomingOffer ? undefined : getActivePendingDealForPlayer(state, player.id);
  const activePitch = incomingOffer
    ? undefined
    : (state.agentPitches ?? []).find((ap) => ap.playerId === player.id);

  const isWaitingReply =
    activeDeal?.stage === 'club_review' ||
    activeDeal?.stage === 'agent_review' ||
    activeDeal?.stage === 'medical';

  const initialStage =
    isArchRival || cooldownDays > 0
      ? 'failed'
      : isWaitingReply
        ? 'waiting'
        : activeDeal?.stage === 'agent_negotiation' || activeDeal?.stage === 'agent_counter'
          ? 'agent_contract'
          : 'club_bid';

  const [mode, setMode] = useState<'transfer' | 'loan'>(activeDeal?.mode ?? initialMode);
  const [stage, setStage] = useState<'club_bid' | 'agent_contract' | 'waiting' | 'failed'>(
    initialStage
  );

  // Unrestricted numeric string inputs for Transfer Fee structure
  const defaultBase =
    activeDeal?.bid.baseFee ??
    Math.round(
      (activePitch ? activePitch.askingFee * 0.8 : player.marketValue * 0.85) / 50_000
    ) * 50_000;
  const defaultInst =
    activeDeal?.bid.installmentsFee ??
    Math.round(
      (activePitch ? activePitch.askingFee * 0.2 : player.marketValue * 0.2) / 50_000
    ) * 50_000;
  const defaultAddOn =
    activeDeal?.bid.addOnFee ?? Math.round((player.marketValue * 0.12) / 50_000) * 50_000;

  const [baseFeeStr, setBaseFeeStr] = useState<string>(String(defaultBase));
  const [installmentsStr, setInstallmentsStr] = useState<string>(String(defaultInst));
  const [addOnStr, setAddOnStr] = useState<string>(String(defaultAddOn));
  const [sellOnPct, setSellOnPct] = useState<number>(
    activeDeal?.bid.sellOnPct ?? (player.age <= 22 ? 15 : 10)
  );
  const [bidRound] = useState<number>(activeDeal?.bid.round ?? 1);

  // Incoming Counter-offer Terms (unrestricted free input — supports BOTH Transfer & Loan!)
  const isIncomingLoan = incomingOffer?.kind === 'loan';
  const defaultAsked = incomingOffer
    ? isIncomingLoan
      ? incomingOffer.fee
      : Math.max(incomingOffer.fee + 500_000, Math.round((player.marketValue * 1.18) / 50_000) * 50_000)
    : player.marketValue;
  const [askedFeeStr, setAskedFeeStr] = useState<string>(String(defaultAsked));
  const [askedSellOn, setAskedSellOn] = useState<number>(incomingOffer?.sellOnPct ?? 10);
  const [askedWagePct, setAskedWagePct] = useState<number>(
    Math.min(100, (incomingOffer?.wagePct ?? 70) + 10)
  );
  const [askedBuyoutStr, setAskedBuyoutStr] = useState<string>(
    String(
      incomingOffer?.buyOptionFee ??
        Math.round((player.marketValue * 1.15) / 50_000) * 50_000
    )
  );

  // Unrestricted Contract Terms (FM27 clauses — free typing!)
  const [weeklyWageStr, setWeeklyWageStr] = useState<string>(
    String(activeDeal?.contract?.weeklyWage ?? Math.max(fairWage, player.wage))
  );
  const [signingBonusStr, setSigningBonusStr] = useState<string>(
    String(activeDeal?.contract?.signingBonus ?? fairWage * 4)
  );
  const [agentCommissionPct, setAgentCommissionPct] = useState<number>(
    activeDeal?.contract?.agentCommissionPct ??
      activePitch?.commissionPct ??
      getRecommendedAgentPct(player)
  );
  const [agentFeeStr, setAgentFeeStr] = useState<string>(
    String(
      activeDeal?.contract?.agentFee ??
        computeAgentCommissionFee(
          defaultBase + defaultInst,
          activeDeal?.contract?.weeklyWage ?? Math.max(fairWage, player.wage),
          activeDeal?.contract?.years ?? 3,
          activeDeal?.contract?.agentCommissionPct ??
            activePitch?.commissionPct ??
            getRecommendedAgentPct(player)
        )
    )
  );
  const [goalBonusStr, setGoalBonusStr] = useState<string>(
    String(activeDeal?.contract?.goalBonus ?? Math.round((fairWage * 0.12) / 500) * 500)
  );
  const [years, setYears] = useState<number>(activeDeal?.contract?.years ?? 3);
  const [squadStatus, setSquadStatus] = useState<SquadStatus>(
    activeDeal?.contract?.squadStatus ?? (player.ca >= 150 ? '核心主力' : '重要轮换')
  );
  const [contractRound] = useState<number>(activeDeal?.contract?.round ?? 1);

  // Loan Terms (unrestricted free typing + slider convenience)
  const [loanFeeStr, setLoanFeeStr] = useState<string>(
    String(player.loanListed ? 0 : Math.round((player.marketValue * 0.06) / 50_000) * 50_000)
  );
  const [wagePct, setWagePct] = useState<number>(player.loanListed ? 50 : 75);
  const [buyOptionStr, setBuyOptionStr] = useState<string>(
    String(Math.round((player.marketValue * 1.05) / 50_000) * 50_000)
  );
  const [includeBuyOption, setIncludeBuyOption] = useState<boolean>(true);

  const [logs, setLogs] = useState<string[]>(() => {
    if (activeDeal) {
      return activeDeal.history.length > 0 ? activeDeal.history : [activeDeal.lastMessage];
    }
    if (incomingOffer && buyerClub) {
      return [
        incomingOffer.kind === 'loan'
          ? `${buyerClub.name} 正式提交租借申请：愿承担 ${incomingOffer.wagePct ?? 80}% 周薪${incomingOffer.fee > 0 ? `并支付租借费 ${formatMoney(incomingOffer.fee)}` : ''} 租借 ${player.name}。您可以直接还价周薪比例、租借费或买断条款！`
          : `${buyerClub.name} 正式提交报价：${formatMoney(incomingOffer.fee)} 求购我方球员 ${player.name}（市场身价 ${formatMoney(
              player.marketValue
            )}）。您可以直接还价或拒绝！`
      ];
    }
    if (isArchRival) {
      return [
        `⛔ 【德比死敌封锁协议】${sellingClub?.name ?? '对方俱乐部'} 与 ${userClub.name} 存在同城/百年世仇关系，双方董事会及球员严词拒绝任何直接转会或租借！`
      ];
    }
    if (cooldownDays > 0) {
      return [
        `⛔ 冷却期内：上次谈判破裂不久，${sellingClub?.name ?? '对方'} 拒绝再次会面，至少还需等待 ${cooldownDays} 天（满2周）方可重新报价。`
      ];
    }
    return [
      `【体育总监评估】${valStrategy.strategyHint}（预估成交价约 ${formatMoney(valStrategy.expectedFee)}）`,
      state.deadlineDay?.participating
        ? `⚡ 当前处于转会截止日（${state.deadlineDay.currentHour}:00），双方开启加急热线，预计 1 小时内获对方回复。`
        : `正在向 ${sellingClub?.name ?? '对方'} 递交正式报价函，预计需 1-2 个工作日获对方书面答复。`
    ];
  });

  const baseFee = parseNum(baseFeeStr);
  const installmentsFee = parseNum(installmentsStr);
  const addOnFee = parseNum(addOnStr);
  const askedFee = parseNum(askedFeeStr);
  const weeklyWage = parseNum(weeklyWageStr);
  const signingBonus = parseNum(signingBonusStr);
  const agentFee = parseNum(agentFeeStr);
  const goalBonus = parseNum(goalBonusStr);
  const loanFee = parseNum(loanFeeStr);
  const buyOptionFee = parseNum(buyOptionStr);
  const askedBuyout = parseNum(askedBuyoutStr);

  const appendLog = (msg: string) => setLogs((prev) => [msg, ...prev]);

  const handleSubmitIncomingCounter = () => {
    if (!incomingOffer) return;
    let feedbackMsg = '';
    let closeModal = false;
    let broken = false;

    onCommitState((draft) => {
      const res = counterIncomingOffer(
        draft,
        incomingOffer.id,
        askedFee,
        askedSellOn,
        isIncomingLoan ? askedWagePct : undefined,
        isIncomingLoan ? askedBuyout : undefined
      );
      feedbackMsg = res.message;
      if (res.accepted) closeModal = true;
      if (res.walkedAway) broken = true;
      return { ok: res.ok, message: res.message };
    }, '已提交反报价');

    appendLog(`【还价结果】${feedbackMsg}`);
    if (closeModal) onClose();
    if (broken) setStage('failed');
  };

  const handleSubmitClubBid = () => {
    const terms: TransferBidTerms = {
      baseFee,
      installmentsFee,
      addOnFee,
      sellOnPct,
      round: bidRound
    };
    let resMsg = '';
    let ok = false;
    onCommitState((draft) => {
      const out = submitPendingClubBid(draft, player.id, terms, activeDeal?.id);
      ok = out.ok;
      resMsg = out.message;
      return { ok: out.ok, message: out.message };
    }, `已递交对 ${player.name} 的转会报价`);

    if (resMsg) appendLog(resMsg);
    if (ok) {
      setStage('waiting');
    } else if (isArchRival) {
      setStage('failed');
    }
  };

  const handleSubmitContract = () => {
    if (!activeDeal) return;
    const contract: ContractTerms = {
      weeklyWage,
      signingBonus,
      agentFee,
      agentCommissionPct,
      goalBonus,
      years,
      squadStatus,
      round: contractRound
    };
    let resMsg = '';
    let ok = false;
    onCommitState((draft) => {
      const out = submitPendingContractOffer(draft, activeDeal.id, contract);
      ok = out.ok;
      resMsg = out.message;
      return { ok: out.ok, message: out.message };
    }, `已送达 ${player.name} 个人合同`);

    if (resMsg) appendLog(resMsg);
    if (ok) {
      setStage('waiting');
    }
  };

  const handleSubmitLoan = () => {
    let resMsg = '';
    let ok = false;
    onCommitState((draft) => {
      const out = submitPendingLoanBid(draft, player.id, {
        loanFee,
        wagePct,
        buyOptionFee: includeBuyOption ? buyOptionFee : 0,
        squadStatus
      });
      ok = out.ok;
      resMsg = out.message;
      return { ok: out.ok, message: out.message };
    }, `已提交租借 ${player.name} 申请`);

    if (resMsg) appendLog(resMsg);
    if (ok) {
      setStage('waiting');
    }
  };

  const handleWithdrawDeal = () => {
    if (!activeDeal) return;
    onCommitState((draft) => {
      cancelPendingTransferDeal(draft, activeDeal.id);
    }, `已撤回 ${player.name} 的转会谈判`);
    onClose();
  };

  const pipelineSteps = [
    { key: 'bid', label: '1. 俱乐部报价', done: Boolean(activeDeal && activeDeal.stage !== 'club_review' && activeDeal.stage !== 'club_counter') },
    { key: 'contract', label: '2. 个人合同', done: Boolean(activeDeal && (activeDeal.stage === 'medical' || activeDeal.stage === 'completed')) },
    { key: 'medical', label: '3. 体检官宣', done: activeDeal?.stage === 'completed' }
  ];

  return (
    <div className="fixed inset-0 z-[65] bg-[#0b111e] flex flex-col overflow-hidden">
      {/* Full-Screen Header */}
      <div className="px-4 pb-3 safe-modal-top bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="max-w-3xl mx-auto w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar
              avatar={player.avatar}
              primaryColor={(buyerClub ?? sellingClub)?.primaryColor}
              secondaryColor={(buyerClub ?? sellingClub)?.secondaryColor}
              size="sm"
            />
            <div className="min-w-0">
              <div className="font-black text-sm sm:text-base text-white flex items-center gap-1.5 truncate">
                <Handshake className="w-4 h-4 text-emerald-400 shrink-0" />
                {incomingOffer
                  ? `收到求购报价 · ${player.name}`
                  : `${player.name} · 转会/租借谈判桌`}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {incomingOffer
                  ? `求购方 ${buyerClub?.name ?? ''} · 我方评估 ${formatMoney(player.marketValue)} · 谈判 ${state.manager.attributes.negotiation}`
                  : `${sellingClub?.name ?? '自由身'} · 可用预算 ${formatMoney(userClub.transferBudget)} · 谈判 ${state.manager.attributes.negotiation}`}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 shrink-0"
            aria-label="关闭谈判室"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Full-Screen Body */}
      <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
        {/* Multi-stage progress bar */}
        {!incomingOffer && (
          <div className="grid grid-cols-3 gap-2">
            {pipelineSteps.map((step) => (
              <div
                key={step.key}
                className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
                  step.done
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900/90 border-slate-800 text-slate-400'
                }`}
              >
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${step.done ? 'text-emerald-400' : 'text-slate-600'}`} />
                <span className="truncate">{step.label}</span>
              </div>
            ))}
          </div>
        )}

        {/* Live Negotiation Transcript Log */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2 max-h-40 overflow-y-auto">
          {logs.map((line, i) => (
            <div
              key={i}
              className={`text-xs leading-relaxed ${
                i === 0 ? 'text-amber-200 font-bold' : 'text-slate-400'
              }`}
            >
              {line}
            </div>
          ))}
        </div>

        {stage === 'failed' ? (
          <div className="p-6 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-center space-y-3">
            {cooldownDays > 0 ? (
              <Clock className="w-10 h-10 text-amber-400 mx-auto" />
            ) : (
              <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
            )}
            <div className="text-base font-black text-rose-200">
              {isArchRival
                ? '⛔ 德比死敌封锁协议（严禁直接转会/租借）'
                : cooldownDays > 0
                  ? `转会冷却期限制（尚余 ${cooldownDays} 天）`
                  : '本次谈判已破裂终止（冷却 14 天）'}
            </div>
            <div className="text-xs text-slate-300">
              {isArchRival
                ? `${sellingClub?.name ?? '对方俱乐部'} 与 ${userClub.name} 存在百年德比死敌关系，双方董事会与球员均拒绝直接交易。`
                : '按照职业足球谈判规则，谈判谈崩后需间隔至少两周才可重新重启接触。'}
            </div>
            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-slate-800 text-white text-xs font-bold"
            >
              退出谈判桌
            </button>
          </div>
        ) : stage === 'waiting' && activeDeal ? (
          <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 text-center space-y-3">
            <Hourglass className="w-10 h-10 text-emerald-400 mx-auto animate-pulse" />
            <div className="text-base font-black text-white">
              {activeDeal.stage === 'club_review' && '⏳ 对方俱乐部审核报价中'}
              {activeDeal.stage === 'agent_review' && '⏳ 球员与经纪人评估合同条款中'}
              {activeDeal.stage === 'medical' && '🩺 个人条款签字！明日安排体检并官宣'}
            </div>
            <div className="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
              {activeDeal.lastMessage}
            </div>
            <div className="text-[11px] font-bold text-amber-300">
              {activeDeal.deadlineFastTrackHour !== undefined
                ? `预计截止日 ${String(activeDeal.deadlineFastTrackHour).padStart(2, '0')}:00 热线答复（请在截止日大厅点击「推进 1 小时」）`
                : `预计回复日期：${activeDeal.respondOnDate}（请返回首页点击「推进 1 天」或「继续」）`}
            </div>
            <div className="flex justify-center gap-2.5 pt-2">
              <button
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                保留进展并返回日程
              </button>
              <button
                onClick={handleWithdrawDeal}
                className="px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-rose-300 text-xs font-bold"
              >
                撤回本次接洽
              </button>
            </div>
          </div>
        ) : incomingOffer ? (
          /* INCOMING OFFER COUNTER-OFFER PANEL (Dual Slider + Free Manual Input) */
          <div className="bg-slate-900/90 border border-emerald-500/35 rounded-2xl p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between font-bold text-white">
              <span>
                {isIncomingLoan
                  ? `对方租借报价：承担 ${incomingOffer.wagePct ?? 80}% 周薪 · 租借费 ${formatMoney(incomingOffer.fee)}`
                  : `对方最新出价：${formatMoney(incomingOffer.fee)}`}
              </span>
              <span className="text-amber-300">
                第 {incomingOffer.round ?? 1}/4 轮还价磋商
              </span>
            </div>

            {isIncomingLoan ? (
              <div className="space-y-2.5">
                <DualBidControl
                  label="要求对方承担周薪比例 (%)"
                  value={askedWagePct}
                  onChange={setAskedWagePct}
                  min={30}
                  max={100}
                  step={5}
                  strictMax
                  formatDisplay={(v) => `${v}% (${formatWage(Math.round((player.wage * v) / 100))})`}
                  unitHint="%"
                  presets={[
                    { label: '70%', value: 70 },
                    { label: '85%', value: 85 },
                    { label: '100%全包', value: 100 }
                  ]}
                />
                <DualBidControl
                  label="要求租借费 (€)"
                  value={askedFee}
                  onChange={(v) => setAskedFeeStr(String(v))}
                  min={0}
                  max={Math.max(1_000_000, Math.round((player.marketValue * 0.25) / 50_000) * 50_000)}
                  step={50_000}
                  formatDisplay={formatMoney}
                  unitHint="€"
                  presets={[
                    { label: '免租借费', value: 0 },
                    { label: '估值5%', value: Math.round((player.marketValue * 0.05) / 50_000) * 50_000 },
                    { label: '估值10%', value: Math.round((player.marketValue * 0.1) / 50_000) * 50_000 }
                  ]}
                />
                <DualBidControl
                  label="附加可选买断条款 (€，填0则纯租借)"
                  value={askedBuyout}
                  onChange={(v) => setAskedBuyoutStr(String(v))}
                  min={0}
                  max={Math.max(5_000_000, Math.round((player.marketValue * 1.6) / 50_000) * 50_000)}
                  step={50_000}
                  formatDisplay={formatMoney}
                  unitHint="€"
                  presets={[
                    { label: '无买断', value: 0 },
                    { label: '1.15x身价', value: Math.round((player.marketValue * 1.15) / 50_000) * 50_000 }
                  ]}
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                <DualBidControl
                  label="我方要求转会费总价 (€)"
                  value={askedFee}
                  onChange={(v) => setAskedFeeStr(String(v))}
                  min={50_000}
                  max={Math.max(10_000_000, Math.round((player.marketValue * 2.2) / 50_000) * 50_000)}
                  step={50_000}
                  formatDisplay={formatMoney}
                  unitHint="€"
                  helperText="支持拖动滑块快速增减，或直接点击输入框填写任意金额"
                  presets={[
                    { label: '市场估值', value: Math.round(player.marketValue / 50_000) * 50_000 },
                    { label: '+15%溢价', value: Math.round((player.marketValue * 1.15) / 50_000) * 50_000 },
                    { label: '+30%强留', value: Math.round((player.marketValue * 1.3) / 50_000) * 50_000 }
                  ]}
                />

                <DualBidControl
                  label="附加未来二次转会分成 (%)"
                  value={askedSellOn}
                  onChange={setAskedSellOn}
                  min={0}
                  max={35}
                  step={5}
                  strictMax
                  formatDisplay={(v) => `${v}%`}
                  unitHint="%"
                  presets={[
                    { label: '0%', value: 0 },
                    { label: '15%', value: 15 },
                    { label: '25%', value: 25 }
                  ]}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                onClick={handleSubmitIncomingCounter}
                className="py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
              >
                {isIncomingLoan ? `还价：${askedWagePct}%薪 + ${formatMoney(askedFee)}` : `提交还价：${formatMoney(askedFee)}`}
              </button>
              <button
                onClick={() => {
                  onCommitState((draft) => {
                    const o = draft.transferOffers.find((x) => x.id === incomingOffer.id);
                    if (o) o.status = 'rejected';
                  }, `已拒绝 ${buyerClub?.shortName ?? '对方'} 的报价`);
                  onClose();
                }}
                className="py-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold"
              >
                直接拒绝求购
              </button>
              <button
                onClick={onClose}
                className="py-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 font-bold"
              >
                暂缓保留报价
              </button>
            </div>
          </div>
        ) : mode === 'transfer' && stage === 'club_bid' ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setMode('transfer')}
                className="py-2 rounded-lg font-bold flex items-center justify-center gap-1 bg-emerald-600 text-white"
              >
                <DollarSign className="w-3.5 h-3.5" /> 永久转会架构（分期+浮动）
              </button>
              <button
                onClick={() => setMode('loan')}
                className="py-2 rounded-lg font-bold flex items-center justify-center gap-1 text-slate-400 hover:text-white"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> 租借协议（含买断）
              </button>
            </div>

            <div className="flex items-center justify-between text-slate-200 font-bold">
              <span>第一步：俱乐部转会费用结构（第 {bidRound}/4 轮）</span>
              <span className="text-emerald-400 font-black">
                总成本 {formatMoney(baseFee + installmentsFee + addOnFee)}
              </span>
            </div>

            <div className="space-y-2.5">
              {activePitch && (
                <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl p-2.5 text-[11px] text-emerald-300 space-y-0.5">
                  <div className="font-black">💼 经纪人主动推销特惠通道已激活</div>
                  <div>
                    参考直批买断总包：{formatMoney(activePitch.askingFee)}（经纪抽成约定 {activePitch.commissionPct}%）·「{activePitch.reason}」
                  </div>
                </div>
              )}
              <DualBidControl
                label="即期现金首付 (€)"
                value={baseFee}
                onChange={(v) => setBaseFeeStr(String(v))}
                min={0}
                max={Math.max(2_000_000, Math.round((player.marketValue * 2.1) / 50_000) * 50_000)}
                step={50_000}
                formatDisplay={formatMoney}
                unitHint="€"
                helperText={`卖方预期参考价 ${formatMoney(valStrategy.expectedFee)} · 滑动或手动输入任意数额`}
                presets={[
                  { label: '0.8x', value: Math.round((valStrategy.expectedFee * 0.8) / 50_000) * 50_000 },
                  { label: '预期价', value: valStrategy.expectedFee },
                  { label: '1.15x秒过', value: Math.round((valStrategy.expectedFee * 1.15) / 50_000) * 50_000 }
                ]}
              />

              <DualBidControl
                label="12 个月分期付款 (€)"
                value={installmentsFee}
                onChange={(v) => setInstallmentsStr(String(v))}
                min={0}
                max={Math.max(1_000_000, Math.round((player.marketValue * 1.2) / 50_000) * 50_000)}
                step={50_000}
                formatDisplay={formatMoney}
                unitHint="€"
                helperText="分 12 个月于每月 1 日自动结清首年分期款"
                presets={[
                  { label: '无分期', value: 0 },
                  { label: '20%分期', value: Math.round((player.marketValue * 0.2) / 50_000) * 50_000 },
                  { label: '40%分期', value: Math.round((player.marketValue * 0.4) / 50_000) * 50_000 }
                ]}
              />

              <DualBidControl
                label="25场里程碑表现浮动 (€)"
                value={addOnFee}
                onChange={(v) => setAddOnStr(String(v))}
                min={0}
                max={Math.max(500_000, Math.round((player.marketValue * 0.6) / 50_000) * 50_000)}
                step={50_000}
                formatDisplay={formatMoney}
                unitHint="€"
                helperText="代表一线队正式出场满 25 场后兑付"
                presets={[
                  { label: '清零', value: 0 },
                  { label: '15%浮动', value: Math.round((player.marketValue * 0.15) / 50_000) * 50_000 }
                ]}
              />

              <DualBidControl
                label="未来二次转会分成 (Sell-on %)"
                value={sellOnPct}
                onChange={setSellOnPct}
                min={0}
                max={30}
                step={5}
                strictMax
                formatDisplay={(v) => `${v}%`}
                unitHint="%"
                presets={[
                  { label: '0%', value: 0 },
                  { label: '10%', value: 10 },
                  { label: '20%', value: 20 }
                ]}
              />
            </div>

            <button
              onClick={handleSubmitClubBid}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-lg"
            >
              发送转会报价（首付 {formatMoney(baseFee)} + 分期 {formatMoney(installmentsFee)}）
            </button>
          </div>
        ) : mode === 'transfer' && stage === 'agent_contract' ? (
          <div className="space-y-4 text-xs">
            <div className="text-emerald-300 font-bold text-sm">
              ✅ 俱乐部已放行！第二步：向经纪人提交个人合同条款（第 {contractRound}/4 轮）
            </div>
            <div className="space-y-2.5">
              <DualBidControl
                label="周薪报价 (€)"
                value={weeklyWage}
                onChange={(v) => setWeeklyWageStr(String(v))}
                min={5_000}
                max={Math.max(100_000, Math.round((fairWage * 2.8) / 1_000) * 1_000)}
                step={1_000}
                formatDisplay={formatWage}
                unitHint="€/周"
                helperText={`球员身价估值周薪 ${formatWage(fairWage)} · 滑动与手动双模式`}
                presets={[
                  { label: '0.9x', value: Math.round((fairWage * 0.9) / 1_000) * 1_000 },
                  { label: '公平价', value: fairWage },
                  { label: '1.2x顶薪', value: Math.round((fairWage * 1.2) / 1_000) * 1_000 }
                ]}
              />

              <DualBidControl
                label="签字费 (€)"
                value={signingBonus}
                onChange={(v) => setSigningBonusStr(String(v))}
                min={0}
                max={Math.max(500_000, fairWage * 16)}
                step={10_000}
                formatDisplay={formatMoney}
                unitHint="€"
              />

              <DualBidControl
                label="经纪人抽成比率 (%)"
                value={agentCommissionPct}
                onChange={(pct) => {
                  setAgentCommissionPct(pct);
                  setAgentFeeStr(
                    String(
                      computeAgentCommissionFee(baseFee + installmentsFee, weeklyWage, years, pct)
                    )
                  );
                }}
                min={2}
                max={20}
                step={1}
                strictMax
                formatDisplay={(v) => `${v}%`}
                unitHint="%"
                helperText={`按转会费与合约期总额提取 ${agentCommissionPct}% 中介抽成佣金`}
                presets={[
                  { label: '4%优惠', value: 4 },
                  { label: '7%标准', value: 7 },
                  { label: '12%超代', value: 12 }
                ]}
              />

              <DualBidControl
                label="经纪人佣金实付 (€)"
                value={agentFee}
                onChange={(v) => setAgentFeeStr(String(v))}
                min={0}
                max={Math.max(1_000_000, Math.round((baseFee + installmentsFee) * 0.25))}
                step={5_000}
                formatDisplay={formatMoney}
                unitHint="€"
              />

              <DualBidControl
                label="每球 / 零封奖 (€)"
                value={goalBonus}
                onChange={(v) => setGoalBonusStr(String(v))}
                min={0}
                max={Math.max(50_000, Math.round(fairWage * 0.6))}
                step={1_000}
                formatDisplay={formatMoney}
                unitHint="€"
              />

              <DualBidControl
                label="合同年限"
                value={years}
                onChange={setYears}
                min={1}
                max={5}
                step={1}
                strictMax
                formatDisplay={(v) => `${v} 年`}
                unitHint="年"
                presets={[
                  { label: '2年', value: 2 },
                  { label: '3年', value: 3 },
                  { label: '4年', value: 4 },
                  { label: '5年', value: 5 }
                ]}
              />

              <div className="fm-card rounded-2xl border border-slate-700/70 bg-slate-900/75 p-3">
                <span className="text-[11px] font-bold text-slate-300 block mb-1.5">球队地位承诺</span>
                <select
                  value={squadStatus}
                  onChange={(e) => setSquadStatus(e.target.value as SquadStatus)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
                >
                  {(['核心主力', '重要轮换', '替补球员', '未来新星'] as const).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={handleSubmitContract}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-lg"
            >
              送出正式合同条款（{formatWage(weeklyWage)} · {years}年）
            </button>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setMode('transfer')}
                className="py-2 rounded-lg font-bold flex items-center justify-center gap-1 text-slate-400 hover:text-white"
              >
                <DollarSign className="w-3.5 h-3.5" /> 永久转会谈判
              </button>
              <button
                onClick={() => setMode('loan')}
                className="py-2 rounded-lg font-bold flex items-center justify-center gap-1 bg-sky-600 text-white"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> 租借协议（含买断）
              </button>
            </div>

            <div className="space-y-2.5">
              <DualBidControl
                label="租借费用 (€)"
                value={loanFee}
                onChange={(v) => setLoanFeeStr(String(v))}
                min={0}
                max={Math.max(1_000_000, Math.round((player.marketValue * 0.35) / 50_000) * 50_000)}
                step={50_000}
                formatDisplay={formatMoney}
                unitHint="€"
                presets={[
                  { label: '免租借费', value: 0 },
                  { label: '6%估值', value: Math.round((player.marketValue * 0.06) / 50_000) * 50_000 }
                ]}
              />

              <DualBidControl
                label="承担周薪比例 (%)"
                value={wagePct}
                onChange={setWagePct}
                min={10}
                max={100}
                step={5}
                strictMax
                formatDisplay={(v) => `${v}%`}
                unitHint="%"
                presets={[
                  { label: '50%', value: 50 },
                  { label: '80%', value: 80 },
                  { label: '100%全薪', value: 100 }
                ]}
              />

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeBuyOption}
                  onChange={(e) => setIncludeBuyOption(e.target.checked)}
                />
                <span className="text-slate-200 font-semibold">加入赛季末选择性买断条款</span>
              </label>

              {includeBuyOption && (
                <DualBidControl
                  label="选择性买断费用 (€)"
                  value={buyOptionFee}
                  onChange={(v) => setBuyOptionStr(String(v))}
                  min={50_000}
                  max={Math.max(2_000_000, Math.round((player.marketValue * 1.8) / 50_000) * 50_000)}
                  step={50_000}
                  formatDisplay={formatMoney}
                  unitHint="€"
                  presets={[
                    { label: '平价估值', value: Math.round(player.marketValue / 50_000) * 50_000 },
                    { label: '+10%溢价', value: Math.round((player.marketValue * 1.1) / 50_000) * 50_000 }
                  ]}
                />
              )}
            </div>

            <button
              onClick={handleSubmitLoan}
              className="w-full py-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-sm shadow-lg"
            >
              发送正式租借申请（{wagePct}% 周薪 · 次日/1h获复）
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
