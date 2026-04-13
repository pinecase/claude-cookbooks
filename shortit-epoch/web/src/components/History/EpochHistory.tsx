"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetchEpochHistory } from "../../lib/api";

/// 历史 epoch 列表: 展示结算结果和用户盈亏
export function EpochHistory({ tokenAddress }: { tokenAddress: string }) {
  const [page, setPage] = useState(1);

  const { data } = useSWR(
    tokenAddress ? `/epochs/history/${tokenAddress}?page=${page}` : null,
    () => fetchEpochHistory(tokenAddress, page),
    { refreshInterval: 30000 }
  );

  const epochs = (data as any)?.data || data || [];

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Epoch History</h3>

      <div className="space-y-2">
        {(Array.isArray(epochs) ? epochs : []).map((epoch: any) => (
          <div key={epoch.id} className="card p-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* Epoch 编号 */}
              <span className="font-mono text-sm text-muted">#{epoch.epochId}</span>

              {/* 结果图标 */}
              {epoch.status === "SETTLED" ? (
                <span className={`text-sm font-bold ${
                  epoch.winnerDirection === "LONG" ? "text-long" : "text-short"
                }`}>
                  {epoch.winnerDirection === "LONG" ? "UP" : "DOWN"} Won
                </span>
              ) : (
                <span className="text-sm text-muted">Draw</span>
              )}
            </div>

            {/* 价格变动 */}
            <div className="font-mono text-sm">
              <span className="text-muted">P0:</span>
              <span className="ml-1">${Number(epoch.openPrice || 0).toFixed(4)}</span>
              <span className="text-muted mx-1">&rarr;</span>
              <span className="text-muted">P1:</span>
              <span className="ml-1">${Number(epoch.closePrice || 0).toFixed(4)}</span>
            </div>

            {/* 奖励池 */}
            {epoch.winnerPool && (
              <span className="font-mono text-sm text-accent">
                Pool: ${Number(epoch.winnerPool).toFixed(0)}
              </span>
            )}
          </div>
        ))}

        {Array.isArray(epochs) && epochs.length === 0 && (
          <p className="text-muted text-center py-4">No history yet</p>
        )}
      </div>

      {/* 分页 */}
      {Array.isArray(epochs) && epochs.length >= 20 && (
        <div className="flex justify-center gap-4">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1 text-sm bg-white/5 rounded-lg disabled:opacity-30"
          >
            Prev
          </button>
          <span className="text-sm text-muted py-1">Page {page}</span>
          <button
            onClick={() => setPage(p => p + 1)}
            className="px-3 py-1 text-sm bg-white/5 rounded-lg"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
