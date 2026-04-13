"use client";

import { useEffect, useRef, useState } from "react";

/// 实时价格走势图: 简易 Canvas 折线图, 展示最近 15 分钟价格
/// 类似参考图: 橙色线 + 灰色基准线(P0) + 价格标签
export function PriceChart({
  openPrice,
  currentPrice,
  epochStartTime,
  epochEndTime,
}: {
  openPrice: number;
  currentPrice: number;
  epochStartTime: number;
  epochEndTime: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // 价格历史: { time, price } 数组
  const [priceHistory, setPriceHistory] = useState<Array<{ time: number; price: number }>>([]);

  // 模拟价格数据推入 (每秒更新)
  useEffect(() => {
    if (!currentPrice || !epochStartTime) return;

    const addPoint = () => {
      const now = Math.floor(Date.now() / 1000);
      setPriceHistory((prev) => {
        // 保留 epoch 范围内的点
        const filtered = prev.filter((p) => p.time >= epochStartTime);
        return [...filtered, { time: now, price: currentPrice }].slice(-900); // 最多 900 个点
      });
    };

    addPoint();
    const interval = setInterval(addPoint, 2000);
    return () => clearInterval(interval);
  }, [currentPrice, epochStartTime]);

  // Canvas 绘制
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || priceHistory.length < 2) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // 高 DPI 适配
    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const W = rect.width;
    const H = rect.height;

    // 清除
    ctx.clearRect(0, 0, W, H);

    // 计算价格范围
    const prices = priceHistory.map((p) => p.price);
    const allPrices = [...prices, openPrice];
    const minPrice = Math.min(...allPrices) * 0.9999;
    const maxPrice = Math.max(...allPrices) * 1.0001;
    const range = maxPrice - minPrice || 1;

    const PADDING_TOP = 30;
    const PADDING_BOTTOM = 25;
    const PADDING_LEFT = 0;
    const PADDING_RIGHT = 0;
    const chartW = W - PADDING_LEFT - PADDING_RIGHT;
    const chartH = H - PADDING_TOP - PADDING_BOTTOM;

    const timeStart = epochStartTime;
    const timeEnd = epochEndTime;
    const timeRange = timeEnd - timeStart || 1;

    // 坐标映射
    const toX = (t: number) => PADDING_LEFT + ((t - timeStart) / timeRange) * chartW;
    const toY = (p: number) => PADDING_TOP + (1 - (p - minPrice) / range) * chartH;

    // --- 绘制 P0 基准线 (虚线) ---
    const p0Y = toY(openPrice);
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = "rgba(156, 163, 175, 0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PADDING_LEFT, p0Y);
    ctx.lineTo(W - PADDING_RIGHT, p0Y);
    ctx.stroke();
    ctx.restore();

    // P0 标签
    ctx.fillStyle = "rgba(156, 163, 175, 0.6)";
    ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`P₀ $${openPrice.toFixed(2)}`, PADDING_LEFT + 4, p0Y - 6);

    // --- 绘制价格走势 ---
    // 渐变色: 价格在 P0 上方为绿, 下方为橙/红
    const lastPrice = priceHistory[priceHistory.length - 1]?.price || openPrice;
    const isAbove = lastPrice >= openPrice;
    const lineColor = isAbove ? "#22c55e" : "#f59e0b";
    const fillColorTop = isAbove ? "rgba(34, 197, 94, 0.15)" : "rgba(245, 158, 11, 0.15)";

    // 价格线
    ctx.beginPath();
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    for (let i = 0; i < priceHistory.length; i++) {
      const x = toX(priceHistory[i].time);
      const y = toY(priceHistory[i].price);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 填充区域 (线下到 P0 或底部)
    ctx.beginPath();
    for (let i = 0; i < priceHistory.length; i++) {
      const x = toX(priceHistory[i].time);
      const y = toY(priceHistory[i].price);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    // 闭合到底部
    const lastX = toX(priceHistory[priceHistory.length - 1].time);
    const firstX = toX(priceHistory[0].time);
    ctx.lineTo(lastX, p0Y);
    ctx.lineTo(firstX, p0Y);
    ctx.closePath();
    ctx.fillStyle = fillColorTop;
    ctx.fill();

    // --- 当前价格标记 (圆点 + 标签) ---
    const curX = toX(priceHistory[priceHistory.length - 1].time);
    const curY = toY(lastPrice);

    // 发光圆点
    ctx.beginPath();
    ctx.arc(curX, curY, 5, 0, Math.PI * 2);
    ctx.fillStyle = lineColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(curX, curY, 8, 0, Math.PI * 2);
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.4;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 当前价格标签 (右侧)
    const priceLabel = `$${lastPrice.toFixed(2)}`;
    ctx.fillStyle = lineColor;
    ctx.font = "bold 12px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(priceLabel, W - PADDING_RIGHT - 4, curY - 10);

    // --- 时间轴标记 ---
    ctx.fillStyle = "rgba(156, 163, 175, 0.4)";
    ctx.font = "10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    const startDate = new Date(epochStartTime * 1000);
    const endDate = new Date(epochEndTime * 1000);
    const fmt = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
    ctx.fillText(fmt(startDate), PADDING_LEFT + 30, H - 6);
    ctx.fillText(fmt(endDate), W - PADDING_RIGHT - 30, H - 6);

    // 中间时间
    const midTime = new Date(((epochStartTime + epochEndTime) / 2) * 1000);
    ctx.fillText(fmt(midTime), W / 2, H - 6);

    // --- 价格变动标签 (顶部) ---
    const priceDiff = lastPrice - openPrice;
    const pricePct = openPrice > 0 ? ((priceDiff / openPrice) * 100).toFixed(3) : "0.000";
    const diffSign = priceDiff >= 0 ? "+" : "";
    ctx.font = "bold 13px 'JetBrains Mono', monospace";
    ctx.fillStyle = isAbove ? "#22c55e" : "#ef4444";
    ctx.textAlign = "right";
    ctx.fillText(`${diffSign}${pricePct}%`, W - 4, 16);
  }, [priceHistory, openPrice, epochStartTime, epochEndTime]);

  return (
    <div ref={containerRef} className="w-full h-full min-h-[300px] relative">
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ display: "block" }}
      />
      {priceHistory.length < 2 && (
        <div className="absolute inset-0 flex items-center justify-center text-muted text-sm">
          Waiting for price data...
        </div>
      )}
    </div>
  );
}
