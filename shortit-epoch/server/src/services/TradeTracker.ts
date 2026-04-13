import { ethers } from "ethers";
import { PrismaClient, Direction } from "@prisma/client";
import { calcWeight, calcWeightedVolume } from "../utils/weightCurve";
import logger from "../utils/logger";

// EpochVault Participated 事件的 ABI
const VAULT_ABI = [
  "event Participated(address indexed token, address indexed user, uint8 direction, uint256 amount, uint256 fee, uint256 weightedVolume, uint256 epochId)",
];

/// 链上事件监听: 实时追踪参与数据
export class TradeTracker {
  private prisma: PrismaClient;
  private provider: ethers.Provider;
  private vaultAddress: string;
  private contract: ethers.Contract;

  // 回调: 有新参与时通知外部 (WebSocket 等)
  public onParticipation?: (data: ParticipationEvent) => void;

  constructor(
    prisma: PrismaClient,
    provider: ethers.Provider,
    vaultAddress: string
  ) {
    this.prisma = prisma;
    this.provider = provider;
    this.vaultAddress = vaultAddress;
    this.contract = new ethers.Contract(vaultAddress, VAULT_ABI, provider);
  }

  /// 开始监听链上事件
  async startListening(): Promise<void> {
    logger.info(`TradeTracker: Listening to EpochVault at ${this.vaultAddress}`);

    this.contract.on("Participated", async (
      token: string,
      user: string,
      direction: number,
      amount: bigint,
      fee: bigint,
      weightedVolume: bigint,
      epochId: bigint,
      event: ethers.EventLog
    ) => {
      await this.handleParticipationEvent({
        token: token.toLowerCase(),
        user: user.toLowerCase(),
        direction: direction === 0 ? "LONG" : "SHORT",
        amount: ethers.formatEther(amount),
        fee: ethers.formatEther(fee),
        weightedVolume: ethers.formatEther(weightedVolume),
        epochId: Number(epochId),
        txHash: event.transactionHash,
        blockTimestamp: 0, // 下面获取
      });
    });
  }

  /// 处理单笔参与事件
  async handleParticipationEvent(event: ParticipationEventRaw): Promise<void> {
    try {
      // 查找对应的 epoch 数据库记录
      const epoch = await this.prisma.epoch.findFirst({
        where: {
          tokenAddress: event.token,
          epochId: event.epochId,
        },
      });

      if (!epoch) {
        logger.warn(`Epoch not found for token ${event.token}, epochId ${event.epochId}`);
        return;
      }

      // 获取区块时间戳
      let entryTime = new Date();
      if (event.blockTimestamp) {
        entryTime = new Date(event.blockTimestamp * 1000);
      }

      // 计算权重 (off-chain 验证)
      const epochStartSec = Math.floor(epoch.startTime.getTime() / 1000);
      const entryTimeSec = Math.floor(entryTime.getTime() / 1000);
      const weight = calcWeight(entryTimeSec, epochStartSec);

      const amount = parseFloat(event.amount);
      const fee = parseFloat(event.fee);
      const weightedVol = calcWeightedVolume(amount, weight);

      // 写入 Participation 表
      await this.prisma.participation.create({
        data: {
          epochDbId: epoch.id,
          userAddress: event.user,
          direction: event.direction === "LONG" ? Direction.LONG : Direction.SHORT,
          amount,
          fee,
          weightedVolume: weightedVol,
          weight,
          entryTime,
          txHash: event.txHash,
        },
      });

      // 更新 Epoch 的总量
      const updateData: any = {};
      if (event.direction === "LONG") {
        updateData.totalWeightedLong = { increment: weightedVol };
        updateData.totalLongFees = { increment: fee };
      } else {
        updateData.totalWeightedShort = { increment: weightedVol };
        updateData.totalShortFees = { increment: fee };
      }

      await this.prisma.epoch.update({
        where: { id: epoch.id },
        data: updateData,
      });

      logger.info(
        `Recorded participation: ${event.user} ${event.direction} $${amount} ` +
        `weight=${weight.toFixed(4)} epoch=${event.epochId}`
      );

      // 通知 WebSocket
      if (this.onParticipation) {
        const updatedEpoch = await this.prisma.epoch.findUnique({
          where: { id: epoch.id },
        });
        if (updatedEpoch) {
          const participantCount = await this.prisma.participation.count({
            where: { epochDbId: epoch.id },
          });
          this.onParticipation({
            tokenAddress: event.token,
            epochId: event.epochId,
            direction: event.direction,
            totalWeightedLong: updatedEpoch.totalWeightedLong.toString(),
            totalWeightedShort: updatedEpoch.totalWeightedShort.toString(),
            participantCount,
          });
        }
      }
    } catch (error) {
      logger.error("Failed to handle participation event:", error);
    }
  }

  /// 停止监听
  stop(): void {
    this.contract.removeAllListeners();
    logger.info("TradeTracker stopped");
  }
}

// --- 类型定义 ---

interface ParticipationEventRaw {
  token: string;
  user: string;
  direction: "LONG" | "SHORT";
  amount: string;
  fee: string;
  weightedVolume: string;
  epochId: number;
  txHash: string;
  blockTimestamp: number;
}

export interface ParticipationEvent {
  tokenAddress: string;
  epochId: number;
  direction: "LONG" | "SHORT";
  totalWeightedLong: string;
  totalWeightedShort: string;
  participantCount: number;
}
