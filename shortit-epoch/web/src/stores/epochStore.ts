import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import type { EpochState, ArenaItem, UserStats } from "../lib/api";

/// 全局状态管理 (zustand + immer)
interface EpochStore {
  // Arena 数据
  arenaTokens: ArenaItem[];
  setArenaTokens: (tokens: ArenaItem[]) => void;

  // 当前选中的 token
  selectedToken: string | null;
  setSelectedToken: (token: string | null) => void;

  // 当前 epoch 状态 (按 token 缓存)
  epochs: Record<string, EpochState>;
  setEpoch: (tokenAddress: string, epoch: EpochState) => void;
  clearEpoch: (tokenAddress: string) => void;

  // 用户选择
  selectedDirection: "LONG" | "SHORT" | null;
  setSelectedDirection: (d: "LONG" | "SHORT" | null) => void;
  inputAmount: string;
  setInputAmount: (amount: string) => void;

  // 用户统计
  userStats: UserStats | null;
  setUserStats: (stats: UserStats | null) => void;

  // 模式 (Lite/Pro)
  mode: "lite" | "pro";
  setMode: (mode: "lite" | "pro") => void;

  // 时间偏移 (与服务器的时间差)
  serverTimeOffset: number;
  setServerTimeOffset: (offset: number) => void;

  // UI 状态
  isParticipating: boolean;
  setIsParticipating: (v: boolean) => void;
  showSettlementResult: boolean;
  setShowSettlementResult: (v: boolean) => void;
  lastSettlementResult: SettlementResultData | null;
  setLastSettlementResult: (r: SettlementResultData | null) => void;

  // 负责任博弈
  showLossAlert: boolean;
  setShowLossAlert: (v: boolean) => void;
  dismissedLossAlert: boolean;
  setDismissedLossAlert: (v: boolean) => void;
}

export interface SettlementResultData {
  tokenAddress: string;
  epochId: number;
  winnerDirection: "LONG" | "SHORT" | "DRAW";
  userReward: number;
  isWinner: boolean;
}

export const useEpochStore = create<EpochStore>()(
  immer((set) => ({
    arenaTokens: [],
    setArenaTokens: (tokens) => set((state) => { state.arenaTokens = tokens; }),

    selectedToken: null,
    setSelectedToken: (token) => set((state) => { state.selectedToken = token; }),

    epochs: {},
    setEpoch: (tokenAddress, epoch) => set((state) => { state.epochs[tokenAddress] = epoch; }),
    clearEpoch: (tokenAddress) => set((state) => { delete state.epochs[tokenAddress]; }),

    selectedDirection: null,
    setSelectedDirection: (d) => set((state) => { state.selectedDirection = d; }),
    inputAmount: "",
    setInputAmount: (amount) => set((state) => { state.inputAmount = amount; }),

    userStats: null,
    setUserStats: (stats) => set((state) => { state.userStats = stats; }),

    mode: "lite",
    setMode: (mode) => set((state) => { state.mode = mode; }),

    serverTimeOffset: 0,
    setServerTimeOffset: (offset) => set((state) => { state.serverTimeOffset = offset; }),

    isParticipating: false,
    setIsParticipating: (v) => set((state) => { state.isParticipating = v; }),
    showSettlementResult: false,
    setShowSettlementResult: (v) => set((state) => { state.showSettlementResult = v; }),
    lastSettlementResult: null,
    setLastSettlementResult: (r) => set((state) => { state.lastSettlementResult = r; }),

    showLossAlert: false,
    setShowLossAlert: (v) => set((state) => { state.showLossAlert = v; }),
    dismissedLossAlert: false,
    setDismissedLossAlert: (v) => set((state) => { state.dismissedLossAlert = v; }),
  }))
);
