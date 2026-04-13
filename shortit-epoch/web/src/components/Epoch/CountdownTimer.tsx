"use client";

import { useState, useEffect } from "react";

/// 倒计时组件: 大号 MM:SS 居中显示
/// 参考 UI: 白色大号数字, 最后阶段变红+动画
export function CountdownTimer({
  endTime,
  size = "normal",
}: {
  endTime: number;
  size?: "normal" | "large";
}) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    const update = () => {
      const now = Math.floor(Date.now() / 1000);
      setRemaining(Math.max(0, endTime - now));
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [endTime]);

  if (remaining === 0 && endTime > 0) {
    return (
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-accent animate-pulse" />
        <span className={`font-mono text-accent ${size === "large" ? "text-3xl" : "text-lg"}`}>
          Settling...
        </span>
      </div>
    );
  }

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;

  // 分别渲染分和秒的数字, 用于独立动画
  const minStr = String(minutes).padStart(2, "0");
  const secStr = String(seconds).padStart(2, "0");

  const isUrgent = remaining <= 60;
  const isCritical = remaining <= 10;

  const digitClass = size === "large"
    ? "text-5xl md:text-6xl"
    : "text-2xl md:text-3xl";

  const colorClass = isCritical
    ? "text-short"
    : isUrgent
      ? "text-accent"
      : "text-white";

  return (
    <div className={`
      font-mono font-bold tracking-wider
      ${colorClass}
      ${isCritical ? "animate-heartbeat" : isUrgent ? "animate-pulse-scale" : ""}
    `}>
      <span className={digitClass}>{minStr}</span>
      <span className={`${digitClass} mx-0.5 opacity-50`}>:</span>
      <span className={digitClass}>{secStr}</span>
    </div>
  );
}
