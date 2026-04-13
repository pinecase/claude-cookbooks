"use client";

/// UP/DOWN 方向选择按钮
export function DirectionButtons({
  onSelect,
  selected,
  longPercent,
  shortPercent,
  disabled,
}: {
  onSelect: (direction: "LONG" | "SHORT") => void;
  selected: "LONG" | "SHORT" | null;
  longPercent: number;
  shortPercent: number;
  disabled: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {/* UP 按钮 */}
      <button
        onClick={() => !disabled && onSelect("LONG")}
        disabled={disabled}
        className={`btn-long p-4 text-center ${
          selected === "LONG" ? "selected-glow-long" : "opacity-70"
        } ${disabled ? "opacity-40 cursor-not-allowed" : ""}`}
      >
        <div className="text-2xl mb-1">UP</div>
        <div className="text-sm opacity-80">+{longPercent.toFixed(1)}%</div>
      </button>

      {/* DOWN 按钮 */}
      <button
        onClick={() => !disabled && onSelect("SHORT")}
        disabled={disabled}
        className={`btn-short p-4 text-center ${
          selected === "SHORT" ? "selected-glow-short" : "opacity-70"
        } ${disabled ? "opacity-40 cursor-not-allowed" : ""}`}
      >
        <div className="text-2xl mb-1">DOWN</div>
        <div className="text-sm opacity-80">-{shortPercent.toFixed(1)}%</div>
      </button>
    </div>
  );
}
