import { ethers } from "hardhat";

/// 测试网种子脚本: 添加初始 token 并启动 epoch
async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Seeding with account:", deployer.address);

  // 从环境变量读取已部署的合约地址
  const epochManagerAddr = process.env.EPOCH_MANAGER_ADDRESS;
  if (!epochManagerAddr) {
    throw new Error("EPOCH_MANAGER_ADDRESS not set in environment");
  }

  const epochManager = await ethers.getContractAt("EpochManager", epochManagerAddr);

  // 冷启动 token 列表 (BSC 地址)
  const tokens = [
    {
      symbol: "DOGE",
      address: "0xbA2aE424d960c26247Dd6c32edC70B295c744C43",
      poolAddress: "0x0000000000000000000000000000000000000001", // 占位, 需替换为真实 pool
    },
    {
      symbol: "PEPE",
      address: "0x25d887Ce7a35172C62FeBFD67a1856F20FaEbB00",
      poolAddress: "0x0000000000000000000000000000000000000002",
    },
    {
      symbol: "SHIB",
      address: "0x2859e4544C4bB03966803b044A93563Bd2D0DD4D",
      poolAddress: "0x0000000000000000000000000000000000000003",
    },
  ];

  // 添加 token
  for (const token of tokens) {
    console.log(`Adding ${token.symbol} (${token.address})...`);
    try {
      const tx = await epochManager.addToken(token.address, token.poolAddress);
      await tx.wait();
      console.log(`  ${token.symbol} added successfully`);
    } catch (e: any) {
      console.log(`  ${token.symbol} already added or error:`, e.message);
    }
  }

  console.log("\nSeed complete!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
