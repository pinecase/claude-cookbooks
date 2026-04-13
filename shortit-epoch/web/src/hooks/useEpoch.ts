"use client";

import { useEffect, useCallback } from "react";
import useSWR from "swr";
import { fetchCurrentEpoch } from "../lib/api";
import { getSocket, subscribeToken, unsubscribeToken } from "../lib/socket";
import { useEpochStore } from "../stores/epochStore";
import type { WsEpochStart, WsParticipation, WsSettled, WsTick } from "../lib/socket";

/// 订阅并维护当前 epoch 状态的 hook
export function useEpoch(tokenAddress: string | null) {
  const { setEpoch, clearEpoch, setServerTimeOffset, epochs } = useEpochStore();

  // SWR 轮询获取 epoch 数据
  const { data, error, mutate } = useSWR(
    tokenAddress ? `/epoch/${tokenAddress}` : null,
    () => tokenAddress ? fetchCurrentEpoch(tokenAddress) : null,
    { refreshInterval: 5000 }
  );

  // 更新 store
  useEffect(() => {
    if (data && tokenAddress) {
      setEpoch(tokenAddress, data);
    }
  }, [data, tokenAddress, setEpoch]);

  // WebSocket 订阅
  useEffect(() => {
    if (!tokenAddress) return;

    subscribeToken(tokenAddress);
    const socket = getSocket();

    // 新 epoch 开始
    const handleStart = (evt: WsEpochStart) => {
      if (evt.tokenAddress === tokenAddress) {
        mutate(); // 重新拉取数据
      }
    };

    // 参与数据更新
    const handleParticipation = (evt: WsParticipation) => {
      if (evt.tokenAddress === tokenAddress) {
        setEpoch(tokenAddress, {
          ...epochs[tokenAddress],
          totalWeightedLong: evt.totalWeightedLong,
          totalWeightedShort: evt.totalWeightedShort,
        });
      }
    };

    // epoch 结算
    const handleSettled = (evt: WsSettled) => {
      if (evt.tokenAddress === tokenAddress) {
        mutate();
      }
    };

    // 时间同步
    const handleTick = (evt: WsTick) => {
      if (evt.tokenAddress === tokenAddress) {
        const epoch = epochs[tokenAddress];
        if (epoch) {
          const localRemaining = epoch.endTime - Math.floor(Date.now() / 1000);
          const offset = evt.secondsRemaining - localRemaining;
          if (Math.abs(offset) > 2) {
            setServerTimeOffset(offset);
          }
        }
      }
    };

    socket.on("epoch:start", handleStart);
    socket.on("epoch:participation", handleParticipation);
    socket.on("epoch:settled", handleSettled);
    socket.on("epoch:tick", handleTick);

    return () => {
      unsubscribeToken(tokenAddress);
      socket.off("epoch:start", handleStart);
      socket.off("epoch:participation", handleParticipation);
      socket.off("epoch:settled", handleSettled);
      socket.off("epoch:tick", handleTick);
    };
  }, [tokenAddress]);

  const epoch = tokenAddress ? epochs[tokenAddress] : null;

  // 计算多空比
  const longShortRatio = useCallback(() => {
    if (!epoch) return { longPercent: 50, shortPercent: 50 };
    const longW = parseFloat(epoch.totalWeightedLong || "0");
    const shortW = parseFloat(epoch.totalWeightedShort || "0");
    const total = longW + shortW;
    if (total === 0) return { longPercent: 50, shortPercent: 50 };
    return {
      longPercent: Math.round((longW / total) * 100),
      shortPercent: Math.round((shortW / total) * 100),
    };
  }, [epoch]);

  // 奖励池估算
  const rewardPool = useCallback(() => {
    if (!epoch) return 0;
    const bonus = parseFloat(epoch.bonusIncentive || "0");
    const longFees = parseFloat(epoch.totalWeightedLong || "0") * 0.003; // 近似
    const shortFees = parseFloat(epoch.totalWeightedShort || "0") * 0.003;
    return (longFees + shortFees) * 0.5 + bonus;
  }, [epoch]);

  return {
    epoch,
    timeRemaining: epoch?.timeRemaining || 0,
    ...longShortRatio(),
    rewardPool: rewardPool(),
    isSettling: epoch?.status === "SETTLING",
    isLoading: !data && !error,
    error,
    refresh: mutate,
  };
}
