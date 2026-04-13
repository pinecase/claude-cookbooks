import { Router, Request, Response } from "express";
import { PrismaClient, EpochStatus } from "@prisma/client";
import { EpochService } from "../services/EpochService";
import { calcWeight } from "../utils/weightCurve";
import { PROTOCOL } from "../config/constants";

/// Epoch 相关 API 路由
export function createEpochRouter(
  prisma: PrismaClient,
  epochService: EpochService
): Router {
  const router = Router();

  // 获取当前 epoch 信息 (含剩余时间, 多空加权量延迟 60 秒)
  router.get("/current/:tokenAddress", async (req: Request, res: Response) => {
    try {
      const { tokenAddress } = req.params;
      const state = await epochService.getCurrentEpoch(tokenAddress.toLowerCase());

      if (!state) {
        return res.json({ data: null, message: "No active epoch" });
      }

      res.json({ data: state });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 获取历史 epoch 列表
  router.get("/history/:tokenAddress", async (req: Request, res: Response) => {
    try {
      const { tokenAddress } = req.params;
      const page = parseInt(req.query.page as string) || 1;
      const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
      const skip = (page - 1) * limit;

      const [epochs, total] = await Promise.all([
        prisma.epoch.findMany({
          where: {
            tokenAddress: tokenAddress.toLowerCase(),
            status: { in: [EpochStatus.SETTLED, EpochStatus.VOID] },
          },
          orderBy: { epochId: "desc" },
          skip,
          take: limit,
        }),
        prisma.epoch.count({
          where: {
            tokenAddress: tokenAddress.toLowerCase(),
            status: { in: [EpochStatus.SETTLED, EpochStatus.VOID] },
          },
        }),
      ]);

      res.json({
        data: epochs,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 获取单个 epoch 详情
  router.get("/:tokenAddress/:epochId", async (req: Request, res: Response) => {
    try {
      const { tokenAddress, epochId } = req.params;

      const epoch = await prisma.epoch.findFirst({
        where: {
          tokenAddress: tokenAddress.toLowerCase(),
          epochId: parseInt(epochId),
        },
        include: {
          participations: {
            select: {
              userAddress: true,
              direction: true,
              amount: true,
              fee: true,
              weightedVolume: true,
              weight: true,
              reward: true,
              claimed: true,
              entryTime: true,
            },
          },
        },
      });

      if (!epoch) {
        return res.status(404).json({ error: "Epoch not found" });
      }

      res.json({ data: epoch });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 获取"如果现在进场, 权重是多少"
  router.get("/weight/current/:tokenAddress", async (req: Request, res: Response) => {
    try {
      const { tokenAddress } = req.params;
      const state = await epochService.getCurrentEpoch(tokenAddress.toLowerCase());

      if (!state || state.status !== EpochStatus.ACTIVE) {
        return res.json({ data: { weight: 0, message: "No active epoch" } });
      }

      const now = Math.floor(Date.now() / 1000);
      const weight = calcWeight(now, state.startTime);
      const timeRemaining = state.endTime - now;
      const canParticipate = timeRemaining > PROTOCOL.LAST_ENTRY_CUTOFF;

      res.json({
        data: {
          weight: parseFloat(weight.toFixed(6)),
          timeRemaining,
          canParticipate,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
