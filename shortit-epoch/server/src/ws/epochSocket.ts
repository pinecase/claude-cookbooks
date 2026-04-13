import { Server as SocketServer } from "socket.io";
import { Server as HttpServer } from "http";
import { PROTOCOL } from "../config/constants";
import { EpochStartEvent, EpochTickEvent } from "../services/EpochService";
import { ParticipationEvent } from "../services/TradeTracker";
import { SettlementResult } from "../services/SettlementEngine";
import logger from "../utils/logger";

/// WebSocket 推送管理: 实时向客户端推送 epoch 状态变化
export class EpochSocket {
  private io: SocketServer;
  // 延迟队列: 多空数据延迟 60 秒推送
  private delayedUpdates: Map<string, NodeJS.Timeout> = new Map();

  constructor(httpServer: HttpServer, corsOrigin: string) {
    this.io = new SocketServer(httpServer, {
      cors: {
        origin: corsOrigin,
        methods: ["GET", "POST"],
      },
    });

    this.io.on("connection", (socket) => {
      logger.info(`WebSocket client connected: ${socket.id}`);

      // 客户端可以订阅特定 token 的更新
      socket.on("subscribe", (tokenAddress: string) => {
        socket.join(`token:${tokenAddress.toLowerCase()}`);
        logger.info(`Client ${socket.id} subscribed to ${tokenAddress}`);
      });

      socket.on("unsubscribe", (tokenAddress: string) => {
        socket.leave(`token:${tokenAddress.toLowerCase()}`);
      });

      socket.on("disconnect", () => {
        logger.info(`WebSocket client disconnected: ${socket.id}`);
      });
    });
  }

  /// 推送新 epoch 开始事件
  emitEpochStart(data: EpochStartEvent): void {
    this.io.to(`token:${data.tokenAddress}`).emit("epoch:start", data);
    this.io.emit("epoch:start", data); // 全局广播
  }

  /// 推送参与更新 (延迟 60 秒, 防羊群效应)
  emitParticipation(data: ParticipationEvent): void {
    const key = `${data.tokenAddress}:${data.epochId}`;

    // 清除之前的延迟 (合并更新)
    const existing = this.delayedUpdates.get(key);
    if (existing) clearTimeout(existing);

    // 延迟推送
    const timeout = setTimeout(() => {
      this.io.to(`token:${data.tokenAddress}`).emit("epoch:participation", {
        tokenAddress: data.tokenAddress,
        epochId: data.epochId,
        direction: data.direction,
        totalWeightedLong: data.totalWeightedLong,
        totalWeightedShort: data.totalWeightedShort,
        participantCount: data.participantCount,
      });
      this.delayedUpdates.delete(key);
    }, PROTOCOL.LONG_SHORT_DELAY_SECONDS * 1000);

    this.delayedUpdates.set(key, timeout);
  }

  /// 推送 epoch 结算结果
  emitSettled(result: SettlementResult): void {
    // 脱敏 top 赢家地址
    const topWinners = result.rewards
      .sort((a, b) => b.reward - a.reward)
      .slice(0, 5)
      .map(r => ({
        address: maskAddress(r.userAddress),
        reward: r.reward.toFixed(2),
      }));

    const data = {
      tokenAddress: result.tokenAddress,
      epochId: result.epochId,
      openPrice: "0", // 从 epoch 数据获取
      closePrice: result.closePrice.toString(),
      winnerDirection: result.winnerDirection,
      winnerPool: result.winnerPool.toFixed(2),
      topWinners,
    };

    this.io.to(`token:${result.tokenAddress}`).emit("epoch:settled", data);
    this.io.emit("epoch:settled", data);
  }

  /// 推送倒计时同步 (每 10 秒)
  emitTick(data: EpochTickEvent): void {
    this.io.to(`token:${data.tokenAddress}`).emit("epoch:tick", {
      tokenAddress: data.tokenAddress,
      secondsRemaining: data.secondsRemaining,
      currentWeight: parseFloat(data.currentWeight.toFixed(6)),
    });
  }

  /// 获取 Socket.IO 服务实例
  getServer(): SocketServer {
    return this.io;
  }
}

/// 脱敏地址
function maskAddress(address: string): string {
  if (address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
