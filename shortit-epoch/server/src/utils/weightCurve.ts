import { PROTOCOL } from "../config/constants";

/// 计算进场权重 (与合约逻辑保持一致)
/// w(t) = e^(-k * t / T), k=3, T=900
export function calcWeight(entryTimestamp: number, epochStart: number): number {
  const T = PROTOCOL.EPOCH_DURATION;
  const k = PROTOCOL.DECAY_K;
  const t = entryTimestamp - epochStart;

  // epoch 开始之前或之时, 权重为 1
  if (t <= 0) return 1;
  // epoch 结束后, 权重为 0
  if (t >= T) return 0;

  return Math.exp(-k * t / T);
}

/// 计算加权交易量
export function calcWeightedVolume(amount: number, weight: number): number {
  return amount * weight;
}

/// 获取指定时间点的权重描述 (前端展示用)
export function getWeightDescription(weight: number): string {
  if (weight >= 0.9) return "极高";
  if (weight >= 0.6) return "高";
  if (weight >= 0.3) return "中等";
  if (weight >= 0.1) return "低";
  return "极低";
}
