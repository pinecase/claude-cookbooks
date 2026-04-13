"use client";

import { useAccount } from "wagmi";
import { useUserStats } from "../../hooks/useUserStats";

/// 个人战绩面板: 展示胜率、连胜、总奖励等
export function UserStatsPanel() {
  const { address } = useAccount();
  const { stats, claimable, isLoading } = useUserStats(address);

  if (!address) {
    return (
      <div className="card p-6 text-center text-muted">
        Connect wallet to see your stats
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="card p-6 text-center text-muted animate-pulse">
        Loading stats...
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="card p-6 text-center text-muted">
        No participation yet. Join an epoch to start!
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">My Stats</h3>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* 总 epoch */}
        <StatCard label="Total Epochs" value={stats.totalEpochs.toString()} />

        {/* 胜率 */}
        <StatCard label="Win Rate" value={stats.winRate} highlight />

        {/* 连胜 */}
        <StatCard
          label="Current Streak"
          value={`${stats.currentStreak > 0 ? "+" : ""}${stats.currentStreak}`}
          color={stats.currentStreak > 0 ? "text-long" : stats.currentStreak < 0 ? "text-short" : ""}
        />

        {/* 最佳连胜 */}
        <StatCard label="Best Streak" value={stats.bestStreak.toString()} color="text-accent" />
      </div>

      {/* 损益 */}
      <div className="card p-4">
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <div className="text-sm text-muted">Total Rewards</div>
            <div className="font-mono font-bold text-long">
              +${Number(stats.totalRewards).toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-sm text-muted">Total Fees</div>
            <div className="font-mono font-bold text-short">
              -${Number(stats.totalFeesLost).toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-sm text-muted">Net P/L</div>
            <div className={`font-mono font-bold ${stats.netProfit >= 0 ? "text-long" : "text-short"}`}>
              {stats.netProfit >= 0 ? "+" : ""}${stats.netProfit.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* 可领取奖励 */}
      {claimable && claimable.totalClaimable > 0 && (
        <div className="card p-4 border-accent/30">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-muted">Unclaimed Rewards</div>
              <div className="font-mono font-bold text-accent text-xl">
                ${claimable.totalClaimable.toFixed(2)}
              </div>
            </div>
            <button className="px-4 py-2 bg-accent hover:bg-accent/90 text-black font-bold rounded-xl">
              Claim All
            </button>
          </div>
          <div className="mt-2 text-xs text-muted">
            {claimable.rewards.length} epoch{claimable.rewards.length > 1 ? "s" : ""} with unclaimed rewards
          </div>
        </div>
      )}
    </div>
  );
}

/// 统计卡片子组件
function StatCard({
  label,
  value,
  color = "",
  highlight = false,
}: {
  label: string;
  value: string;
  color?: string;
  highlight?: boolean;
}) {
  return (
    <div className="card p-3 text-center">
      <div className="text-xs text-muted mb-1">{label}</div>
      <div className={`font-mono font-bold text-lg ${color} ${highlight ? "text-accent" : ""}`}>
        {value}
      </div>
    </div>
  );
}
