"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useAccount } from "wagmi";
import { useEpoch } from "../../hooks/useEpoch";
import { useWeight } from "../../hooks/useWeight";
import { useRewardEstimate } from "../../hooks/useRewardEstimate";
import { useEpochStore } from "../../stores/epochStore";
import { ConnectWallet } from "../shared/ConnectWallet";
import { TxButton } from "../shared/TxButton";
import { PriceChart } from "./PriceChart";
import { CountdownTimer } from "./CountdownTimer";
import { DirectionButtons } from "./DirectionButtons";
import { AmountInput } from "./AmountInput";
import { EpochHistory } from "../History/EpochHistory";

// Token symbol → address 映射
const TOKEN_MAP: Record<string, string> = {
  DOGE: "0xba2ae424d960c26247dd6c32edc70b295c744c43",
  PEPE: "0x25d887ce7a35172c62febfd67a1856f20faebb00",
  SHIB: "0x2859e4544c4bb03966803b044a93563bd2d0dd4d",
};

/// 单 token 的 epoch 面板 — 两栏布局
/// 左: 价格走势图 + 历史
/// 右: 倒计时 + 方向 + 金额 + 结算信息 + Trade 按钮
export function EpochPanel({ symbol }: { symbol: string }) {
  const tokenAddress = TOKEN_MAP[symbol.toUpperCase()] || "";
  const { address, isConnected } = useAccount();
  const {
    epoch,
    timeRemaining,
    longPercent,
    shortPercent,
    rewardPool,
    isSettling,
  } = useEpoch(tokenAddress);

  const {
    selectedDirection,
    setSelectedDirection,
    inputAmount,
    setInputAmount,
    isParticipating,
    setIsParticipating,
  } = useEpochStore();

  const { currentWeight } = useWeight(epoch?.startTime || null);

  // epoch 最后 30 秒禁止参与
  const canParticipate = timeRemaining > 30 && epoch?.status === "ACTIVE";

  // 计算手续费 和 预计赢利
  const amount = parseFloat(inputAmount) || 0;
  const feeAmount = amount * 0.003;

  const totalWeightedSameSide = useMemo(() => {
    if (!epoch || !selectedDirection) return 0;
    return selectedDirection === "LONG"
      ? parseFloat(epoch.totalWeightedLong || "0")
      : parseFloat(epoch.totalWeightedShort || "0");
  }, [epoch, selectedDirection]);

  const { optimistic } = useRewardEstimate({
    currentPool: rewardPool,
    userAmount: amount,
    userWeight: currentWeight,
    totalWeightedSameSide,
  });

  // 参与人数 (从加权量近似, 实际从 API 获取)
  const longCount = parseFloat(epoch?.totalWeightedLong || "0") > 0
    ? Math.max(1, Math.round(parseFloat(epoch?.totalWeightedLong || "0") / 200))
    : 0;
  const shortCount = parseFloat(epoch?.totalWeightedShort || "0") > 0
    ? Math.max(1, Math.round(parseFloat(epoch?.totalWeightedShort || "0") / 200))
    : 0;

  const openPrice = parseFloat(epoch?.openPrice || "0");

  // 交易提交
  const handleTrade = async () => {
    if (!isConnected || !selectedDirection || amount < 100) return;
    setIsParticipating(true);
    try {
      // TODO: 实际合约交互
      // 1. 检查 USDT allowance, 不足则 approve
      // 2. 调用 EpochVault.participate(token, direction, amount)
      // 3. 等待 tx 确认
      console.log(`Trade: ${selectedDirection} $${amount} on ${symbol}`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
      setSelectedDirection(null);
      setInputAmount("");
    } finally {
      setIsParticipating(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 顶部导航栏 */}
      <div className="flex items-center justify-between py-2">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-muted hover:text-white transition-colors text-sm">
            &larr; Back
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold">{symbol} / USDT</span>
            <span className="text-xs bg-white/10 text-muted px-2 py-0.5 rounded-full">
              Epoch #{epoch?.epochId || "..."}
            </span>
          </div>
        </div>
        <ConnectWallet />
      </div>

      {/* ===== 主体两栏布局 ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4">

        {/* ===== 左栏: 标题 + 图表 ===== */}
        <div className="card overflow-hidden">
          {/* 图表顶部信息条 */}
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <div>
              <div className="text-xs text-muted mb-1">Up or Down &mdash; 15 Minutes</div>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xl font-bold">
                  ${openPrice > 0 ? openPrice.toFixed(2) : "—"}
                </span>
                <span className="font-mono text-sm text-muted">
                  P₀
                </span>
              </div>
            </div>

            {/* 居中大号倒计时 */}
            <CountdownTimer endTime={epoch?.endTime || 0} size="large" />
          </div>

          {/* 价格走势图 */}
          <div className="h-[320px] md:h-[380px]">
            <PriceChart
              openPrice={openPrice}
              currentPrice={openPrice * (1 + (Math.random() - 0.48) * 0.002)} // 模拟
              epochStartTime={epoch?.startTime || 0}
              epochEndTime={epoch?.endTime || 0}
            />
          </div>

          {/* 图表底部: 时间轴 (Past / epoch 时间标记) */}
          <div className="flex items-center gap-2 px-4 py-2 border-t border-white/5 text-xs text-muted overflow-x-auto">
            <span className="bg-white/10 px-2 py-0.5 rounded">Past</span>
            {epoch && (
              <>
                <span className="bg-accent/20 text-accent px-2 py-0.5 rounded font-mono">
                  {new Date(epoch.startTime * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
                <span>&rarr;</span>
                <span className="font-mono">
                  {new Date(epoch.endTime * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </>
            )}
          </div>
        </div>

        {/* ===== 右栏: 交易面板 ===== */}
        <div className="card p-4 flex flex-col gap-4 h-fit lg:sticky lg:top-4">

          {/* Up / Down 方向选择 */}
          <DirectionButtons
            onSelect={setSelectedDirection}
            selected={selectedDirection}
            longCount={longCount}
            shortCount={shortCount}
            disabled={!canParticipate || isSettling}
          />

          {/* 分隔线 */}
          <div className="border-t border-white/5" />

          {/* 金额输入 */}
          <AmountInput
            value={inputAmount}
            onChange={setInputAmount}
            disabled={!canParticipate || !selectedDirection}
            label="Shares (USDT)"
          />

          {/* 权重指示 */}
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted">Weight</span>
            <div className="flex items-center gap-2">
              <div className="w-20 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ${
                    currentWeight >= 0.6 ? "bg-long" : currentWeight >= 0.3 ? "bg-accent" : "bg-short"
                  }`}
                  style={{ width: `${currentWeight * 100}%` }}
                />
              </div>
              <span className="font-mono font-bold">{currentWeight.toFixed(2)}x</span>
            </div>
          </div>

          {/* 分隔线 */}
          <div className="border-t border-white/5" />

          {/* 结算摘要 */}
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Total</span>
              <span className="font-mono font-bold">
                {amount > 0 ? `$${amount.toFixed(0)}` : "$0"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Fee (0.3%)</span>
              <span className="font-mono text-muted">
                {amount > 0 ? `-$${feeAmount.toFixed(2)}` : "$0"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted flex items-center gap-1">
                To win
                <span className="w-3.5 h-3.5 rounded-full bg-white/10 text-[10px] flex items-center justify-center text-muted cursor-help" title="Estimated max reward if you win">
                  ?
                </span>
              </span>
              <span className={`font-mono font-bold ${optimistic > 0 ? "text-long" : ""}`}>
                {optimistic > 0 ? `~$${optimistic.toFixed(0)}` : "$0"}
              </span>
            </div>
          </div>

          {/* Trade 按钮 */}
          {isConnected ? (
            <TxButton
              onClick={handleTrade}
              disabled={!canParticipate || !selectedDirection || amount < 100 || isParticipating}
              className={`
                text-white font-bold text-base
                ${selectedDirection === "LONG"
                  ? "bg-long hover:bg-long-dark"
                  : selectedDirection === "SHORT"
                    ? "bg-short hover:bg-short-dark"
                    : "bg-accent hover:bg-accent/80 text-black"
                }
              `}
            >
              {!canParticipate
                ? timeRemaining <= 30 ? "Round Closed" : "Waiting..."
                : !selectedDirection
                  ? "Select Up or Down"
                  : amount < 100
                    ? "Min $100"
                    : "Trade"
              }
            </TxButton>
          ) : (
            <ConnectWallet />
          )}

          {/* 免责小字 */}
          <p className="text-[10px] text-muted/50 text-center leading-tight">
            By trading, you agree to the Terms of Use. Fee from PancakeSwap pool&apos;s 1% goes to reward pool.
          </p>
        </div>
      </div>

      {/* ===== 历史记录 ===== */}
      <EpochHistory tokenAddress={tokenAddress} />
    </div>
  );
}
