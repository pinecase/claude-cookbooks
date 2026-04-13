"use client";

/// 金额输入: 中间显示数值, 左右有 -/+ 步进按钮
/// 参考 UI: -100 -10 -1 [值] +1 +10 +100
export function AmountInput({
  value,
  onChange,
  disabled,
  label = "Shares",
}: {
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  label?: string;
}) {
  const numValue = parseFloat(value) || 0;

  // 调整金额, 限制最低 0
  const adjust = (delta: number) => {
    const newVal = Math.max(0, numValue + delta);
    onChange(String(newVal));
  };

  // 步进按钮
  const steps = [
    { label: "-100", delta: -100 },
    { label: "-10", delta: -10 },
    { label: "-1", delta: -1 },
  ];
  const stepsPlus = [
    { label: "+1", delta: 1 },
    { label: "+10", delta: 10 },
    { label: "+100", delta: 100 },
  ];

  return (
    <div className="space-y-2">
      <label className="text-xs text-muted uppercase tracking-wider">{label}</label>

      <div className="flex items-center gap-1">
        {/* 减少按钮 */}
        {steps.map((s) => (
          <button
            key={s.label}
            onClick={() => adjust(s.delta)}
            disabled={disabled || (numValue + s.delta < 0)}
            className="stepper-btn text-short/80 hover:text-short hover:bg-short/10"
          >
            {s.label}
          </button>
        ))}

        {/* 中间数值输入 */}
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          min={0}
          disabled={disabled}
          className="flex-1 min-w-[80px] bg-white/5 border border-white/10 rounded-lg
            px-3 py-2 font-mono text-center text-lg font-bold
            focus:outline-none focus:border-accent/50 disabled:opacity-50
            [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />

        {/* 增加按钮 */}
        {stepsPlus.map((s) => (
          <button
            key={s.label}
            onClick={() => adjust(s.delta)}
            disabled={disabled}
            className="stepper-btn text-long/80 hover:text-long hover:bg-long/10"
          >
            {s.label}
          </button>
        ))}
      </div>

      {numValue > 0 && numValue < 100 && (
        <p className="text-xs text-short">Minimum $100 USDT</p>
      )}
    </div>
  );
}
