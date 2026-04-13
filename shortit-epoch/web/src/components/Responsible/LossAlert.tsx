"use client";

import { useAccount } from "wagmi";
import { useEpochStore } from "../../stores/epochStore";
import { updateUserSettings } from "../../lib/api";

/// 亏损提醒弹窗: 用户今日累计亏损达到阈值时显示
export function LossAlert() {
  const { address } = useAccount();
  const {
    showLossAlert,
    setShowLossAlert,
    setDismissedLossAlert,
    userStats,
  } = useEpochStore();

  if (!showLossAlert || !userStats || !address) return null;

  const dailyLoss = Number(userStats.dailyLoss || 0);

  // 选择冷静期
  const handleCooldown = async (hours: number) => {
    try {
      await updateUserSettings(address, { cooldownHours: hours });
      setShowLossAlert(false);
    } catch (error) {
      console.error("Failed to set cooldown:", error);
    }
  };

  // 继续参与
  const handleContinue = () => {
    setShowLossAlert(false);
    setDismissedLossAlert(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="card p-6 max-w-md mx-4 space-y-4 animate-slide-up">
        <h3 className="text-xl font-bold text-center">Take a Break?</h3>

        <p className="text-center text-muted">
          Today you&apos;ve spent <span className="text-short font-mono font-bold">${dailyLoss.toFixed(0)}</span> in fees.
        </p>
        <p className="text-center text-muted">
          Consider taking a break and coming back later.
        </p>

        {/* 冷静期选项 */}
        <div className="space-y-2">
          <button
            onClick={() => handleCooldown(1)}
            className="w-full py-3 bg-white/10 hover:bg-white/15 rounded-xl font-medium transition-colors"
          >
            Rest for 1 hour
          </button>
          <button
            onClick={() => handleCooldown(3)}
            className="w-full py-3 bg-white/10 hover:bg-white/15 rounded-xl font-medium transition-colors"
          >
            Rest for 3 hours
          </button>
          <button
            onClick={() => handleCooldown(12)}
            className="w-full py-3 bg-white/10 hover:bg-white/15 rounded-xl font-medium transition-colors"
          >
            Done for today
          </button>
        </div>

        <div className="border-t border-white/10 pt-3">
          <button
            onClick={handleContinue}
            className="w-full py-2 text-sm text-muted hover:text-white transition-colors"
          >
            Continue participating
          </button>
        </div>
      </div>
    </div>
  );
}
