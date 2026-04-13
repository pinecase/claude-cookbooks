"use client";

import { useState } from "react";

/// 通用交易按钮: 处理 loading/成功/失败 状态
export function TxButton({
  onClick,
  children,
  disabled = false,
  className = "",
}: {
  onClick: () => Promise<void>;
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClick = async () => {
    setLoading(true);
    setError(null);
    try {
      await onClick();
    } catch (e: any) {
      setError(e.message || "Transaction failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <button
        onClick={handleClick}
        disabled={disabled || loading}
        className={`w-full py-3 px-6 font-bold rounded-xl transition-all duration-200
          disabled:opacity-50 disabled:cursor-not-allowed
          ${className}`}
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            Processing...
          </span>
        ) : (
          children
        )}
      </button>
      {error && (
        <p className="mt-2 text-sm text-short text-center">{error}</p>
      )}
    </div>
  );
}
