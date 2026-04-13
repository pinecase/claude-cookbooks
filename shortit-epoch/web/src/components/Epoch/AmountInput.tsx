"use client";

/// 金额输入组件: 最低 $100 USDT
export function AmountInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
}) {
  // 快捷金额按钮
  const quickAmounts = [100, 200, 500, 1000];

  return (
    <div className="space-y-3">
      <label className="text-sm text-muted">Amount (USDT)</label>

      <div className="relative">
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="100"
          min={100}
          step={50}
          disabled={disabled}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-mono text-lg
            focus:outline-none focus:border-accent/50 disabled:opacity-50
            placeholder:text-muted/50"
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted text-sm">
          USDT
        </span>
      </div>

      {/* 快捷金额 */}
      <div className="flex gap-2">
        {quickAmounts.map((amount) => (
          <button
            key={amount}
            onClick={() => onChange(String(amount))}
            disabled={disabled}
            className="flex-1 py-1.5 text-sm bg-white/5 hover:bg-white/10 rounded-lg
              transition-colors disabled:opacity-50 font-mono"
          >
            ${amount}
          </button>
        ))}
      </div>

      <p className="text-xs text-muted">Minimum: $100 USDT</p>
    </div>
  );
}
