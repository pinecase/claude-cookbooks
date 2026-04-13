"use client";

import { useWeight } from "../../hooks/useWeight";

/// 实时权重显示: 数字 + 进度条 + FOMO 提示
export function WeightIndicator({ epochStartTime }: { epochStartTime: number | null }) {
  const { currentWeight, weightAt } = useWeight(epochStartTime);

  // 进度条颜色渐变: 绿 → 黄 → 红
  const getBarColor = (w: number) => {
    if (w >= 0.6) return "bg-long";
    if (w >= 0.3) return "bg-accent";
    return "bg-short";
  };

  const percent = Math.max(0, Math.min(100, currentWeight * 100));
  const fiveMinAgoWeight = weightAt(5);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted">Your Weight</span>
        <span className="font-mono font-bold text-lg">
          {currentWeight.toFixed(2)}x
        </span>
      </div>

      {/* 权重进度条 */}
      <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
        <div
          className={`h-full ${getBarColor(currentWeight)} transition-all duration-1000 rounded-full`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* FOMO 提示 */}
      <p className="text-xs text-muted">
        5 min ago entry weight was {fiveMinAgoWeight.toFixed(2)}x
      </p>

      {/* 权重过低警告 */}
      {currentWeight < 0.1 && currentWeight > 0 && (
        <p className="text-xs text-short">
          Weight is very low. Consider waiting for the next epoch.
        </p>
      )}
    </div>
  );
}
