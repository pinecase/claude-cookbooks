import { TokenPageClient } from "./TokenPageClient";

// 静态导出: 预渲染所有支持的 token 路由
// 部署到 Cloudflare Pages 时生成 /token/DOGE, /token/PEPE, /token/SHIB 等静态页
export function generateStaticParams() {
  return [
    { symbol: "DOGE" },
    { symbol: "PEPE" },
    { symbol: "SHIB" },
  ];
}

/// Token 详情页 (server component wrapper)
export default function TokenPage({ params }: { params: { symbol: string } }) {
  return <TokenPageClient symbol={params.symbol} />;
}
