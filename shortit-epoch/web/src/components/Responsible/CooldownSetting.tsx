"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { useEpochStore } from "../../stores/epochStore";
import { updateUserSettings } from "../../lib/api";

/// 冷静期设置组件: 用户主动设置冷静期和亏损提醒阈值
export function CooldownSetting() {
  const { address } = useAccount();
  const { userStats } = useEpochStore();
  const [threshold, setThreshold] = useState(
    Number(userStats?.lossAlertThreshold || 500)
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!address) return null;

  // 检查是否在冷静期中
  const cooldownUntil = userStats?.cooldownUntil
    ? new Date(userStats.cooldownUntil)
    : null;
  const isInCooldown = cooldownUntil && cooldownUntil > new Date();

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateUserSettings(address, { lossAlertThreshold: threshold });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      console.error("Failed to update settings:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleSetCooldown = async (hours: number) => {
    setSaving(true);
    try {
      await updateUserSettings(address, { cooldownHours: hours });
    } catch (error) {
      console.error("Failed to set cooldown:", error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card p-4 space-y-4">
      <h4 className="font-semibold">Responsible Gaming</h4>

      {/* 冷静期状态 */}
      {isInCooldown && (
        <div className="bg-short/10 border border-short/20 rounded-xl p-3 text-center">
          <p className="text-sm text-short">
            Cooldown active until{" "}
            <span className="font-mono font-bold">
              {cooldownUntil!.toLocaleTimeString()}
            </span>
          </p>
        </div>
      )}

      {/* 亏损提醒阈值 */}
      <div className="space-y-2">
        <label className="text-sm text-muted">Daily Loss Alert Threshold</label>
        <div className="flex gap-2">
          <input
            type="number"
            value={threshold}
            onChange={(e) => setThreshold(parseInt(e.target.value) || 0)}
            min={0}
            step={100}
            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 font-mono text-sm
              focus:outline-none focus:border-accent/50"
          />
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 bg-white/10 hover:bg-white/15 rounded-lg text-sm transition-colors disabled:opacity-50"
          >
            {saved ? "Saved" : saving ? "..." : "Save"}
          </button>
        </div>
        <p className="text-xs text-muted">
          Alert shown when daily fees exceed ${threshold}
        </p>
      </div>

      {/* 主动设置冷静期 */}
      {!isInCooldown && (
        <div className="space-y-2">
          <label className="text-sm text-muted">Voluntary Cooldown</label>
          <div className="flex gap-2">
            {[1, 3, 12].map((hours) => (
              <button
                key={hours}
                onClick={() => handleSetCooldown(hours)}
                disabled={saving}
                className="flex-1 py-2 text-sm bg-white/5 hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50"
              >
                {hours === 12 ? "Today" : `${hours}h`}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
