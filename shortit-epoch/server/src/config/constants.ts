/// 协议参数汇总 — 所有业务逻辑常量集中管理
export const PROTOCOL = {
  // Epoch 时长
  EPOCH_DURATION: 900,             // 秒 (15 分钟)
  EPOCH_ALIGN: true,               // 对齐到 15 分钟整点

  // 价格
  SETTLEMENT_TWAP_WINDOW: 300,     // 收盘 TWAP 窗口 (秒)
  DEAD_ZONE_BPS: 10,               // 平局阈值 (万分之一, 0.1%)

  // 费用
  TRADE_FEE_BPS: 30,               // 0.3% 手续费
  FEE_SHARE_RATIO_BPS: 5000,       // 50% 手续费进入奖励池
  KEEPER_REWARD_BPS: 50,           // 0.5% keeper 奖励

  // 下降曲线
  DECAY_K: 3,                      // 指数衰减参数
  DECAY_TYPE: "exponential" as const,

  // 安全
  MIN_PARTICIPATION_USD: 100,      // 最低参与 $100
  SETTLEMENT_WINDOW: 60,           // 结算窗口 (秒)

  // 冷启动
  BONUS_CAP_MULTIPLIER: 2,        // bonus ≤ 自然手续费 × 2
  PROTOCOL_MARKET_MAKING_PER_SIDE: 10000,  // 每边 $10k (冷启动)

  // 负责任博弈
  DEFAULT_LOSS_ALERT_THRESHOLD: 500,  // $500 每日亏损提醒
  LOSING_STREAK_WARNING: 5,           // 连败 5 轮提醒

  // 显示
  LONG_SHORT_DELAY_SECONDS: 60,   // 多空数据延迟展示
  LAST_ENTRY_CUTOFF: 30,          // epoch 最后 30 秒禁止参与

  // 基数
  BPS_BASE: 10000,
} as const;

/// 冷启动阶段支持的 token 列表
export const INITIAL_TOKENS = [
  {
    symbol: "DOGE",
    name: "Dogecoin",
    address: "0xba2ae424d960c26247dd6c32edc70b295c744c43",
    poolAddress: "0x0000000000000000000000000000000000000001", // 需替换为真实 PancakeSwap V3 pool
  },
  {
    symbol: "PEPE",
    name: "Pepe",
    address: "0x25d887ce7a35172c62febfd67a1856f20faebb00",
    poolAddress: "0x0000000000000000000000000000000000000002",
  },
  {
    symbol: "SHIB",
    name: "Shiba Inu",
    address: "0x2859e4544c4bb03966803b044a93563bd2d0dd4d",
    poolAddress: "0x0000000000000000000000000000000000000003",
  },
] as const;
