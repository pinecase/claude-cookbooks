import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

/// 排行榜 API 路由
export function createLeaderboardRouter(prisma: PrismaClient): Router {
  const router = Router();

  // 今日 Top 20 (按 totalRewards 排序)
  router.get("/daily", async (_req: Request, res: Response) => {
    try {
      const leaders = await prisma.userStats.findMany({
        where: {
          totalRewards: { gt: 0 },
        },
        orderBy: { totalRewards: "desc" },
        take: 20,
        select: {
          userAddress: true,
          totalRewards: true,
          totalWins: true,
          totalLosses: true,
          currentStreak: true,
        },
      });

      // 脱敏地址: 前 6 + 后 4
      const masked = leaders.map(l => ({
        ...l,
        userAddress: maskAddress(l.userAddress),
        fullAddress: l.userAddress, // 前端可选择是否显示
      }));

      res.json({ data: masked });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 连胜排行 Top 20
  router.get("/streak", async (_req: Request, res: Response) => {
    try {
      const leaders = await prisma.userStats.findMany({
        where: {
          currentStreak: { gt: 0 },
        },
        orderBy: { currentStreak: "desc" },
        take: 20,
        select: {
          userAddress: true,
          currentStreak: true,
          bestStreak: true,
          totalWins: true,
          totalRewards: true,
        },
      });

      const masked = leaders.map(l => ({
        ...l,
        userAddress: maskAddress(l.userAddress),
      }));

      res.json({ data: masked });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}

/// 脱敏钱包地址: 0xab12...cd34
function maskAddress(address: string): string {
  if (address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
