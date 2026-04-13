import { ethers } from "ethers";
import { PROTOCOL } from "../config/constants";

// PancakeSwap V3 Pool observe 函数的 ABI
const POOL_ABI = [
  "function observe(uint32[] calldata secondsAgos) external view returns (int56[] memory tickCumulatives, uint160[] memory secondsPerLiquidityCumulativeX128s)",
  "function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)",
  "function token0() external view returns (address)",
  "function token1() external view returns (address)",
];

/// 从 PancakeSwap V3 Pool 获取 TWAP 价格
/// @param poolAddress V3 Pool 合约地址
/// @param provider ethers provider
/// @param windowSeconds TWAP 窗口 (默认 300 秒)
/// @returns 价格 (number, 以 USDT 计)
export async function getTWAPPrice(
  poolAddress: string,
  provider: ethers.Provider,
  windowSeconds: number = PROTOCOL.SETTLEMENT_TWAP_WINDOW
): Promise<number> {
  const pool = new ethers.Contract(poolAddress, POOL_ABI, provider);

  // 调用 observe 获取两个时间点的 tickCumulative
  const [tickCumulatives] = await pool.observe([windowSeconds, 0]);

  // 计算平均 tick
  const tickDiff = Number(tickCumulatives[1] - tickCumulatives[0]);
  const averageTick = Math.floor(tickDiff / windowSeconds);

  // tick 转价格: price = 1.0001^tick
  const price = Math.pow(1.0001, averageTick);

  return price;
}

/// 获取当前即时价格 (非 TWAP)
export async function getSpotPrice(
  poolAddress: string,
  provider: ethers.Provider
): Promise<number> {
  const pool = new ethers.Contract(poolAddress, POOL_ABI, provider);

  const slot0 = await pool.slot0();
  const sqrtPriceX96 = BigInt(slot0.sqrtPriceX96);

  // price = (sqrtPriceX96 / 2^96)^2
  const Q96 = BigInt(2) ** BigInt(96);
  const priceNum = Number(sqrtPriceX96) / Number(Q96);
  const price = priceNum * priceNum;

  return price;
}
