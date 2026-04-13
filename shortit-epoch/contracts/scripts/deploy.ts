import { ethers } from "hardhat";

/// 部署脚本: 按顺序部署三个核心合约并设置授权
async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  // USDT 地址 (BSC Mainnet/Testnet)
  const usdtAddress = process.env.USDT_ADDRESS || "0x55d398326f99059fF775485246999027B3197955";

  // --- 1. 部署 EpochManager ---
  console.log("\n1. Deploying EpochManager...");
  const EpochManager = await ethers.getContractFactory("EpochManager");
  const epochManager = await EpochManager.deploy();
  await epochManager.waitForDeployment();
  const epochManagerAddr = await epochManager.getAddress();
  console.log("   EpochManager deployed at:", epochManagerAddr);

  // --- 2. 部署 EpochRewardPool ---
  console.log("\n2. Deploying EpochRewardPool...");
  const EpochRewardPool = await ethers.getContractFactory("EpochRewardPool");
  const rewardPool = await EpochRewardPool.deploy(epochManagerAddr, usdtAddress);
  await rewardPool.waitForDeployment();
  const rewardPoolAddr = await rewardPool.getAddress();
  console.log("   EpochRewardPool deployed at:", rewardPoolAddr);

  // --- 3. 部署 EpochVault ---
  console.log("\n3. Deploying EpochVault...");
  const EpochVault = await ethers.getContractFactory("EpochVault");
  const vault = await EpochVault.deploy(epochManagerAddr, rewardPoolAddr, usdtAddress);
  await vault.waitForDeployment();
  const vaultAddr = await vault.getAddress();
  console.log("   EpochVault deployed at:", vaultAddr);

  // --- 4. 授权 EpochVault 调用 EpochManager.recordParticipation ---
  console.log("\n4. Authorizing EpochVault in EpochManager...");
  await epochManager.authorizeCaller(vaultAddr);
  console.log("   EpochVault authorized");

  // --- 5. 授权 EpochRewardPool 调用 EpochManager.markClaimed ---
  console.log("\n5. Authorizing EpochRewardPool in EpochManager...");
  await epochManager.authorizeCaller(rewardPoolAddr);
  console.log("   EpochRewardPool authorized");

  // --- 输出部署结果 ---
  console.log("\n========================================");
  console.log("Deployment Complete!");
  console.log("========================================");
  console.log(`EPOCH_MANAGER_ADDRESS=${epochManagerAddr}`);
  console.log(`EPOCH_REWARD_POOL_ADDRESS=${rewardPoolAddr}`);
  console.log(`EPOCH_VAULT_ADDRESS=${vaultAddr}`);
  console.log("========================================");
  console.log("\nCopy these addresses to your .env file.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
