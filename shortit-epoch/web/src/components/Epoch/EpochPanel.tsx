"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useAccount } from "wagmi";
import { useEpoch } from "../../hooks/useEpoch";
import { useWeight } from "../../hooks/useWeight";
import { useEpochStore } from "../../stores/epochStore";
import { ConnectWallet } from "../shared/ConnectWallet";
import { TxButton } from "../shared/TxButton";
import { CountdownTimer } from "./CountdownTimer";
import { DirectionButtons } from "./DirectionButtons";
import { AmountInput } from "./AmountInput";
import { WeightIndicator } from "./WeightIndicator";
import { LongShortBar } from "./LongShortBar";
import { RewardEstimate } from "./RewardEstimate";
import { EpochHistory } from "../History/EpochHistory";

// Token symbol → address 映射 (从常量获取)
const TOKEN_MAP: Record<string, string> = {
  DOGE: "0xba2ae424d960c26247dd6c32edc70b295c744c43",
  PEPE: "0x25d887ce7a35172c62febfd67a1856f20faebb00",
  SHIB: "0x2859e4544c4bb03966803b044a93563bd2d0dd4d",
};

/// 单 token 的 epoch 面板: 汇总倒计时、方向选择、金额输入、权重、参与交易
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

  // 计算手续费
  const amount = parseFloat(inputAmount) || 0;
  const feeAmount = amount * 0.003;

  // 同侧加权量
  const totalWeightedSameSide = useMemo(() => {
    if (!epoch || !selectedDirection) return 0;
    return selectedDirection === "LONG"
      ? parseFloat(epoch.totalWeightedLong || "0")
      : parseFloat(epoch.totalWeightedShort || "0");
  }, [epoch, selectedDirection]);

  // 模拟参与交易 (需要实际 wagmi write 合约)
  const handleParticipate = async () => {
    if (!isConnected || !selectedDirection || amount < 100) return;

    setIsParticipating(true);
    try {
      // TODO: 实际合约交互
      // 1. 检查 USDT allowance, 不足则 approve
      // 2. 调用 EpochVault.participate(token, direction, amount)
      // 3. 等待 tx 确认
      console.log(`Participating: ${selectedDirection} $${amount} on ${symbol}`);

      // 模拟延迟
      await new Promise(resolve => setTimeout(resolve, 2000));

      // 成功后清除选择
      setSelectedDirection(null);
      setInputAmount("");
    } finally {
      setIsParticipating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 顶部导航 + 倒计时 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/" className="text-muted hover:text-white transition-colors">
            &larr; Arena
          </Link>
          <h1 className="text-xl font-bold">
            {symbol} — Epoch #{epoch?.epochId || "..."}
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <CountdownTimer endTime={epoch?.endTime || 0} />
          <ConnectWallet />
        </div>
      </div>

      {/* 多空条 */}
      <LongShortBar
        longWeighted={parseFloat(epoch?.totalWeightedLong || "0")}
        shortWeighted={parseFloat(epoch?.totalWeightedShort || "0")}
        delayed={true}
      />

      {/* 方向选择 */}
      <DirectionButtons
        onSelect={setSelectedDirection}
        selected={selectedDirection}
        longPercent={longPercent}
        shortPercent={shortPercent}
        disabled={!canParticipate || isSettling}
      />

      {/* 金额输入 */}
      <AmountInput
        value={inputAmount}
        onChange={setInputAmount}
        disabled={!canParticipate || !selectedDirection}
      />

      {/* 进场信息 */}
      <WeightIndicator epochStartTime={epoch?.startTime || null} />

      <RewardEstimate
        currentPool={rewardPool}
        userAmount={amount}
        userWeight={currentWeight}
        totalWeightedSameSide={totalWeightedSameSide}
        feeAmount={feeAmount}
      />

      {/* 确认参与按钮 */}
      {isConnected ? (
        <TxButton
          onClick={handleParticipate}
          disabled={!canParticipate || !selectedDirection || amount < 100 || isParticipating}
          className="bg-accent hover:bg-accent/90 text-black"
        >
          {!canParticipate
            ? (timeRemaining <= 30 ? "Round closed" : "Waiting for epoch")
            : !selectedDirection
            ? "Select UP or DOWN"
            : amount < 100
            ? "Minimum $100 USDT"
            : `Confirm ${selectedDirection === "LONG" ? "UP" : "DOWN"} $${amount}`
          }
        </TxButton>
      ) : (
        <div className="text-center py-4">
          <ConnectWallet />
        </div>
      )}

      {/* 历史 epoch */}
      <EpochHistory tokenAddress={tokenAddress} />
    </div>
  );
}
