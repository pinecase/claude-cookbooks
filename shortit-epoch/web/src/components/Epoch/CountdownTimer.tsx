"use client";

import { useState, useEffect } from "react";

/// 倒计时组件: MM:SS 格式, 最后 60 秒变红脉冲, 最后 10 秒心跳
export function CountdownTimer({ endTime }: { endTime: number }) {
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

  if (remaining === 0) {
    return (
      <span className="font-mono text-xl text-accent animate-pulse">
        Settling...
      </span>
    );
  }

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const display = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  // 动态样式
  let timerClass = "font-mono text-xl text-white";
  if (remaining <= 10) {
    timerClass = "font-mono text-3xl text-short font-bold animate-heartbeat";
  } else if (remaining <= 60) {
    timerClass = "font-mono text-2xl text-short font-bold animate-pulse-scale";
  }

  return <span className={timerClass}>{display}</span>;
}
