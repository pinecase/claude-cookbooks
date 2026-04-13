"use client";

import { useEpochStore } from "../../stores/epochStore";

/// Lite/Pro 模式切换开关
export function ModeSwitch() {
  const { mode, setMode } = useEpochStore();

  return (
    <div className="flex bg-white/5 rounded-lg p-1">
      <button
        onClick={() => setMode("lite")}
        className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${
          mode === "lite"
            ? "bg-accent text-black"
            : "text-muted hover:text-white"
        }`}
      >
        Lite
      </button>
      <button
        onClick={() => setMode("pro")}
        className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${
          mode === "pro"
            ? "bg-accent text-black"
            : "text-muted hover:text-white"
        }`}
      >
        Pro
      </button>
    </div>
  );
}
