"use client";

import { EpochPanel } from "../../../components/Epoch/EpochPanel";

/// Token 详情页客户端组件
export function TokenPageClient({ symbol }: { symbol: string }) {
  return (
    <div className="py-4">
      <EpochPanel symbol={symbol} />
    </div>
  );
}
