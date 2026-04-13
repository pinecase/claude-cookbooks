"use client";

import { useMemo } from "react";

/// 预期奖励范围计算 hook
export function useRewardEstimate(params: {
  currentPool: number;         // 当前奖励池 (USDT)
  userAmount: number;          // 用户输入金额
  userWeight: number;          // 当前权重
  totalWeightedSameSide: number; // 用户同方向的加权总量
}) {
  return useMemo(() => {
    const { currentPool, userAmount, userWeight, totalWeightedSameSide } = params;

    if (userAmount <= 0 || userWeight <= 0 || currentPool <= 0) {
      return { optimistic: 0, pessimistic: 0 };
    }

    const userWeighted = userAmount * userWeight;

    // 乐观估计: 之后没有新人加入同侧
    const optimistic = currentPool * userWeighted / (totalWeightedSameSide + userWeighted);

    // 悲观估计: 假设还会有 3x 当前量加入同侧
    const pessimistic = currentPool * userWeighted / ((totalWeightedSameSide + userWeighted) * 4);

    return {
      optimistic: Math.max(0, optimistic),
      pessimistic: Math.max(0, pessimistic),
    };
  }, [params.currentPool, params.userAmount, params.userWeight, params.totalWeightedSameSide]);
}
