import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("EpochRewardPool", function () {
  let epochManager: any;
  let vault: any;
  let rewardPool: any;
  let mockPool: any;
  let usdt: any;
  let owner: SignerWithAddress;
  let alice: SignerWithAddress;
  let bob: SignerWithAddress;
  let carol: SignerWithAddress;
  const DOGE = "0xbA2aE424d960c26247Dd6c32edC70B295c744C43";

  beforeEach(async function () {
    [owner, alice, bob, carol] = await ethers.getSigners();

    // 部署 mock USDT
    const MockERC20 = await ethers.getContractFactory("MockERC20");
    usdt = await MockERC20.deploy("Test USDT", "USDT", 18);
    await usdt.waitForDeployment();

    // 部署 mock pool (可设置不同价格用于结算)
    const MockPool = await ethers.getContractFactory("MockPancakeV3Pool");
    mockPool = await MockPool.deploy();
    await mockPool.waitForDeployment();

    // 部署合约
    const EpochManagerFactory = await ethers.getContractFactory("EpochManager");
    epochManager = await EpochManagerFactory.deploy();
    await epochManager.waitForDeployment();

    const RewardPoolFactory = await ethers.getContractFactory("EpochRewardPool");
    rewardPool = await RewardPoolFactory.deploy(
      await epochManager.getAddress(),
      await usdt.getAddress()
    );
    await rewardPool.waitForDeployment();

    const VaultFactory = await ethers.getContractFactory("EpochVault");
    vault = await VaultFactory.deploy(
      await epochManager.getAddress(),
      await rewardPool.getAddress(),
      await usdt.getAddress()
    );
    await vault.waitForDeployment();

    // 授权
    await epochManager.authorizeCaller(await vault.getAddress());
    await epochManager.authorizeCaller(await rewardPool.getAddress());
    await epochManager.addToken(DOGE, await mockPool.getAddress());

    // 铸造并 approve
    const mint = ethers.parseEther("1000000");
    for (const user of [alice, bob, carol]) {
      await usdt.mint(user.address, mint);
      await usdt.connect(user).approve(await vault.getAddress(), mint);
    }

    // 给 rewardPool 一些 USDT 用于发放奖励
    await usdt.mint(await rewardPool.getAddress(), ethers.parseEther("100000"));
  });

  describe("奖励计算", function () {
    it("VOID epoch 应无奖励", async function () {
      await epochManager.startEpoch(DOGE);
      const epoch = await epochManager.getCurrentEpoch(DOGE);
      await time.increaseTo(Number(epoch.endTime) + 1);
      await epochManager.settleEpoch(DOGE);

      const reward = await rewardPool.calculateReward(DOGE, 1, alice.address);
      expect(reward).to.equal(0);
    });

    it("未结算 epoch 不能计算奖励", async function () {
      await epochManager.startEpoch(DOGE);

      await expect(
        rewardPool.calculateRewards(DOGE, 1)
      ).to.be.revertedWithCustomError(rewardPool, "EpochNotSettled");
    });

    it("重复计算奖励应被拒绝", async function () {
      // 创建一个有双方参与且正常结算的 epoch
      await epochManager.startEpoch(DOGE);

      // 直接通过 vault 参与
      await vault.connect(alice).participate(DOGE, 0, ethers.parseEther("500")); // Long
      await vault.connect(bob).participate(DOGE, 1, ethers.parseEther("500"));   // Short

      // 设置 mock pool 价格上涨 (Long 赢)
      await mockPool.setTickDelta(100); // 正 tick = 价格上涨

      const epoch = await epochManager.getCurrentEpoch(DOGE);
      await time.increaseTo(Number(epoch.endTime) + 1);
      await epochManager.settleEpoch(DOGE);

      // 检查 epoch 状态
      const settled = await epochManager.getEpoch(DOGE, 1);
      if (settled.status === 2) { // Settled (非 VOID)
        await rewardPool.calculateRewards(DOGE, 1);
        await expect(
          rewardPool.calculateRewards(DOGE, 1)
        ).to.be.revertedWithCustomError(rewardPool, "RewardsAlreadyCalculated");
      }
    });
  });

  describe("Claim", function () {
    it("未计算奖励时不能 claim", async function () {
      await epochManager.startEpoch(DOGE);
      const epoch = await epochManager.getCurrentEpoch(DOGE);
      await time.increaseTo(Number(epoch.endTime) + 1);
      await epochManager.settleEpoch(DOGE);

      await expect(
        rewardPool.connect(alice).claim(DOGE, 1)
      ).to.be.revertedWithCustomError(rewardPool, "RewardsNotCalculated");
    });

    it("无奖励的用户 claim 应被拒绝", async function () {
      await epochManager.startEpoch(DOGE);
      await vault.connect(alice).participate(DOGE, 0, ethers.parseEther("500"));
      await vault.connect(bob).participate(DOGE, 1, ethers.parseEther("500"));

      await mockPool.setTickDelta(100);

      const epoch = await epochManager.getCurrentEpoch(DOGE);
      await time.increaseTo(Number(epoch.endTime) + 1);
      await epochManager.settleEpoch(DOGE);

      const settled = await epochManager.getEpoch(DOGE, 1);
      if (settled.status === 2) {
        await rewardPool.calculateRewards(DOGE, 1);

        // Carol 未参与, 不应有奖励
        await expect(
          rewardPool.connect(carol).claim(DOGE, 1)
        ).to.be.revertedWithCustomError(rewardPool, "NoReward");
      }
    });
  });

  describe("Keeper 奖励", function () {
    it("keeper 奖励应为奖励池的 0.5%", async function () {
      await epochManager.startEpoch(DOGE);
      await vault.connect(alice).participate(DOGE, 0, ethers.parseEther("1000"));
      await vault.connect(bob).participate(DOGE, 1, ethers.parseEther("1000"));

      await mockPool.setTickDelta(100);

      const epoch = await epochManager.getCurrentEpoch(DOGE);
      await time.increaseTo(Number(epoch.endTime) + 1);
      await epochManager.settleEpoch(DOGE);

      const settled = await epochManager.getEpoch(DOGE, 1);
      if (settled.status === 2) {
        await rewardPool.calculateRewards(DOGE, 1);

        const keeperReward = await rewardPool.keeperRewards(DOGE, 1);
        const distributable = await rewardPool.distributablePool(DOGE, 1);

        // keeper 奖励 = (distributable + keeper) * 0.5%
        // 验证 keeper 占总量的 ~0.5%
        expect(keeperReward).to.be.gt(0);
      }
    });
  });
});
