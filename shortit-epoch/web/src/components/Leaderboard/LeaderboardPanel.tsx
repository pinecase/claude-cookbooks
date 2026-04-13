"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetchDailyLeaderboard, fetchStreakLeaderboard } from "../../lib/api";

/// 排行榜面板: 今日收益 + 连胜排行两个标签页
export function LeaderboardPanel() {
  const [tab, setTab] = useState<"daily" | "streak">("daily");

  const { data: dailyData } = useSWR("/leaderboard/daily", fetchDailyLeaderboard, {
    refreshInterval: 60000,
  });

  const { data: streakData } = useSWR("/leaderboard/streak", fetchStreakLeaderboard, {
    refreshInterval: 60000,
  });

  const data = tab === "daily" ? dailyData : streakData;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Leaderboard</h3>

      {/* Tab 切换 */}
      <div className="flex bg-white/5 rounded-lg p-1 w-fit">
        <button
          onClick={() => setTab("daily")}
          className={`px-4 py-1.5 text-sm rounded-md transition-all ${
            tab === "daily" ? "bg-accent text-black font-bold" : "text-muted"
          }`}
        >
          Daily Rewards
        </button>
        <button
          onClick={() => setTab("streak")}
          className={`px-4 py-1.5 text-sm rounded-md transition-all ${
            tab === "streak" ? "bg-accent text-black font-bold" : "text-muted"
          }`}
        >
          Win Streaks
        </button>
      </div>

      {/* 排行列表 */}
      <div className="card divide-y divide-white/5">
        {(data || []).map((entry, i) => (
          <div key={i} className="flex items-center px-4 py-3 gap-4">
            {/* 排名 */}
            <span className={`w-8 font-bold text-center ${
              i === 0 ? "text-accent text-lg" :
              i === 1 ? "text-white/70" :
              i === 2 ? "text-amber-700" :
              "text-muted"
            }`}>
              {i + 1}
            </span>

            {/* 地址 */}
            <span className="font-mono text-sm flex-1">{entry.userAddress}</span>

            {/* 数值 */}
            {tab === "daily" ? (
              <div className="text-right">
                <div className="font-mono font-bold text-long">
                  +${Number(entry.totalRewards || 0).toFixed(0)}
                </div>
                <div className="text-xs text-muted">
                  {entry.totalWins || 0}W
                </div>
              </div>
            ) : (
              <div className="text-right">
                <div className="font-mono font-bold text-accent">
                  {entry.currentStreak || 0} streak
                </div>
                <div className="text-xs text-muted">
                  +${Number(entry.totalRewards || 0).toFixed(0)}
                </div>
              </div>
            )}
          </div>
        ))}

        {(!data || data.length === 0) && (
          <p className="text-center text-muted py-8">No data yet</p>
        )}
      </div>
    </div>
  );
}
