"use client";

import { useState, useEffect, useCallback } from "react";

const EPOCH_DURATION = 900;
const DECAY_K = 3;

/// 实时权重计算 hook, 每秒更新
export function useWeight(epochStartTime: number | null) {
  const [currentWeight, setCurrentWeight] = useState(1);

  // 每秒重新计算权重
  useEffect(() => {
    if (!epochStartTime) {
      setCurrentWeight(1);
      return;
    }

    const update = () => {
      const now = Math.floor(Date.now() / 1000);
      const elapsed = now - epochStartTime;
      if (elapsed <= 0) {
        setCurrentWeight(1);
      } else if (elapsed >= EPOCH_DURATION) {
        setCurrentWeight(0);
      } else {
        setCurrentWeight(Math.exp(-DECAY_K * elapsed / EPOCH_DURATION));
      }
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [epochStartTime]);

  // 计算 N 分钟前的权重 (用于 FOMO 提示)
  const weightAt = useCallback((minutesAgo: number) => {
    if (!epochStartTime) return 1;
    const now = Math.floor(Date.now() / 1000);
    const pastTime = now - minutesAgo * 60;
    const elapsed = pastTime - epochStartTime;
    if (elapsed <= 0) return 1;
    if (elapsed >= EPOCH_DURATION) return 0;
    return Math.exp(-DECAY_K * elapsed / EPOCH_DURATION);
  }, [epochStartTime]);

  return { currentWeight, weightAt };
}
