import { PrismaClient, EpochStatus, Direction } from "@prisma/client";
import { PROTOCOL } from "../config/constants";
import { PriceService } from "./PriceService";
import { KeeperService } from "./KeeperService";
import logger from "../utils/logger";

/// 结算结果
export interface SettlementResult {
  epochId: number;
  tokenAddress: string;
  closePrice: number;
  winnerDirection: "LONG" | "SHORT" | "DRAW";
  winnerPool: number;
  isVoid: boolean;
  rewards: Array<{
    userAddress: string;
    reward: number;
    weightedVolume: number;
  }>;
}

/// 结算计算引擎: epoch 结束后计算所有奖励分配
export class SettlementEngine {
  private prisma: PrismaClient;
  private priceService: PriceService;
  private keeperService: KeeperService | null;

  // 结算完成回调 (供 WebSocket 使用)
  public onSettled?: (result: SettlementResult) => void;

  constructor(
    prisma: PrismaClient,
    priceService: PriceService,
    keeperService: KeeperService | null = null
  ) {
    this.prisma = prisma;
    this.priceService = priceService;
    this.keeperService = keeperService;
  }

  /// 执行结算
  async settle(tokenAddress: string, epochDbId: number): Promise<SettlementResult> {
    // 标记为 SETTLING
    const epoch = await this.prisma.epoch.update({
      where: { id: epochDbId },
      data: { status: EpochStatus.SETTLING },
    });

    const token = await this.prisma.token.findUnique({
      where: { address: tokenAddress },
    });
    if (!token) throw new Error(`Token not found: ${tokenAddress}`);

    // 1. 获取收盘价 P1
    let closePrice = 0;
    try {
      closePrice = await this.priceService.getTWAP(token.poolAddress);
    } catch (error) {
      logger.error(`Failed to get close price for ${tokenAddress}:`, error);
      // 获取价格失败, 标记 VOID
      await this.markVoid(epochDbId, 0);
      return this.buildVoidResult(epoch, 0);
    }

    const openPrice = Number(epoch.openPrice);
    logger.info(`Settlement: ${tokenAddress} epoch ${epoch.epochId}, P0=${openPrice}, P1=${closePrice}`);

    // 2. 判断是否 VOID
    const totalLong = Number(epoch.totalWeightedLong);
    const totalShort = Number(epoch.totalWeightedShort);
    const singleSide = totalLong === 0 || totalShort === 0;
    const isDraw = this.priceService.isDeadZone(openPrice, closePrice);

    if (singleSide || isDraw) {
      logger.info(`Epoch ${epoch.epochId} VOID: singleSide=${singleSide}, isDraw=${isDraw}`);
      await this.markVoid(epochDbId, closePrice);
      return this.buildVoidResult(epoch, closePrice);
    }

    // 3. 判定赢家方向
    const winnerDirection: Direction = closePrice > openPrice ? Direction.LONG : Direction.SHORT;
    const winnerStr = winnerDirection === Direction.LONG ? "LONG" : "SHORT";
    logger.info(`Winner: ${winnerStr}`);

    // 4. 计算奖励池
    const totalLongFees = Number(epoch.totalLongFees);
    const totalShortFees = Number(epoch.totalShortFees);
    const loserFees = winnerDirection === Direction.LONG ? totalShortFees : totalLongFees;
    const bonus = Number(epoch.bonusIncentive);

    const winnerPool = (loserFees * PROTOCOL.FEE_SHARE_RATIO_BPS / PROTOCOL.BPS_BASE) + (bonus / 2);
    const keeperCut = winnerPool * PROTOCOL.KEEPER_REWARD_BPS / PROTOCOL.BPS_BASE;
    const distributable = winnerPool - keeperCut;

    // 5. 计算每个赢家的奖励
    const totalWinnerWeight = winnerDirection === Direction.LONG ? totalLong : totalShort;

    const participations = await this.prisma.participation.findMany({
      where: { epochDbId },
    });

    // 按用户聚合赢家侧的加权量
    const winnerShares = new Map<string, number>();
    for (const p of participations) {
      if (p.direction === winnerDirection) {
        const current = winnerShares.get(p.userAddress) || 0;
        winnerShares.set(p.userAddress, current + Number(p.weightedVolume));
      }
    }

    // 计算每人奖励
    const rewards: Array<{ userAddress: string; reward: number; weightedVolume: number }> = [];
    for (const [userAddress, weightedVolume] of winnerShares) {
      const reward = totalWinnerWeight > 0
        ? (distributable * weightedVolume) / totalWinnerWeight
        : 0;

      rewards.push({ userAddress, reward, weightedVolume });

      // 更新对应的 participation 记录
      await this.prisma.participation.updateMany({
        where: {
          epochDbId,
          userAddress,
          direction: winnerDirection,
        },
        data: { reward },
      });
    }

    // 6. 更新 Epoch 状态
    await this.prisma.epoch.update({
      where: { id: epochDbId },
      data: {
        status: EpochStatus.SETTLED,
        closePrice,
        winnerDirection,
        winnerPool,
        settledAt: new Date(),
      },
    });

    // 7. 写入结算日志
    await this.prisma.settlementLog.create({
      data: {
        epochDbId,
        inputData: {
          openPrice,
          closePrice,
          totalLong,
          totalShort,
          totalLongFees,
          totalShortFees,
          bonus,
          participantCount: participations.length,
        },
        resultData: {
          winnerDirection: winnerStr,
          winnerPool,
          keeperCut,
          distributable,
          rewards: rewards.map(r => ({
            user: r.userAddress,
            reward: r.reward,
            share: totalWinnerWeight > 0 ? r.weightedVolume / totalWinnerWeight : 0,
          })),
        },
      },
    });

    // 8. 更新用户统计
    await this.updateUserStats(epochDbId, winnerDirection, participations);

    // 9. 触发链上结算 (keeper)
    if (this.keeperService) {
      try {
        const txHash = await this.keeperService.triggerSettlement(tokenAddress);
        await this.prisma.epoch.update({
          where: { id: epochDbId },
          data: { txHash },
        });
      } catch (error) {
        logger.error("Keeper settlement failed:", error);
      }
    }

    const result: SettlementResult = {
      epochId: epoch.epochId,
      tokenAddress,
      closePrice,
      winnerDirection: winnerStr,
      winnerPool,
      isVoid: false,
      rewards,
    };

    // 10. 通知 WebSocket
    if (this.onSettled) {
      this.onSettled(result);
    }

    logger.info(`Settlement complete: epoch ${epoch.epochId}, winner=${winnerStr}, pool=${winnerPool.toFixed(2)}`);
    return result;
  }

  /// 标记 epoch 为 VOID
  private async markVoid(epochDbId: number, closePrice: number): Promise<void> {
    await this.prisma.epoch.update({
      where: { id: epochDbId },
      data: {
        status: EpochStatus.VOID,
        closePrice,
        settledAt: new Date(),
      },
    });
  }

  /// 构建 VOID 结果
  private buildVoidResult(epoch: any, closePrice: number): SettlementResult {
    return {
      epochId: epoch.epochId,
      tokenAddress: epoch.tokenAddress,
      closePrice,
      winnerDirection: "DRAW",
      winnerPool: 0,
      isVoid: true,
      rewards: [],
    };
  }

  /// 更新用户统计 (胜负, 连胜, 奖励等)
  private async updateUserStats(
    epochDbId: number,
    winnerDirection: Direction,
    participations: any[]
  ): Promise<void> {
    // 按用户聚合
    const userDirections = new Map<string, Set<string>>();
    const userFees = new Map<string, number>();
    const userRewards = new Map<string, number>();

    for (const p of participations) {
      if (!userDirections.has(p.userAddress)) {
        userDirections.set(p.userAddress, new Set());
      }
      userDirections.get(p.userAddress)!.add(p.direction);

      const currentFees = userFees.get(p.userAddress) || 0;
      userFees.set(p.userAddress, currentFees + Number(p.fee));

      if (p.direction === winnerDirection && p.reward) {
        const currentReward = userRewards.get(p.userAddress) || 0;
        userRewards.set(p.userAddress, currentReward + Number(p.reward));
      }
    }

    for (const [userAddress, directions] of userDirections) {
      const hasWinnerSide = directions.has(winnerDirection);
      const fees = userFees.get(userAddress) || 0;
      const reward = userRewards.get(userAddress) || 0;

      // upsert 用户统计
      const stats = await this.prisma.userStats.upsert({
        where: { userAddress },
        create: {
          userAddress,
          totalEpochs: 1,
          totalWins: hasWinnerSide ? 1 : 0,
          totalLosses: hasWinnerSide ? 0 : 1,
          currentStreak: hasWinnerSide ? 1 : -1,
          bestStreak: hasWinnerSide ? 1 : 0,
          totalRewards: reward,
          totalFeesLost: fees,
          dailyLoss: hasWinnerSide ? 0 : fees,
        },
        update: {
          totalEpochs: { increment: 1 },
          totalWins: hasWinnerSide ? { increment: 1 } : undefined,
          totalLosses: !hasWinnerSide ? { increment: 1 } : undefined,
          totalRewards: { increment: reward },
          totalFeesLost: { increment: fees },
        },
      });

      // 更新连胜/连败
      let newStreak: number;
      if (hasWinnerSide) {
        newStreak = stats.currentStreak > 0 ? stats.currentStreak + 1 : 1;
      } else {
        newStreak = stats.currentStreak < 0 ? stats.currentStreak - 1 : -1;
      }

      const newBest = Math.max(stats.bestStreak, newStreak > 0 ? newStreak : 0);

      // 检查是否需要重置每日亏损
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const resetAt = new Date(stats.dailyLossResetAt);
      resetAt.setHours(0, 0, 0, 0);
      const needsReset = today.getTime() > resetAt.getTime();

      await this.prisma.userStats.update({
        where: { userAddress },
        data: {
          currentStreak: newStreak,
          bestStreak: newBest,
          dailyLoss: needsReset ? fees : { increment: fees },
          dailyLossResetAt: needsReset ? new Date() : undefined,
        },
      });
    }
  }
}
