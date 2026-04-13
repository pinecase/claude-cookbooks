"use client";

import { useEffect } from "react";
import useSWR from "swr";
import { useAccount } from "wagmi";
import { fetchArena, fetchDailyLeaderboard } from "../../lib/api";
import { useEpochStore } from "../../stores/epochStore";
import { useUserStats } from "../../hooks/useUserStats";
import { ConnectWallet } from "../shared/ConnectWallet";
import { ModeSwitch } from "../shared/ModeSwitch";
import { TokenRow } from "./TokenRow";
import { RewardPoolBar } from "./RewardPoolBar";

/// Arena 竞技场主页面: 展示所有 token、排行榜、个人战绩
export function ArenaPage() {
  const { address } = useAccount();
  const { setArenaTokens, arenaTokens } = useEpochStore();
  const { stats } = useUserStats(address);

  // 获取 Arena 数据
  const { data: arenaData } = useSWR("/arena", fetchArena, {
    refreshInterval: 5000,
  });

  // 获取排行榜
  const { data: leaderboard } = useSWR("/leaderboard/daily", fetchDailyLeaderboard, {
    refreshInterval: 60000,
  });

  useEffect(() => {
    if (arenaData) {
      setArenaTokens(arenaData);
    }
  }, [arenaData, setArenaTokens]);

  // 计算下次结算时间
  const nextSettlement = arenaData?.[0]?.epoch?.timeRemaining || 0;
  const minutes = Math.floor(nextSettlement / 60);
  const seconds = nextSettlement % 60;

  return (
    <div className="py-6 space-y-8">
      {/* 顶部栏 */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Shortit Arena</h1>
        <div className="flex items-center gap-4">
          <span className="font-mono text-accent text-sm">
            Next settlement: {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
          </span>
          <ConnectWallet />
        </div>
      </div>

      {/* 模式切换 */}
      <div className="flex justify-start">
        <ModeSwitch />
      </div>

      {/* 热门对决 */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Hot Matchups</h2>
        <div className="space-y-2">
          {(arenaData || []).map((item) => (
            <TokenRow key={item.tokenAddress} item={item} />
          ))}
          {!arenaData && (
            <div className="card p-8 text-center text-muted">Loading tokens...</div>
          )}
        </div>
      </section>

      {/* 今日排行 */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Daily Leaderboard</h2>
        <div className="card p-4">
          {(leaderboard || []).slice(0, 5).map((entry, i) => (
            <div key={i} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
              <span className="text-muted w-8">{i + 1}.</span>
              <span className="font-mono text-sm flex-1">{entry.userAddress}</span>
              <span className="text-long font-mono font-bold">
                +${Number(entry.totalRewards || 0).toFixed(0)}
              </span>
              {(entry.currentStreak || 0) >= 3 && (
                <span className="ml-2 text-accent text-sm">
                  {entry.currentStreak} streak
                </span>
              )}
            </div>
          ))}
          {!leaderboard && (
            <p className="text-muted text-center py-4">Loading leaderboard...</p>
          )}
        </div>
      </section>

      {/* 个人战绩 (已连接钱包时显示) */}
      {address && stats && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">My Stats</h2>
          <div className="card p-4 flex items-center justify-between">
            <div>
              <span className="text-muted text-sm">Today: </span>
              <span className="font-bold">{stats.totalWins}W {stats.totalLosses}L</span>
            </div>
            <div>
              <span className="text-muted text-sm">Rewards: </span>
              <span className={`font-mono font-bold ${stats.netProfit >= 0 ? "text-long" : "text-short"}`}>
                {stats.netProfit >= 0 ? "+" : ""}${stats.netProfit.toFixed(0)}
              </span>
            </div>
            <div>
              <span className="text-muted text-sm">Streak: </span>
              <span className="font-bold text-accent">{Math.abs(stats.currentStreak)}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
