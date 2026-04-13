"use client";

import useSWR from "swr";
import { fetchUserStats, fetchClaimable } from "../lib/api";
import { useEpochStore } from "../stores/epochStore";
import { useEffect } from "react";

/// 用户统计数据 hook, 支持 SWR 自动刷新
export function useUserStats(address: string | undefined) {
  const { setUserStats } = useEpochStore();

  const { data: stats, error, isLoading } = useSWR(
    address ? `/user/${address}/stats` : null,
    () => address ? fetchUserStats(address) : null,
    { refreshInterval: 30000 }
  );

  const { data: claimable } = useSWR(
    address ? `/user/${address}/claimable` : null,
    () => address ? fetchClaimable(address) : null,
    { refreshInterval: 30000 }
  );

  // 同步到 store
  useEffect(() => {
    if (stats) {
      setUserStats(stats);
    }
  }, [stats, setUserStats]);

  return {
    stats: stats || null,
    claimable: claimable || null,
    isLoading,
    error,
  };
}
