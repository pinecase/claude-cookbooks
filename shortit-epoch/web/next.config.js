/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 静态导出: 所有页面都是 "use client", 无需 SSR
  // Cloudflare Pages 部署时使用 static export
  output: "export",
  // 禁用 Next.js 图片优化 (静态导出不支持)
  images: {
    unoptimized: true,
  },
  // 环境变量在 Cloudflare Pages 控制台中配置
  // NEXT_PUBLIC_API_URL, NEXT_PUBLIC_WS_URL, NEXT_PUBLIC_CHAIN_ID 等
};

module.exports = nextConfig;
