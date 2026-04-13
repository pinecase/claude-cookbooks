import { PrismaClient, EpochStatus, Direction } from "@prisma/client";
import { PROTOCOL } from "../config/constants";
import logger from "../utils/logger";

/// 奖励服务: 查询用户可领取的奖励
export class RewardService {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /// 计算用户在某 epoch 的可领取奖励
  async calculateReward(
    tokenAddress: string,
    epochId: number,
    userAddress: string
  ): Promise<number> {
    const epoch = await this.prisma.epoch.findFirst({
      where: { tokenAddress, epochId },
    });

    if (!epoch || epoch.status !== EpochStatus.SETTLED) return 0;
    if (!epoch.winnerDirection) return 0;

    // 获取用户在赢家侧的所有参与
    const winnerParticipations = await this.prisma.participation.findMany({
      where: {
        epochDbId: epoch.id,
        userAddress: userAddress.toLowerCase(),
        direction: epoch.winnerDirection,
      },
    });

    if (winnerParticipations.length === 0) return 0;

    // 总奖励 = 每条参与记录的 reward 之和
    let totalReward = 0;
    for (const p of winnerParticipations) {
      totalReward += Number(p.reward || 0);
    }

    return totalReward;
  }

  /// 获取用户所有可领取但未领取的奖励
  async getClaimableRewards(userAddress: string): Promise<ClaimableReward[]> {
    const claimable = await this.prisma.participation.findMany({
      where: {
        userAddress: userAddress.toLowerCase(),
        claimed: false,
        reward: { gt: 0 },
      },
      include: {
        epoch: {
          include: { token: true },
        },
      },
    });

    // 按 epoch 聚合
    const epochMap = new Map<number, ClaimableReward>();
    for (const p of claimable) {
      if (p.epoch.status !== EpochStatus.SETTLED) continue;

      const key = p.epoch.id;
      if (!epochMap.has(key)) {
        epochMap.set(key, {
          tokenAddress: p.epoch.tokenAddress,
          tokenSymbol: p.epoch.token.symbol,
          epochId: p.epoch.epochId,
          reward: 0,
          epochDbId: p.epoch.id,
        });
      }

      const entry = epochMap.get(key)!;
      entry.reward += Number(p.reward || 0);
    }

    return Array.from(epochMap.values());
  }

  /// 标记用户已 claim (链上 claim 成功后调用)
  async markClaimed(
    tokenAddress: string,
    epochId: number,
    userAddress: string
  ): Promise<void> {
    const epoch = await this.prisma.epoch.findFirst({
      where: { tokenAddress, epochId },
    });

    if (!epoch) return;

    await this.prisma.participation.updateMany({
      where: {
        epochDbId: epoch.id,
        userAddress: userAddress.toLowerCase(),
      },
      data: { claimed: true },
    });

    logger.info(`Marked claimed: ${userAddress} epoch ${epochId} on ${tokenAddress}`);
  }
}

/// 可领取奖励信息
export interface ClaimableReward {
  tokenAddress: string;
  tokenSymbol: string;
  epochId: number;
  reward: number;
  epochDbId: number;
}
