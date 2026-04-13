# Shortit Epoch

15-minute Up/Down prediction game built on BSC. Bet on whether a token's price goes up or down, and winners split the losers' fees.

## How It Works

1. Every 15 minutes, a new **Epoch** starts for each supported token
2. Players choose **UP** or **DOWN** and commit USDT
3. Earlier entries get **higher reward weights** (exponential decay curve)
4. At epoch end, the TWAP closing price is compared to the opening price
5. Winners split the losers' trading fees + bonus incentives
6. Losers only lose their trading fee (0.3%) — principal is returned

## Architecture

```
┌──────────┐     ┌──────────┐     ┌────────────┐
│  Next.js │◄───►│ Express  │◄───►│ PostgreSQL │
│ Frontend │     │ Backend  │     │ + Redis    │
└────┬─────┘     └────┬─────┘     └────────────┘
     │                │
     │   wagmi/viem   │   ethers.js
     ▼                ▼
┌─────────────────────────────────────────┐
│            BSC Smart Contracts          │
│  EpochManager ← EpochVault             │
│                → EpochRewardPool        │
│                → PancakeSwap V3 Oracle  │
└─────────────────────────────────────────┘
```

## Quick Start

### Prerequisites

- Node.js >= 18
- PostgreSQL 15+
- Redis 7+
- A BSC Testnet wallet with test BNB and test USDT

### 1. Clone & Install

```bash
git clone https://github.com/shortit/shortit-epoch.git
cd shortit-epoch
npm install
```

### 2. Environment Setup

```bash
cp .env.example .env
# Fill in DATABASE_URL, REDIS_URL, BSC_TESTNET_RPC_URL, KEEPER_PRIVATE_KEY
```

### 3. Deploy Contracts (Testnet)

```bash
cd contracts
npx hardhat compile
npx hardhat run scripts/deploy.ts --network bscTestnet
# Copy deployed addresses to .env
```

### 4. Setup Database

```bash
cd server
npx prisma migrate dev
npx prisma db seed   # Optional: seed test data
```

### 5. Start Backend

```bash
cd server
npm run dev
# API: http://localhost:3001
# WebSocket: ws://localhost:3002
```

### 6. Start Frontend

```bash
cd web
npm run dev
# http://localhost:3000
```

## Smart Contracts

| Contract | Description |
|----------|-------------|
| `EpochManager` | Manages epoch lifecycle, records participations, handles settlement |
| `EpochVault` | Lite Mode entry point — holds USDT, auto-settles |
| `EpochRewardPool` | Calculates and distributes rewards |

### Key Parameters

| Parameter | Value | Description |
|-----------|-------|-------------|
| Epoch Duration | 900s (15min) | Length of each epoch |
| Decay Curve | k=3 exponential | Earlier = higher weight |
| Fee Rate | 0.3% (30 bps) | Trading fee per participation |
| Fee Share Ratio | 50% | % of loser fees going to winners |
| Dead Zone | 10 bps | Price change threshold for draw |
| Settlement TWAP | 300s (5min) | Last 5 min TWAP for closing price |
| Min Participation | $100 USDT | Minimum bet amount |
| Keeper Reward | 0.5% | Settlement caller incentive |

## Project Structure

```
shortit-epoch/
├── contracts/          # Solidity smart contracts (Hardhat)
├── server/             # Express + TypeScript backend
│   ├── services/       # Core business logic
│   ├── routes/         # REST API
│   └── ws/             # WebSocket handlers
├── web/                # Next.js frontend
│   ├── components/     # React components
│   ├── hooks/          # Custom hooks
│   └── stores/         # Zustand state
└── docs/               # Additional documentation
```

## Running Tests

```bash
# Smart contract tests
cd contracts && npx hardhat test

# Backend tests
cd server && npm test

# Frontend tests
cd web && npm test
```

## Responsible Gaming

Shortit Epoch includes built-in responsible gaming features:
- **Daily loss alerts**: Configurable threshold (default $500)
- **Voluntary cooldown**: Users can self-exclude for 1h, 3h, or the rest of the day
- **Losing streak warnings**: Alert after 5 consecutive losses
- **No "chase losses" messaging**: UI never suggests users can "win it back"

## Security Considerations

- Settlement uses 5-minute TWAP to prevent price manipulation
- Exponential decay curve makes last-second sniping unprofitable
- Minimum $100 participation to deter Sybil attacks
- All settlement data published for community verification
- Phase 1 uses off-chain calculation with on-chain claim; Phase 2 moves to fully on-chain

## License

MIT
