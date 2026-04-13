import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { RewardService } from "../services/RewardService";
import { PROTOCOL } from "../config/constants";

/// 用户相关 API 路由
export function createUserRouter(
  prisma: PrismaClient,
  rewardService: RewardService
): Router {
  const router = Router();

  // 获取用户统计数据
  router.get("/:address/stats", async (req: Request, res: Response) => {
    try {
      const { address } = req.params;
      const userAddress = address.toLowerCase();

      let stats = await prisma.userStats.findUnique({
        where: { userAddress },
      });

      // 如果用户无记录, 返回默认值
      if (!stats) {
        stats = {
          userAddress,
          totalEpochs: 0,
          totalWins: 0,
          totalLosses: 0,
          currentStreak: 0,
          bestStreak: 0,
          totalRewards: 0 as any,
          totalFeesLost: 0 as any,
          dailyLoss: 0 as any,
          dailyLossResetAt: new Date(),
          cooldownUntil: null,
          lossAlertThreshold: PROTOCOL.DEFAULT_LOSS_ALERT_THRESHOLD as any,
          updatedAt: new Date(),
        };
      }

      // 计算胜率
      const winRate = stats.totalEpochs > 0
        ? (stats.totalWins / stats.totalEpochs * 100).toFixed(1)
        : "0.0";

      res.json({
        data: {
          ...stats,
          winRate: `${winRate}%`,
          netProfit: Number(stats.totalRewards) - Number(stats.totalFeesLost),
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 获取用户参与历史
  router.get("/:address/participations", async (req: Request, res: Response) => {
    try {
      const { address } = req.params;
      const page = parseInt(req.query.page as string) || 1;
      const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
      const skip = (page - 1) * limit;

      const [participations, total] = await Promise.all([
        prisma.participation.findMany({
          where: { userAddress: address.toLowerCase() },
          include: {
            epoch: {
              include: { token: true },
            },
          },
          orderBy: { createdAt: "desc" },
          skip,
          take: limit,
        }),
        prisma.participation.count({
          where: { userAddress: address.toLowerCase() },
        }),
      ]);

      res.json({
        data: participations,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 获取可领取的奖励
  router.get("/:address/claimable", async (req: Request, res: Response) => {
    try {
      const { address } = req.params;
      const claimable = await rewardService.getClaimableRewards(address.toLowerCase());

      const totalClaimable = claimable.reduce((sum, c) => sum + c.reward, 0);

      res.json({
        data: {
          rewards: claimable,
          totalClaimable,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 更新用户设置 (亏损提醒阈值, 冷静期)
  router.post("/:address/settings", async (req: Request, res: Response) => {
    try {
      const { address } = req.params;
      const { lossAlertThreshold, cooldownHours } = req.body;
      const userAddress = address.toLowerCase();

      const updateData: any = {};
      if (lossAlertThreshold !== undefined) {
        updateData.lossAlertThreshold = lossAlertThreshold;
      }
      if (cooldownHours !== undefined && cooldownHours > 0) {
        const cooldownUntil = new Date(Date.now() + cooldownHours * 3600 * 1000);
        updateData.cooldownUntil = cooldownUntil;
      }

      const stats = await prisma.userStats.upsert({
        where: { userAddress },
        create: {
          userAddress,
          ...updateData,
        },
        update: updateData,
      });

      res.json({ data: stats });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
