"use client";

import Link from "next/link";
import type { ArenaItem } from "../../lib/api";

/// 单行 token 多空条: 展示 token 的多空比和奖励池
export function TokenRow({ item }: { item: ArenaItem }) {
  const epoch = item.epoch;

  // 计算多空百分比
  let longPercent = 50;
  let shortPercent = 50;
  if (epoch) {
    const longW = parseFloat(epoch.totalWeightedLong || "0");
    const shortW = parseFloat(epoch.totalWeightedShort || "0");
    const total = longW + shortW;
    if (total > 0) {
      longPercent = Math.round((longW / total) * 100);
      shortPercent = 100 - longPercent;
    }
  }

  // 估算奖励池
  const rewardPool = epoch
    ? parseFloat(epoch.bonusIncentive || "0")
    : 0;

  return (
    <Link href={`/token/${item.symbol}`}>
      <div className="card p-4 hover:border-white/20 transition-all cursor-pointer">
        <div className="flex items-center gap-4">
          {/* Token 名称 */}
          <div className="w-16 font-bold text-lg">{item.symbol}</div>

          {/* 多空条 */}
          <div className="flex-1">
            <div className="flex items-center gap-2 text-sm mb-1">
              <span className="text-long">Long {longPercent}%</span>
              <span className="text-muted">vs</span>
              <span className="text-short">Short {shortPercent}%</span>
            </div>
            <div className="w-full h-3 bg-white/5 rounded-full overflow-hidden flex">
              <div
                className="h-full bg-long transition-all duration-500"
                style={{ width: `${longPercent}%` }}
              />
              <div
                className="h-full bg-short transition-all duration-500"
                style={{ width: `${shortPercent}%` }}
              />
            </div>
          </div>

          {/* 奖励池 */}
          <div className="text-right">
            <div className="font-mono font-bold text-accent">
              ${rewardPool.toFixed(0)}
            </div>
            <div className="text-xs text-muted">Pool</div>
          </div>
        </div>
      </div>
    </Link>
  );
}
