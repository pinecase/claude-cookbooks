import { ethers } from "ethers";
import logger from "../utils/logger";

// EpochManager 结算函数 ABI
const EPOCH_MANAGER_ABI = [
  "function settleEpoch(address token) external",
  "function startEpoch(address token) external",
];

/// Keeper 服务: 自动触发链上结算交易
export class KeeperService {
  private wallet: ethers.Wallet;
  private epochManagerAddress: string;
  private contract: ethers.Contract;
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY_MS = 10000;

  constructor(
    provider: ethers.Provider,
    privateKey: string,
    epochManagerAddress: string
  ) {
    this.wallet = new ethers.Wallet(privateKey, provider);
    this.epochManagerAddress = epochManagerAddress;
    this.contract = new ethers.Contract(
      epochManagerAddress,
      EPOCH_MANAGER_ABI,
      this.wallet
    );
    logger.info(`KeeperService initialized, address: ${this.wallet.address}`);
  }

  /// 触发链上结算
  /// 失败重试: 3 次, 间隔 10 秒
  async triggerSettlement(tokenAddress: string): Promise<string> {
    for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
      try {
        logger.info(`Keeper: Triggering settlement for ${tokenAddress} (attempt ${attempt})`);

        const tx = await this.contract.settleEpoch(tokenAddress);
        const receipt = await tx.wait();

        logger.info(`Keeper: Settlement tx confirmed: ${receipt.hash}`);
        return receipt.hash;
      } catch (error: any) {
        logger.error(`Keeper: Settlement attempt ${attempt} failed:`, error.message);

        if (attempt < this.MAX_RETRIES) {
          await this.delay(this.RETRY_DELAY_MS);
        } else {
          throw new Error(`Settlement failed after ${this.MAX_RETRIES} attempts: ${error.message}`);
        }
      }
    }

    throw new Error("Unreachable");
  }

  /// 触发链上新 epoch 创建
  async triggerStartEpoch(tokenAddress: string): Promise<string> {
    try {
      const tx = await this.contract.startEpoch(tokenAddress);
      const receipt = await tx.wait();
      logger.info(`Keeper: Start epoch tx confirmed: ${receipt.hash}`);
      return receipt.hash;
    } catch (error: any) {
      logger.error(`Keeper: Start epoch failed:`, error.message);
      throw error;
    }
  }

  /// 获取 keeper 钱包地址
  getAddress(): string {
    return this.wallet.address;
  }

  /// 获取 keeper 钱包 BNB 余额
  async getBalance(): Promise<string> {
    const balance = await this.wallet.provider!.getBalance(this.wallet.address);
    return ethers.formatEther(balance);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
