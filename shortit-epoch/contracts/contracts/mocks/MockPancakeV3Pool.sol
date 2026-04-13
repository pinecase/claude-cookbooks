// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Mock PancakeSwap V3 Pool — 测试用模拟预言机
/// @dev 返回可控的 TWAP 数据, 支持设置价格变动方向
contract MockPancakeV3Pool {
    // 基础 tick 累积值 (对应约 $1 的价格)
    int56 public baseTickCumulative = 0;

    // tick 变化量 (正 = 价格上涨, 负 = 价格下跌, 0 = 不变)
    int56 public tickDelta = 0;

    address public token0 = address(0x1);
    address public token1 = address(0x2);

    /// @notice 设置 tick 变化量, 用于模拟价格涨跌
    function setTickDelta(int56 _delta) external {
        tickDelta = _delta;
    }

    /// @notice 设置基础 tick 累积值
    function setBaseTickCumulative(int56 _base) external {
        baseTickCumulative = _base;
    }

    /// @notice 模拟 observe 函数
    /// @dev 返回两个时间点的 tickCumulative, 差值 / 时间间隔 = 平均 tick
    function observe(uint32[] calldata secondsAgos)
        external
        view
        returns (
            int56[] memory tickCumulatives,
            uint160[] memory secondsPerLiquidityCumulativeX128s
        )
    {
        tickCumulatives = new int56[](secondsAgos.length);
        secondsPerLiquidityCumulativeX128s = new uint160[](secondsAgos.length);

        for (uint256 i = 0; i < secondsAgos.length; i++) {
            // 较早的时间点: 使用 baseTickCumulative
            // 较新的时间点: 使用 baseTickCumulative + tickDelta * 时间
            int56 elapsed = int56(int32(secondsAgos[i]));
            if (secondsAgos[i] == 0) {
                // 当前时间点
                tickCumulatives[i] = baseTickCumulative + tickDelta * 300; // 300s 窗口
            } else {
                // 过去的时间点
                tickCumulatives[i] = baseTickCumulative;
            }
            secondsPerLiquidityCumulativeX128s[i] = 0;
        }
    }

    /// @notice 模拟 slot0
    function slot0()
        external
        pure
        returns (
            uint160 sqrtPriceX96,
            int24 tick,
            uint16 observationIndex,
            uint16 observationCardinality,
            uint16 observationCardinalityNext,
            uint8 feeProtocol,
            bool unlocked
        )
    {
        return (
            79228162514264337593543950336, // sqrt(1) * 2^96
            0,
            0,
            100,
            100,
            0,
            true
        );
    }
}
