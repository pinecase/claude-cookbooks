"use client";

/// 奖励池展示组件
export function RewardPoolBar({
  amount,
  bonus,
}: {
  amount: number;
  bonus: number;
}) {
  const total = amount + bonus;

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-muted">Reward Pool</span>
        <span className="font-mono font-bold text-accent text-lg">
          ${total.toFixed(2)}
        </span>
      </div>

      {/* 组成明细 */}
      <div className="flex gap-4 text-xs text-muted">
        <span>Fees: ${amount.toFixed(2)}</span>
        {bonus > 0 && <span>Bonus: ${bonus.toFixed(2)}</span>}
      </div>
    </div>
  );
}
