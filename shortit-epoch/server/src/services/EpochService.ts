import { PrismaClient, EpochStatus, Direction } from "@prisma/client";
import { PROTOCOL, INITIAL_TOKENS } from "../config/constants";
import { PriceService } from "./PriceService";
import { SettlementEngine } from "./SettlementEngine";
import logger from "../utils/logger";

/// Epoch 状态机管理: 创建、推进、结算触发
export class EpochService {
  private prisma: PrismaClient;
  private priceService: PriceService;
  private settlementEngine: SettlementEngine;
  private running: boolean = false;
  private tickInterval: NodeJS.Timeout | null = null;

  // epoch 状态回调 (供 WebSocket 使用)
  public onEpochStart?: (data: EpochStartEvent) => void;
  public onEpochTick?: (data: EpochTickEvent) => void;

  constructor(
    prisma: PrismaClient,
    priceService: PriceService,
    settlementEngine: SettlementEngine
  ) {
    this.prisma = prisma;
    this.priceService = priceService;
    this.settlementEngine = settlementEngine;
  }

  /// 启动主循环
  start(): void {
    if (this.running) return;
    this.running = true;
    logger.info("EpochService started");

    // 每秒检查所有 active token 的 epoch 状态
    this.tickInterval = setInterval(() => this.tick(), 1000);
  }

  /// 停止主循环
  stop(): void {
    this.running = false;
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    logger.info("EpochService stopped");
  }

  /// 主循环: 每秒执行, 检查并推进所有 token 的 epoch
  async tick(): Promise<void> {
    const now = Math.floor(Date.now() / 1000);

    try {
      // 获取所有活跃 token
      const tokens = await this.prisma.token.findMany({
        where: { isActive: true },
      });

      for (const token of tokens) {
        await this.processToken(token.address, now);
      }
    } catch (error) {
      logger.error("EpochService tick error:", error);
    }
  }

  /// 处理单个 token 的 epoch 逻辑
  private async processToken(tokenAddress: string, now: number): Promise<void> {
    // 查找当前 active epoch
    const activeEpoch = await this.prisma.epoch.findFirst({
      where: {
        tokenAddress,
        status: EpochStatus.ACTIVE,
      },
      orderBy: { epochId: "desc" },
    });

    if (activeEpoch) {
      const endTimestamp = Math.floor(activeEpoch.endTime.getTime() / 1000);

      // 如果 epoch 已到 endTime, 触发结算
      if (now >= endTimestamp) {
        logger.info(`Epoch ${activeEpoch.epochId} for ${tokenAddress} ended, triggering settlement`);
        await this.settlementEngine.settle(tokenAddress, activeEpoch.id);
      } else {
        // 发送 tick 事件 (每 10 秒)
        const remaining = endTimestamp - now;
        if (remaining % 10 === 0 && this.onEpochTick) {
          this.onEpochTick({
            tokenAddress,
            secondsRemaining: remaining,
            currentWeight: Math.exp(-PROTOCOL.DECAY_K * (PROTOCOL.EPOCH_DURATION - remaining) / PROTOCOL.EPOCH_DURATION),
          });
        }
      }
    } else {
      // 没有 active epoch, 尝试创建新 epoch
      await this.createEpoch(tokenAddress, now);
    }
  }

  /// 创建新 epoch
  private async createEpoch(tokenAddress: string, now: number): Promise<void> {
    // 对齐到 15 分钟整点
    const startTimestamp = Math.floor(now / PROTOCOL.EPOCH_DURATION) * PROTOCOL.EPOCH_DURATION;
    const endTimestamp = startTimestamp + PROTOCOL.EPOCH_DURATION;

    // 查找上一个 epoch 的 ID
    const lastEpoch = await this.prisma.epoch.findFirst({
      where: { tokenAddress },
      orderBy: { epochId: "desc" },
    });

    const newEpochId = (lastEpoch?.epochId || 0) + 1;

    // 获取开盘价
    const token = await this.prisma.token.findUnique({
      where: { address: tokenAddress },
    });
    if (!token) return;

    let openPrice = 0;
    try {
      openPrice = await this.priceService.getTWAP(token.poolAddress);
    } catch {
      logger.warn(`Failed to get open price for ${tokenAddress}, using 0`);
    }

    // 检查上一个 VOID epoch 的 bonus 是否需要滚入
    let rolloverBonus = 0;
    if (lastEpoch && lastEpoch.status === EpochStatus.VOID) {
      rolloverBonus = Number(lastEpoch.bonusIncentive);
    }

    // 创建新 epoch
    const epoch = await this.prisma.epoch.create({
      data: {
        epochId: newEpochId,
        tokenAddress,
        startTime: new Date(startTimestamp * 1000),
        endTime: new Date(endTimestamp * 1000),
        openPrice,
        status: EpochStatus.ACTIVE,
        bonusIncentive: rolloverBonus,
      },
    });

    logger.info(`Created epoch ${newEpochId} for ${tokenAddress}, start: ${new Date(startTimestamp * 1000).toISOString()}`);

    // 通知 WebSocket
    if (this.onEpochStart) {
      this.onEpochStart({
        tokenAddress,
        epochId: newEpochId,
        startTime: startTimestamp,
        endTime: endTimestamp,
        openPrice: openPrice.toString(),
        bonusIncentive: rolloverBonus.toString(),
      });
    }
  }

  /// 获取当前 epoch 状态 (供 API 使用)
  async getCurrentEpoch(tokenAddress: string): Promise<EpochState | null> {
    const epoch = await this.prisma.epoch.findFirst({
      where: {
        tokenAddress,
        status: { in: [EpochStatus.ACTIVE, EpochStatus.SETTLING] },
      },
      orderBy: { epochId: "desc" },
    });

    if (!epoch) return null;

    const now = Math.floor(Date.now() / 1000);
    const endTimestamp = Math.floor(epoch.endTime.getTime() / 1000);

    return {
      epochId: epoch.epochId,
      tokenAddress: epoch.tokenAddress,
      startTime: Math.floor(epoch.startTime.getTime() / 1000),
      endTime: endTimestamp,
      openPrice: epoch.openPrice.toString(),
      status: epoch.status,
      totalWeightedLong: epoch.totalWeightedLong.toString(),
      totalWeightedShort: epoch.totalWeightedShort.toString(),
      bonusIncentive: epoch.bonusIncentive.toString(),
      timeRemaining: Math.max(0, endTimestamp - now),
    };
  }

  /// 返回 epoch 剩余秒数
  getTimeRemaining(endTime: Date): number {
    const now = Math.floor(Date.now() / 1000);
    const endTimestamp = Math.floor(endTime.getTime() / 1000);
    return Math.max(0, endTimestamp - now);
  }

  /// 初始化 token 数据 (启动时调用)
  async initializeTokens(): Promise<void> {
    for (const token of INITIAL_TOKENS) {
      await this.prisma.token.upsert({
        where: { address: token.address },
        create: {
          address: token.address,
          symbol: token.symbol,
          name: token.name,
          poolAddress: token.poolAddress,
          isActive: true,
        },
        update: {},
      });
    }
    logger.info(`Initialized ${INITIAL_TOKENS.length} tokens`);
  }
}

// --- 类型定义 ---

export interface EpochState {
  epochId: number;
  tokenAddress: string;
  startTime: number;
  endTime: number;
  openPrice: string;
  status: EpochStatus;
  totalWeightedLong: string;
  totalWeightedShort: string;
  bonusIncentive: string;
  timeRemaining: number;
}

export interface EpochStartEvent {
  tokenAddress: string;
  epochId: number;
  startTime: number;
  endTime: number;
  openPrice: string;
  bonusIncentive: string;
}

export interface EpochTickEvent {
  tokenAddress: string;
  secondsRemaining: number;
  currentWeight: number;
}
