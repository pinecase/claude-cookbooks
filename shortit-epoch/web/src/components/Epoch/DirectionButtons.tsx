"use client";

/// UP/DOWN 方向选择: 紧凑胶囊按钮 + 参与人数
/// 参考 UI: 绿色 "Up 334" / 红色 "Down 686" 紧挨排列
export function DirectionButtons({
  onSelect,
  selected,
  longCount,
  shortCount,
  disabled,
}: {
  onSelect: (direction: "LONG" | "SHORT") => void;
  selected: "LONG" | "SHORT" | null;
  longCount: number;
  shortCount: number;
  disabled: boolean;
}) {
  return (
    <div className="flex gap-2">
      {/* Up 按钮 */}
      <button
        onClick={() => !disabled && onSelect("LONG")}
        disabled={disabled}
        className={`
          flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-full
          font-bold text-sm transition-all duration-200
          ${selected === "LONG"
            ? "bg-long text-white shadow-[0_0_16px_rgba(34,197,94,0.4)] scale-[1.02]"
            : selected === "SHORT"
              ? "bg-long/20 text-long/60"
              : "bg-long/20 text-long hover:bg-long/30"
          }
          ${disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer"}
        `}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="shrink-0">
          <path d="M7 2L12 9H2L7 2Z" fill="currentColor" />
        </svg>
        Up {longCount > 0 && <span className="font-mono">{longCount}</span>}
      </button>

      {/* Down 按钮 */}
      <button
        onClick={() => !disabled && onSelect("SHORT")}
        disabled={disabled}
        className={`
          flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-full
          font-bold text-sm transition-all duration-200
          ${selected === "SHORT"
            ? "bg-short text-white shadow-[0_0_16px_rgba(239,68,68,0.4)] scale-[1.02]"
            : selected === "LONG"
              ? "bg-short/20 text-short/60"
              : "bg-short/20 text-short hover:bg-short/30"
          }
          ${disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer"}
        `}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="shrink-0">
          <path d="M7 12L2 5H12L7 12Z" fill="currentColor" />
        </svg>
        Down {shortCount > 0 && <span className="font-mono">{shortCount}</span>}
      </button>
    </div>
  );
}
