// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IPancakeV3Pool.sol";

/// @title EpochManager — epoch 生命周期管理
/// @notice 管理 epoch 的创建、参与记录和结算判定
/// @dev 每个 token 独立维护 epoch 序列, 状态机: Active → Settling → Settled/Void
contract EpochManager is Ownable2Step, ReentrancyGuard {
    // --- 枚举 ---
    enum Direction { Long, Short }
    enum EpochStatus { Active, Settling, Settled, Void }

    // --- 结构体 ---
    struct EpochInfo {
        uint256 epochId;
        address token;
        uint256 startTime;
        uint256 endTime;
        uint256 openPrice;       // P0, 18 decimals
        uint256 closePrice;      // P1, 结算后写入
        EpochStatus status;
        Direction winnerDirection;
        uint256 totalWeightedLong;
        uint256 totalWeightedShort;
        uint256 totalLongFees;
        uint256 totalShortFees;
        uint256 bonusIncentive;
    }

    struct Participation {
        uint256 weightedVolumeLong;
        uint256 weightedVolumeShort;
        uint256 feesContributedLong;
        uint256 feesContributedShort;
        bool claimed;
    }

    // --- 协议参数 ---
    uint256 public constant EPOCH_DURATION = 900;           // 15 分钟
    uint256 public constant SETTLEMENT_TWAP_WINDOW = 300;   // 收盘 TWAP 5 分钟
    uint256 public constant DEAD_ZONE_BPS = 10;             // 平局阈值 0.1%
    uint256 public constant FEE_SHARE_RATIO = 5000;         // 50%, base 10000
    uint256 public constant KEEPER_REWARD_BPS = 50;         // 0.5%
    uint256 public constant MIN_PARTICIPATION = 100e18;     // $100 USDT
    uint256 public constant SETTLEMENT_WINDOW = 60;         // 结算窗口 60 秒
    uint256 public constant DECAY_K = 3;                    // 指数衰减参数
    uint256 public constant BPS_BASE = 10000;

    // --- 权重查找表 (e^(-3*i/16), scaled to 1e18) ---
    // 预计算 17 个锚点, 用于分段线性插值
    uint256[17] private WEIGHT_TABLE = [
        1000000000000000000,   // e^(0)       = 1.0
        828688034169498600,    // e^(-0.1875) ≈ 0.8287
        686831061555044500,    // e^(-0.375)  ≈ 0.6868
        569216810750791200,    // e^(-0.5625) ≈ 0.5692
        471703295959560300,    // e^(-0.75)   ≈ 0.4717
        390923246437296200,    // e^(-0.9375) ≈ 0.3909
        323891575485498300,    // e^(-1.125)  ≈ 0.3239
        268371901449488700,    // e^(-1.3125) ≈ 0.2684
        222389776328959600,    // e^(-1.5)    ≈ 0.2224
        184275088015892200,    // e^(-1.6875) ≈ 0.1843
        152685497768412600,    // e^(-1.875)  ≈ 0.1527
        126523845893524000,    // e^(-2.0625) ≈ 0.1265
        104841808262698200,    // e^(-2.25)   ≈ 0.1048
        86885802785651440,     // e^(-2.4375) ≈ 0.0869
        71998937539399600,     // e^(-2.625)  ≈ 0.0720
        59663034611004720,     // e^(-2.8125) ≈ 0.0597
        49434241016162800      // e^(-3.0)    ≈ 0.0494
    ];

    // --- 存储 ---

    // token 地址 → PancakeSwap V3 Pool 地址
    mapping(address => address) public tokenPools;

    // token 地址 → 是否激活
    mapping(address => bool) public activeTokens;

    // token 地址 → 当前 epoch ID
    mapping(address => uint256) public currentEpochId;

    // token 地址 → epoch ID → EpochInfo
    mapping(address => mapping(uint256 => EpochInfo)) public epochs;

    // token 地址 → epoch ID → 用户地址 → Participation
    mapping(address => mapping(uint256 => mapping(address => Participation))) public participations;

    // 授权合约 (如 EpochVault) 可以调用 recordParticipation
    mapping(address => bool) public authorizedCallers;

    // --- 自定义错误 ---
    error TokenNotActive();
    error EpochStillActive();
    error EpochNotActive();
    error EpochAlreadyExists();
    error NotAuthorized();
    error BelowMinParticipation();
    error EpochEnded();
    error EpochNotEnded();
    error SettlementWindowPassed();
    error InvalidPoolAddress();

    // --- 事件 ---
    event EpochStarted(
        address indexed token,
        uint256 indexed epochId,
        uint256 startTime,
        uint256 endTime,
        uint256 openPrice
    );

    event ParticipationRecorded(
        address indexed token,
        address indexed user,
        uint256 indexed epochId,
        Direction direction,
        uint256 amount,
        uint256 fee,
        uint256 weightedVolume
    );

    event EpochSettled(
        address indexed token,
        uint256 indexed epochId,
        uint256 closePrice,
        Direction winnerDirection,
        bool isVoid
    );

    event TokenAdded(address indexed token, address indexed pool);
    event CallerAuthorized(address indexed caller);
    event CallerRevoked(address indexed caller);
    event BonusAdded(address indexed token, uint256 epochId, uint256 amount);

    // --- 修饰符 ---
    modifier onlyAuthorized() {
        if (!authorizedCallers[msg.sender]) revert NotAuthorized();
        _;
    }

    modifier onlyActiveToken(address token) {
        if (!activeTokens[token]) revert TokenNotActive();
        _;
    }

    // --- 构造函数 ---
    constructor() Ownable(msg.sender) {}

    // --- 管理函数 ---

    /// @notice 添加支持的 token 及其 PancakeSwap V3 Pool 地址
    function addToken(address token, address pool) external onlyOwner {
        if (pool == address(0)) revert InvalidPoolAddress();
        tokenPools[token] = pool;
        activeTokens[token] = true;
        emit TokenAdded(token, pool);
    }

    /// @notice 授权合约调用 recordParticipation
    function authorizeCaller(address caller) external onlyOwner {
        authorizedCallers[caller] = true;
        emit CallerAuthorized(caller);
    }

    /// @notice 撤销授权
    function revokeCaller(address caller) external onlyOwner {
        authorizedCallers[caller] = false;
        emit CallerRevoked(caller);
    }

    /// @notice 设置 token 激活状态
    function setTokenActive(address token, bool active) external onlyOwner {
        activeTokens[token] = active;
    }

    /// @notice 向指定 epoch 注入 bonus 激励
    function addBonus(address token, uint256 epochId, uint256 amount) external onlyOwner {
        epochs[token][epochId].bonusIncentive += amount;
        emit BonusAdded(token, epochId, amount);
    }

    // --- 核心函数 ---

    /// @notice 开启新 epoch, 任何人可调用
    /// @dev 要求当前 epoch 已结算/VOID 或不存在
    function startEpoch(address token) external onlyActiveToken(token) nonReentrant {
        uint256 curId = currentEpochId[token];

        // 如果已有 epoch, 确保它已完成
        if (curId > 0) {
            EpochStatus curStatus = epochs[token][curId].status;
            if (curStatus == EpochStatus.Active || curStatus == EpochStatus.Settling) {
                revert EpochStillActive();
            }
        }

        // 计算对齐到 15 分钟整点的 startTime
        uint256 startTime = (block.timestamp / EPOCH_DURATION) * EPOCH_DURATION;
        uint256 endTime = startTime + EPOCH_DURATION;

        // 新 epoch ID
        uint256 newId = curId + 1;
        currentEpochId[token] = newId;

        // 获取开盘价 (TWAP)
        uint256 openPrice = _getTWAP(token);

        // 将上一个 VOID epoch 的 bonus 滚入
        uint256 rolloverBonus = 0;
        if (curId > 0 && epochs[token][curId].status == EpochStatus.Void) {
            rolloverBonus = epochs[token][curId].bonusIncentive;
        }

        // 创建 epoch
        epochs[token][newId] = EpochInfo({
            epochId: newId,
            token: token,
            startTime: startTime,
            endTime: endTime,
            openPrice: openPrice,
            closePrice: 0,
            status: EpochStatus.Active,
            winnerDirection: Direction.Long, // 默认值, 结算后写入
            totalWeightedLong: 0,
            totalWeightedShort: 0,
            totalLongFees: 0,
            totalShortFees: 0,
            bonusIncentive: rolloverBonus
        });

        emit EpochStarted(token, newId, startTime, endTime, openPrice);
    }

    /// @notice 记录用户参与, 仅授权合约可调用
    function recordParticipation(
        address token,
        address user,
        Direction direction,
        uint256 amount,
        uint256 fee
    ) external onlyAuthorized onlyActiveToken(token) {
        uint256 epochId = currentEpochId[token];
        EpochInfo storage epoch = epochs[token][epochId];

        // 确保 epoch 处于 Active 状态
        if (epoch.status != EpochStatus.Active) revert EpochNotActive();

        // 确保 epoch 未结束
        if (block.timestamp >= epoch.endTime) revert EpochEnded();

        // 确保金额达到最低要求
        if (amount < MIN_PARTICIPATION) revert BelowMinParticipation();

        // 计算进场权重
        uint256 weight = _calcWeight(block.timestamp, epoch.startTime);

        // 加权交易量 = 金额 × 权重 / 1e18
        uint256 weightedVolume = (amount * weight) / 1e18;

        // 更新 epoch 总量
        if (direction == Direction.Long) {
            epoch.totalWeightedLong += weightedVolume;
            epoch.totalLongFees += fee;
        } else {
            epoch.totalWeightedShort += weightedVolume;
            epoch.totalShortFees += fee;
        }

        // 更新用户参与数据 (支持同一用户双侧参与)
        Participation storage p = participations[token][epochId][user];
        if (direction == Direction.Long) {
            p.weightedVolumeLong += weightedVolume;
            p.feesContributedLong += fee;
        } else {
            p.weightedVolumeShort += weightedVolume;
            p.feesContributedShort += fee;
        }

        emit ParticipationRecorded(token, user, epochId, direction, amount, fee, weightedVolume);
    }

    /// @notice 结算 epoch, 任何人可调用 (通常是 keeper)
    /// @dev 读取 TWAP 计算 P1, 判定赢家方向
    function settleEpoch(address token) external onlyActiveToken(token) nonReentrant {
        uint256 epochId = currentEpochId[token];
        EpochInfo storage epoch = epochs[token][epochId];

        // 确保 epoch 已到结束时间
        if (block.timestamp < epoch.endTime) revert EpochNotEnded();

        // 确保 epoch 处于 Active 状态 (未重复结算)
        if (epoch.status != EpochStatus.Active) revert EpochNotActive();

        // 标记为结算中
        epoch.status = EpochStatus.Settling;

        // 获取收盘价 (TWAP)
        uint256 closePrice = _getTWAP(token);
        epoch.closePrice = closePrice;

        // 判断是否 VOID: 单边无人参与
        bool singleSide = (epoch.totalWeightedLong == 0 || epoch.totalWeightedShort == 0);

        // 判断价格变动是否在平局区间
        uint256 openPrice = epoch.openPrice;
        bool isDraw = false;
        if (openPrice > 0) {
            uint256 priceDiff;
            if (closePrice >= openPrice) {
                priceDiff = closePrice - openPrice;
            } else {
                priceDiff = openPrice - closePrice;
            }
            // |P1 - P0| / P0 < DEAD_ZONE_BPS / 10000
            isDraw = (priceDiff * BPS_BASE) < (openPrice * DEAD_ZONE_BPS);
        }

        if (singleSide || isDraw) {
            // VOID: 平局或单边, bonus 保留以滚入下轮
            epoch.status = EpochStatus.Void;
            emit EpochSettled(token, epochId, closePrice, Direction.Long, true);
        } else {
            // 正常结算: 判定赢家方向
            if (closePrice > openPrice) {
                epoch.winnerDirection = Direction.Long;
            } else {
                epoch.winnerDirection = Direction.Short;
            }
            epoch.status = EpochStatus.Settled;
            emit EpochSettled(token, epochId, closePrice, epoch.winnerDirection, false);
        }
    }

    // --- 查询函数 ---

    /// @notice 查询用户在某 epoch 的参与详情
    function getParticipation(address token, uint256 epochId, address user)
        external view returns (Participation memory)
    {
        return participations[token][epochId][user];
    }

    /// @notice 查询当前 epoch 信息
    function getCurrentEpoch(address token) external view returns (EpochInfo memory) {
        return epochs[token][currentEpochId[token]];
    }

    /// @notice 查询指定 epoch 信息
    function getEpoch(address token, uint256 epochId) external view returns (EpochInfo memory) {
        return epochs[token][epochId];
    }

    /// @notice 标记用户已 claim (由 RewardPool 调用)
    function markClaimed(address token, uint256 epochId, address user) external onlyAuthorized {
        participations[token][epochId][user].claimed = true;
    }

    // --- 内部函数 ---

    /// @dev 计算下降曲线权重, 分段线性插值
    /// w(t) = e^(-k * t / T), 返回 18 decimals 精度
    function _calcWeight(uint256 entryTime, uint256 epochStart) internal view returns (uint256) {
        if (entryTime <= epochStart) return 1e18;

        uint256 elapsed = entryTime - epochStart;
        if (elapsed >= EPOCH_DURATION) return 0;

        // 映射到 [0, 16] 的索引
        uint256 scaledIndex = (elapsed * 16) / EPOCH_DURATION;
        uint256 lower = WEIGHT_TABLE[scaledIndex];

        // 安全边界检查
        if (scaledIndex >= 16) return WEIGHT_TABLE[16];

        uint256 upper = WEIGHT_TABLE[scaledIndex + 1];

        // 线性插值: fraction = 当前点在两个锚点间的位置
        uint256 segmentSize = EPOCH_DURATION / 16; // 每段的秒数
        uint256 segmentElapsed = elapsed - (scaledIndex * segmentSize);
        uint256 fraction = (segmentElapsed * 1e18) / segmentSize;

        return lower - ((lower - upper) * fraction / 1e18);
    }

    /// @dev 从 PancakeSwap V3 Pool 读取 TWAP 价格
    /// 使用 observe() 函数, 窗口 = SETTLEMENT_TWAP_WINDOW
    function _getTWAP(address token) internal view returns (uint256) {
        address pool = tokenPools[token];
        if (pool == address(0)) revert InvalidPoolAddress();

        IPancakeV3Pool v3Pool = IPancakeV3Pool(pool);

        uint32[] memory secondsAgos = new uint32[](2);
        secondsAgos[0] = uint32(SETTLEMENT_TWAP_WINDOW); // 5 分钟前
        secondsAgos[1] = 0;                               // 当前

        (int56[] memory tickCumulatives,) = v3Pool.observe(secondsAgos);

        // 计算平均 tick
        int56 tickDiff = tickCumulatives[1] - tickCumulatives[0];
        int24 averageTick = int24(tickDiff / int56(int32(uint32(SETTLEMENT_TWAP_WINDOW))));

        // 将 tick 转换为价格 (18 decimals)
        // price = 1.0001^tick, 使用近似计算
        uint256 price = _tickToPrice(averageTick);
        return price;
    }

    /// @dev 将 tick 转换为价格 (18 decimals 精度)
    /// price = 1.0001^tick
    /// 使用位运算近似: 将 tick 分解为二进制位, 逐位相乘
    function _tickToPrice(int24 tick) internal pure returns (uint256) {
        uint256 absTick = tick < 0 ? uint256(uint24(-tick)) : uint256(uint24(tick));

        // 使用 Uniswap V3 的 TickMath 逻辑简化版
        // ratio = 2^128 对应 price = 1.0
        uint256 ratio = 0x100000000000000000000000000000000; // 2^128

        // 逐位乘以 1.0001^(2^i) 的预计算值
        if (absTick & 0x1 != 0) ratio = (ratio * 0xfff97272373d413259a46990580e213a) >> 128;
        if (absTick & 0x2 != 0) ratio = (ratio * 0xfff2e50f5f656932ef12357cf3c7fdcc) >> 128;
        if (absTick & 0x4 != 0) ratio = (ratio * 0xffe5caca7e10e4e61c3624eaa0941cd0) >> 128;
        if (absTick & 0x8 != 0) ratio = (ratio * 0xffcb9843d60f6159c9db58835c926644) >> 128;
        if (absTick & 0x10 != 0) ratio = (ratio * 0xff973b41fa98c081472e6896dfb254c0) >> 128;
        if (absTick & 0x20 != 0) ratio = (ratio * 0xff2ea16466c96a3843ec78b326b52861) >> 128;
        if (absTick & 0x40 != 0) ratio = (ratio * 0xfe5dee046a99a2a811c461f1969c3053) >> 128;
        if (absTick & 0x80 != 0) ratio = (ratio * 0xfcbe86c7900a88aedcffc83b479aa3a4) >> 128;
        if (absTick & 0x100 != 0) ratio = (ratio * 0xf987a7253ac413176f2b074cf7815e54) >> 128;
        if (absTick & 0x200 != 0) ratio = (ratio * 0xf3392b0822b70005940c7a398e4b70f3) >> 128;
        if (absTick & 0x400 != 0) ratio = (ratio * 0xe7159475a2c29b7443b29c7fa6e889d9) >> 128;
        if (absTick & 0x800 != 0) ratio = (ratio * 0xd097f3bdfd2022b8845ad8f792aa5825) >> 128;
        if (absTick & 0x1000 != 0) ratio = (ratio * 0xa9f746462d870fdf8a65dc1f90e061e5) >> 128;
        if (absTick & 0x2000 != 0) ratio = (ratio * 0x70d869a156d2a1b890bb3df62baf32f7) >> 128;
        if (absTick & 0x4000 != 0) ratio = (ratio * 0x31be135f97d08fd981231505542fcfa6) >> 128;
        if (absTick & 0x8000 != 0) ratio = (ratio * 0x9aa508b5b7a84e1c677de54f3e99bc9) >> 128;
        if (absTick & 0x10000 != 0) ratio = (ratio * 0x5d6af8dedb81196699c329225ee604) >> 128;
        if (absTick & 0x20000 != 0) ratio = (ratio * 0x2216e584f5fa1ea926041bedfe98) >> 128;
        if (absTick & 0x40000 != 0) ratio = (ratio * 0x48a170391f7dc42444e8fa2) >> 128;

        // 如果 tick 为正, 取倒数
        if (tick > 0) {
            ratio = type(uint256).max / ratio;
        }

        // 转换为 18 decimals: price = ratio / 2^128 * 1e18
        // 但我们需要考虑 token0/token1 的顺序
        uint256 price = (ratio * 1e18) >> 128;
        return price;
    }

    /// @notice 暴露权重计算供外部验证 (只读)
    function calcWeight(uint256 entryTime, uint256 epochStart) external view returns (uint256) {
        return _calcWeight(entryTime, epochStart);
    }
}
