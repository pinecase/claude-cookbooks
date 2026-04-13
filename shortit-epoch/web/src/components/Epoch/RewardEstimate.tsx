"use client";

import { useRewardEstimate } from "../../hooks/useRewardEstimate";

/// 预期奖励范围显示
export function RewardEstimate({
  currentPool,
  userAmount,
  userWeight,
  totalWeightedSameSide,
  feeAmount,
}: {
  currentPool: number;
  userAmount: number;
  userWeight: number;
  totalWeightedSameSide: number;
  feeAmount: number;
}) {
  const { optimistic, pessimistic } = useRewardEstimate({
    currentPool,
    userAmount,
    userWeight,
    totalWeightedSameSide,
  });

  return (
    <div className="card p-4 space-y-3">
      <h4 className="text-sm font-semibold text-muted">Entry Info</h4>

      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted">Your Weight</span>
          <span className="font-mono">{userWeight.toFixed(2)}x</span>
        </div>

        {userAmount > 0 && (
          <>
            <div className="flex justify-between">
              <span className="text-muted">Est. Reward (if you win)</span>
              <span className="font-mono text-long">
                ${pessimistic.toFixed(0)} - ${optimistic.toFixed(0)}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-muted">Max Risk (fee)</span>
              <span className="font-mono text-short">
                ${feeAmount.toFixed(2)} (0.3%)
              </span>
            </div>
          </>
        )}

        <div className="flex justify-between">
          <span className="text-muted">Reward Pool</span>
          <span className="font-mono text-accent">${currentPool.toFixed(0)}</span>
        </div>
      </div>

      {userAmount > 0 && (
        <p className="text-xs text-muted border-t border-white/5 pt-2">
          Estimated range depends on future participants
        </p>
      )}
    </div>
  );
}
