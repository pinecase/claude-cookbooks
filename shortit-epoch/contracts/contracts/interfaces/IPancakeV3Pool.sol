// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title PancakeSwap V3 Pool 预言机接口
/// @dev 仅包含 TWAP 读取所需的函数
interface IPancakeV3Pool {
    /// @notice 返回给定时间点的累积 tick 值
    /// @param secondsAgos 从当前时间回溯的秒数数组
    /// @return tickCumulatives 累积 tick 数组
    /// @return secondsPerLiquidityCumulativeX128s 每单位流动性的累积秒数
    function observe(uint32[] calldata secondsAgos)
        external
        view
        returns (
            int56[] memory tickCumulatives,
            uint160[] memory secondsPerLiquidityCumulativeX128s
        );

    /// @notice 当前 pool 的 slot0 数据
    function slot0()
        external
        view
        returns (
            uint160 sqrtPriceX96,
            int24 tick,
            uint16 observationIndex,
            uint16 observationCardinality,
            uint16 observationCardinalityNext,
            uint8 feeProtocol,
            bool unlocked
        );

    /// @notice pool 的 token0
    function token0() external view returns (address);

    /// @notice pool 的 token1
    function token1() external view returns (address);
}
