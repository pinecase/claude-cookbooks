// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IERC20.sol";
import "./EpochManager.sol";

/// @title EpochVault — Lite Mode 资金托管合约
/// @notice 用户存入 USDT + 选方向, epoch 结算后自动处理资金
/// @dev Phase 1: 不执行真实 swap, 仅做竞猜结算
///      赢家拿回本金 + 奖励, 输家拿回本金 (手续费已扣)
contract EpochVault is Ownable2Step, ReentrancyGuard {
    // --- 结构体 ---
    struct Deposit {
        uint256 amount;         // 原始存入金额
        uint256 fee;            // 扣除的手续费
        uint256 netAmount;      // amount - fee, 用于退还
        EpochManager.Direction direction;
        bool withdrawn;         // 是否已提取
    }

    // --- 协议参数 ---
    uint256 public constant TRADE_FEE_BPS = 30;    // 0.3% 手续费
    uint256 public constant BPS_BASE = 10000;
    uint256 public constant LAST_ENTRY_CUTOFF = 30; // epoch 最后 30 秒禁止参与

    // --- 存储 ---
    EpochManager public epochManager;
    address public rewardPool;
    IERC20 public usdt;

    // token → epochId → user → deposits 数组 (支持同一 epoch 多次参与)
    mapping(address => mapping(uint256 => mapping(address => Deposit[]))) public userDeposits;

    // token → epochId → user → 存入次数
    mapping(address => mapping(uint256 => mapping(address => uint256))) public depositCount;

    // token → epochId → 总手续费收入
    mapping(address => mapping(uint256 => uint256)) public epochFees;

    // --- 自定义错误 ---
    error BelowMinParticipation();
    error EpochNotActive();
    error EpochNotSettled();
    error AlreadyWithdrawn();
    error InsufficientBalance();
    error EntryPeriodClosed();
    error TransferFailed();

    // --- 事件 ---
    event Participated(
        address indexed token,
        address indexed user,
        uint8 direction,
        uint256 amount,
        uint256 fee,
        uint256 weightedVolume,
        uint256 epochId
    );

    event Claimed(
        address indexed token,
        address indexed user,
        uint256 epochId,
        uint256 principal,
        uint256 reward
    );

    event FeesCollected(
        address indexed token,
        uint256 epochId,
        uint256 totalFees
    );

    // --- 构造函数 ---
    constructor(
        address _epochManager,
        address _rewardPool,
        address _usdt
    ) Ownable(msg.sender) {
        epochManager = EpochManager(_epochManager);
        rewardPool = _rewardPool;
        usdt = IERC20(_usdt);
    }

    /// @notice 更新 RewardPool 地址 (部署后设置)
    function setRewardPool(address _rewardPool) external onlyOwner {
        rewardPool = _rewardPool;
    }

    /// @notice Lite Mode 参与 epoch
    /// @param token 标的 token 地址
    /// @param direction UP(Long=0) 或 DOWN(Short=1)
    /// @param amount USDT 金额 (18 decimals)
    function participate(
        address token,
        EpochManager.Direction direction,
        uint256 amount
    ) external nonReentrant {
        // 检查最低参与金额
        if (amount < epochManager.MIN_PARTICIPATION()) revert BelowMinParticipation();

        // 获取当前 epoch 信息
        EpochManager.EpochInfo memory epoch = epochManager.getCurrentEpoch(token);
        if (epoch.status != EpochManager.EpochStatus.Active) revert EpochNotActive();

        // 检查是否在 epoch 最后 30 秒内
        if (block.timestamp >= epoch.endTime - LAST_ENTRY_CUTOFF) revert EntryPeriodClosed();

        // 从用户转入 USDT
        bool success = usdt.transferFrom(msg.sender, address(this), amount);
        if (!success) revert TransferFailed();

        // 计算手续费
        uint256 fee = (amount * TRADE_FEE_BPS) / BPS_BASE;
        uint256 netAmount = amount - fee;

        // 将手续费转入 RewardPool
        if (fee > 0 && rewardPool != address(0)) {
            usdt.transfer(rewardPool, fee);
        }

        // 记录 deposit
        uint256 epochId = epochManager.currentEpochId(token);
        userDeposits[token][epochId][msg.sender].push(Deposit({
            amount: amount,
            fee: fee,
            netAmount: netAmount,
            direction: direction,
            withdrawn: false
        }));
        depositCount[token][epochId][msg.sender]++;
        epochFees[token][epochId] += fee;

        // 通知 EpochManager 记录参与
        epochManager.recordParticipation(token, msg.sender, direction, amount, fee);

        emit Participated(
            token,
            msg.sender,
            uint8(direction),
            amount,
            fee,
            0, // weightedVolume 由 EpochManager 计算
            epochId
        );
    }

    /// @notice epoch 结算后, 用户领取资金
    /// @dev 赢家: 本金(已扣手续费) + 奖励份额
    ///      输家: 本金(已扣手续费)
    ///      平局(VOID): 本金(已扣手续费)
    function claim(address token, uint256 epochId) external nonReentrant {
        EpochManager.EpochInfo memory epoch = epochManager.getEpoch(token, epochId);

        // 确保 epoch 已结算
        if (epoch.status != EpochManager.EpochStatus.Settled &&
            epoch.status != EpochManager.EpochStatus.Void) {
            revert EpochNotSettled();
        }

        Deposit[] storage deposits = userDeposits[token][epochId][msg.sender];
        uint256 totalReturn = 0;

        // 遍历用户在该 epoch 的所有 deposit, 退还本金
        for (uint256 i = 0; i < deposits.length; i++) {
            if (deposits[i].withdrawn) continue;
            deposits[i].withdrawn = true;
            totalReturn += deposits[i].netAmount;
        }

        if (totalReturn == 0) revert AlreadyWithdrawn();

        // 转回本金
        bool success = usdt.transfer(msg.sender, totalReturn);
        if (!success) revert TransferFailed();

        emit Claimed(token, msg.sender, epochId, totalReturn, 0);
    }

    /// @notice 查询用户在某 epoch 的存款数量
    function getUserDepositCount(address token, uint256 epochId, address user)
        external view returns (uint256)
    {
        return depositCount[token][epochId][user];
    }

    /// @notice 查询用户在某 epoch 的指定存款
    function getUserDeposit(address token, uint256 epochId, address user, uint256 index)
        external view returns (Deposit memory)
    {
        return userDeposits[token][epochId][user][index];
    }

    /// @notice 紧急提取 (仅 owner, 用于极端情况)
    function emergencyWithdraw(address _token, uint256 amount) external onlyOwner {
        IERC20(_token).transfer(owner(), amount);
    }
}
