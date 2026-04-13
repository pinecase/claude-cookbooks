# Shortit Epoch — Architecture

## Overview

Shortit Epoch is a 15-minute epoch-based price prediction protocol on BSC.
See README.md for user-facing documentation. This document covers internal architecture.

## Data Flow

1. **Epoch Creation**: EpochService creates epochs aligned to 15-min intervals
2. **Participation**: Users call EpochVault.participate() → records in EpochManager
3. **Event Tracking**: TradeTracker listens to on-chain events → writes to DB + pushes via WS
4. **Settlement**: KeeperService triggers on-chain settlement after epoch ends
5. **Rewards**: Users call EpochRewardPool.claimMultiple() to collect winnings

## Weight Decay Curve

`w(t) = e^(-3 * t / 900)` — earlier entries get exponentially higher weight.
On-chain uses piecewise linear interpolation with 17 anchor points for gas efficiency.

## Settlement Logic

1. Fetch 5-min TWAP from PancakeSwap V3
2. Compare P1 vs P0: Long wins if P1 > P0, Short wins if P1 < P0
3. Dead zone (10 bps): if |P1-P0|/P0 < 0.1%, epoch is VOID
4. Winner pool = losers' fees * 50% + bonus / 2
5. Each winner's share = pool * (their weighted volume / total winner weighted volume)
