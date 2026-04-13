// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title EpochManager 接口
/// @dev 定义 epoch 生命周期管理的外部接口
interface IEpochManager {
    // --- 枚举 ---
    enum Direction { Long, Short }
    enum EpochStatus { Active, Settling, Settled, Void }

    // --- 结构体 ---
    struct EpochInfo {
        uint256 epochId;
        address token;
        uint256 startTime;
        uint256 endTime;
        uint256 openPrice;
        uint256 closePrice;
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

    // --- 函数 ---
    function startEpoch(address token) external;

    function recordParticipation(
        address token,
        address user,
        Direction direction,
        uint256 amount,
        uint256 fee
    ) external;

    function settleEpoch(address token) external;

    function getParticipation(address token, uint256 epochId, address user)
        external view returns (Participation memory);

    function getCurrentEpoch(address token)
        external view returns (EpochInfo memory);

    function currentEpochId(address token) external view returns (uint256);
}
