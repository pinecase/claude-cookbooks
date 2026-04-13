"use client";

import { useParams } from "next/navigation";
import { EpochPanel } from "../../../components/Epoch/EpochPanel";

/// Token 详情页: 展示单个 token 的 epoch 面板
export default function TokenPage() {
  const params = useParams();
  const symbol = params.symbol as string;

  return (
    <div className="py-4">
      <EpochPanel symbol={symbol} />
    </div>
  );
}
