// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IERC20.sol";
import "./EpochManager.sol";

/// @title EpochRewardPool — 奖励计算与分发
/// @notice 管理赢家奖励的计算和 claim 流程
/// @dev 奖励来源: 输家手续费的 50% + bonus 激励
///      keeper 获得 0.5% 的奖励池作为结算奖励
contract EpochRewardPool is Ownable2Step, ReentrancyGuard {
    // --- 存储 ---
    EpochManager public epochManager;
    IERC20 public usdt;

    // token → epochId → 是否已计算奖励分配
    mapping(address => mapping(uint256 => bool)) public rewardsCalculated;

    // token → epochId → 可分配奖励池总量
    mapping(address => mapping(uint256 => uint256)) public distributablePool;

    // token → epochId → keeper 奖励
    mapping(address => mapping(uint256 => uint256)) public keeperRewards;

    // token → epochId → keeper 是否已领取
    mapping(address => mapping(uint256 => bool)) public keeperClaimed;

    // token → epochId → user → 已领取的奖励
    mapping(address => mapping(uint256 => mapping(address => bool))) public hasClaimed;

    // --- 自定义错误 ---
    error EpochNotSettled();
    error AlreadyClaimed();
    error NoReward();
    error NotWinner();
    error RewardsNotCalculated();
    error TransferFailed();
    error RewardsAlreadyCalculated();

    // --- 事件 ---
    event RewardsCalculated(
        address indexed token,
        uint256 indexed epochId,
        uint256 distributablePool,
        uint256 keeperReward
    );

    event RewardClaimed(
        address indexed token,
        address indexed user,
        uint256 indexed epochId,
        uint256 amount
    );

    event KeeperRewardClaimed(
        address indexed token,
        address indexed keeper,
        uint256 indexed epochId,
        uint256 amount
    );

    event BonusDeposited(
        address indexed token,
        uint256 indexed epochId,
        uint256 amount
    );

    // --- 构造函数 ---
    constructor(address _epochManager, address _usdt) Ownable(msg.sender) {
        epochManager = EpochManager(_epochManager);
        usdt = IERC20(_usdt);
    }

    /// @notice 计算某 epoch 的奖励分配 (结算后调用一次)
    /// @dev 公式:
    ///   loserFees = 赢家对面的手续费总量
    ///   winnerPool = loserFees * FEE_SHARE_RATIO / 10000 + bonusIncentive / 2
    ///   keeperCut = winnerPool * KEEPER_REWARD_BPS / 10000
    ///   distributable = winnerPool - keeperCut
    function calculateRewards(address token, uint256 epochId) external {
        EpochManager.EpochInfo memory epoch = epochManager.getEpoch(token, epochId);

        // 确保 epoch 已正常结算 (非 VOID)
        if (epoch.status != EpochManager.EpochStatus.Settled) revert EpochNotSettled();
        if (rewardsCalculated[token][epochId]) revert RewardsAlreadyCalculated();

        // 计算输家手续费
        uint256 loserFees;
        if (epoch.winnerDirection == EpochManager.Direction.Long) {
            loserFees = epoch.totalShortFees;
        } else {
            loserFees = epoch.totalLongFees;
        }

        // 奖励池 = 输家手续费 * 50% + bonus / 2
        uint256 feeShareRatio = epochManager.FEE_SHARE_RATIO();
        uint256 bpsBase = epochManager.BPS_BASE();
        uint256 keeperBps = epochManager.KEEPER_REWARD_BPS();

        uint256 winnerPool = (loserFees * feeShareRatio) / bpsBase
            + epoch.bonusIncentive / 2;

        // Keeper 奖励
        uint256 keeperCut = (winnerPool * keeperBps) / bpsBase;

        // 可分配池
        uint256 distributable = winnerPool - keeperCut;

        distributablePool[token][epochId] = distributable;
        keeperRewards[token][epochId] = keeperCut;
        rewardsCalculated[token][epochId] = true;

        emit RewardsCalculated(token, epochId, distributable, keeperCut);
    }

    /// @notice 计算用户在某 epoch 的可领取奖励
    /// @dev 如果用户在赢家侧有加权量:
    ///   reward = distributable * userWeightedVolume / totalWeightedVolumeWinner
    function calculateReward(address token, uint256 epochId, address user)
        public view returns (uint256)
    {
        EpochManager.EpochInfo memory epoch = epochManager.getEpoch(token, epochId);

        // VOID 或未结算: 无奖励
        if (epoch.status != EpochManager.EpochStatus.Settled) return 0;
        if (!rewardsCalculated[token][epochId]) return 0;

        EpochManager.Participation memory p = epochManager.getParticipation(token, epochId, user);

        // 判断用户在赢家侧的加权量
        uint256 userWinnerWeight;
        uint256 totalWinnerWeight;

        if (epoch.winnerDirection == EpochManager.Direction.Long) {
            userWinnerWeight = p.weightedVolumeLong;
            totalWinnerWeight = epoch.totalWeightedLong;
        } else {
            userWinnerWeight = p.weightedVolumeShort;
            totalWinnerWeight = epoch.totalWeightedShort;
        }

        // 没有在赢家侧参与
        if (userWinnerWeight == 0 || totalWinnerWeight == 0) return 0;

        // reward = distributable * userWeight / totalWeight
        uint256 distributable = distributablePool[token][epochId];
        uint256 reward = (distributable * userWinnerWeight) / totalWinnerWeight;

        return reward;
    }

    /// @notice 领取单个 epoch 的奖励
    function claim(address token, uint256 epochId) public nonReentrant {
        if (!rewardsCalculated[token][epochId]) revert RewardsNotCalculated();
        if (hasClaimed[token][epochId][msg.sender]) revert AlreadyClaimed();

        uint256 reward = calculateReward(token, epochId, msg.sender);
        if (reward == 0) revert NoReward();

        hasClaimed[token][epochId][msg.sender] = true;

        // 在 EpochManager 中标记已 claim
        epochManager.markClaimed(token, epochId, msg.sender);

        // 转出奖励
        bool success = usdt.transfer(msg.sender, reward);
        if (!success) revert TransferFailed();

        emit RewardClaimed(token, msg.sender, epochId, reward);
    }

    /// @notice 批量领取多个 epoch 的奖励
    function claimMultiple(address token, uint256[] calldata epochIds) external {
        for (uint256 i = 0; i < epochIds.length; i++) {
            // 跳过无奖励或已领取的 epoch
            if (hasClaimed[token][epochIds[i]][msg.sender]) continue;
            if (!rewardsCalculated[token][epochIds[i]]) continue;

            uint256 reward = calculateReward(token, epochIds[i], msg.sender);
            if (reward == 0) continue;

            hasClaimed[token][epochIds[i]][msg.sender] = true;
            epochManager.markClaimed(token, epochIds[i], msg.sender);

            bool success = usdt.transfer(msg.sender, reward);
            if (!success) revert TransferFailed();

            emit RewardClaimed(token, msg.sender, epochIds[i], reward);
        }
    }

    /// @notice Keeper 领取结算奖励
    function claimKeeperReward(address token, uint256 epochId) external nonReentrant {
        if (!rewardsCalculated[token][epochId]) revert RewardsNotCalculated();
        if (keeperClaimed[token][epochId]) revert AlreadyClaimed();

        uint256 reward = keeperRewards[token][epochId];
        if (reward == 0) revert NoReward();

        keeperClaimed[token][epochId] = true;

        bool success = usdt.transfer(msg.sender, reward);
        if (!success) revert TransferFailed();

        emit KeeperRewardClaimed(token, msg.sender, epochId, reward);
    }

    /// @notice 向奖励池注入 bonus USDT (由协议 multisig 调用)
    function addBonus(address token, uint256 epochId, uint256 amount) external onlyOwner {
        bool success = usdt.transferFrom(msg.sender, address(this), amount);
        if (!success) revert TransferFailed();

        // 通知 EpochManager 增加 bonus
        epochManager.addBonus(token, epochId, amount);

        emit BonusDeposited(token, epochId, amount);
    }

    /// @notice 紧急提取 (仅 owner)
    function emergencyWithdraw(uint256 amount) external onlyOwner {
        usdt.transfer(owner(), amount);
    }
}
