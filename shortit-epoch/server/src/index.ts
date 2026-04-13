import express from "express";
import cors from "cors";
import http from "http";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";
import { ethers } from "ethers";

import { PriceService } from "./services/PriceService";
import { EpochService } from "./services/EpochService";
import { SettlementEngine } from "./services/SettlementEngine";
import { TradeTracker } from "./services/TradeTracker";
import { KeeperService } from "./services/KeeperService";
import { RewardService } from "./services/RewardService";
import { EpochSocket } from "./ws/epochSocket";
import { createEpochRouter } from "./routes/epoch";
import { createUserRouter } from "./routes/user";
import { createLeaderboardRouter } from "./routes/leaderboard";
import logger from "./utils/logger";

// 加载环境变量
dotenv.config();

/// 服务入口: 初始化所有依赖并启动 Express + WebSocket 服务
async function main() {
  // --- 初始化基础设施 ---
  const prisma = new PrismaClient();
  await prisma.$connect();
  logger.info("Database connected");

  const rpcUrl = process.env.BSC_RPC_URL || process.env.BSC_TESTNET_RPC_URL || "https://data-seed-prebsc-1-s1.binance.org:8545/";
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  logger.info(`Connected to RPC: ${rpcUrl}`);

  // --- 初始化服务 ---
  const priceService = new PriceService(provider);

  // Keeper (需要私钥)
  let keeperService: KeeperService | null = null;
  if (process.env.KEEPER_PRIVATE_KEY && process.env.EPOCH_MANAGER_ADDRESS) {
    keeperService = new KeeperService(
      provider,
      process.env.KEEPER_PRIVATE_KEY,
      process.env.EPOCH_MANAGER_ADDRESS
    );
    const balance = await keeperService.getBalance();
    logger.info(`Keeper balance: ${balance} BNB`);
  } else {
    logger.warn("Keeper not configured: missing KEEPER_PRIVATE_KEY or EPOCH_MANAGER_ADDRESS");
  }

  const settlementEngine = new SettlementEngine(prisma, priceService, keeperService);
  const epochService = new EpochService(prisma, priceService, settlementEngine);
  const rewardService = new RewardService(prisma);

  // --- 初始化 Express ---
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:3000" }));
  app.use(express.json());

  // 健康检查
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: Date.now() });
  });

  // Arena 概要: 所有 active token 的当前 epoch 概要
  app.get("/api/arena", async (_req, res) => {
    try {
      const tokens = await prisma.token.findMany({ where: { isActive: true } });
      const arenaData = await Promise.all(
        tokens.map(async (token) => {
          const state = await epochService.getCurrentEpoch(token.address);
          return {
            tokenAddress: token.address,
            symbol: token.symbol,
            name: token.name,
            epoch: state,
          };
        })
      );
      res.json({ data: arenaData });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 挂载路由
  app.use("/api/epochs", createEpochRouter(prisma, epochService));
  app.use("/api/user", createUserRouter(prisma, rewardService));
  app.use("/api/leaderboard", createLeaderboardRouter(prisma));

  // --- 初始化 WebSocket ---
  const httpServer = http.createServer(app);
  const epochSocket = new EpochSocket(
    httpServer,
    process.env.CORS_ORIGIN || "http://localhost:3000"
  );

  // 连接事件回调
  epochService.onEpochStart = (data) => epochSocket.emitEpochStart(data);
  epochService.onEpochTick = (data) => epochSocket.emitTick(data);
  settlementEngine.onSettled = (result) => epochSocket.emitSettled(result);

  // --- 初始化链上事件追踪 ---
  if (process.env.EPOCH_VAULT_ADDRESS) {
    const tradeTracker = new TradeTracker(
      prisma,
      provider,
      process.env.EPOCH_VAULT_ADDRESS
    );
    tradeTracker.onParticipation = (data) => epochSocket.emitParticipation(data);
    await tradeTracker.startListening();
  } else {
    logger.warn("TradeTracker not started: EPOCH_VAULT_ADDRESS not configured");
  }

  // --- 初始化 token 数据 + 启动 epoch 循环 ---
  await epochService.initializeTokens();
  epochService.start();

  // --- 启动服务器 ---
  const port = parseInt(process.env.PORT || "3001");
  httpServer.listen(port, () => {
    logger.info(`Server running on port ${port}`);
    logger.info(`WebSocket available on same port`);
  });

  // 优雅关闭
  process.on("SIGTERM", async () => {
    logger.info("SIGTERM received, shutting down...");
    epochService.stop();
    await prisma.$disconnect();
    process.exit(0);
  });
}

main().catch((error) => {
  logger.error("Fatal error:", error);
  process.exit(1);
});
