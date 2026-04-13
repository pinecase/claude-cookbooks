import { ethers } from "ethers";
import { getTWAPPrice, getSpotPrice } from "../utils/twap";
import { PROTOCOL } from "../config/constants";
import logger from "../utils/logger";

/// 价格服务: 管理 TWAP 和即时价格获取
export class PriceService {
  private provider: ethers.Provider;
  // 价格缓存 (poolAddress → { price, timestamp })
  private cache: Map<string, { price: number; timestamp: number }> = new Map();
  private readonly CACHE_TTL = 10; // 缓存 10 秒

  constructor(provider: ethers.Provider) {
    this.provider = provider;
  }

  /// 获取 TWAP 价格 (用于结算)
  async getTWAP(poolAddress: string): Promise<number> {
    try {
      const price = await getTWAPPrice(
        poolAddress,
        this.provider,
        PROTOCOL.SETTLEMENT_TWAP_WINDOW
      );
      logger.info(`TWAP price for ${poolAddress}: ${price}`);
      return price;
    } catch (error) {
      logger.error(`Failed to get TWAP for ${poolAddress}:`, error);
      throw error;
    }
  }

  /// 获取即时价格 (用于前端展示, 带缓存)
  async getSpotPrice(poolAddress: string): Promise<number> {
    const now = Math.floor(Date.now() / 1000);
    const cached = this.cache.get(poolAddress);

    // 缓存未过期则直接返回
    if (cached && now - cached.timestamp < this.CACHE_TTL) {
      return cached.price;
    }

    try {
      const price = await getSpotPrice(poolAddress, this.provider);
      this.cache.set(poolAddress, { price, timestamp: now });
      return price;
    } catch (error) {
      logger.error(`Failed to get spot price for ${poolAddress}:`, error);
      // 缓存过期但有旧值, 返回旧值
      if (cached) return cached.price;
      throw error;
    }
  }

  /// 判断价格变动是否在平局区间
  isDeadZone(openPrice: number, closePrice: number): boolean {
    if (openPrice === 0) return true;
    const diff = Math.abs(closePrice - openPrice);
    const ratio = diff / openPrice;
    return ratio < PROTOCOL.DEAD_ZONE_BPS / PROTOCOL.BPS_BASE;
  }
}
