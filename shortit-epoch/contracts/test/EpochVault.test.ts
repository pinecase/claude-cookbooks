import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("EpochVault", function () {
  let epochManager: any;
  let vault: any;
  let rewardPool: any;
  let mockPool: any;
  let usdt: any;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  const DOGE = "0xbA2aE424d960c26247Dd6c32edC70B295c744C43";

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    // 部署 mock USDT
    const MockERC20 = await ethers.getContractFactory("MockERC20");
    usdt = await MockERC20.deploy("Test USDT", "USDT", 18);
    await usdt.waitForDeployment();

    // 部署 mock pool
    const MockPool = await ethers.getContractFactory("MockPancakeV3Pool");
    mockPool = await MockPool.deploy();
    await mockPool.waitForDeployment();

    // 部署 EpochManager
    const EpochManagerFactory = await ethers.getContractFactory("EpochManager");
    epochManager = await EpochManagerFactory.deploy();
    await epochManager.waitForDeployment();

    // 部署 RewardPool
    const RewardPoolFactory = await ethers.getContractFactory("EpochRewardPool");
    rewardPool = await RewardPoolFactory.deploy(
      await epochManager.getAddress(),
      await usdt.getAddress()
    );
    await rewardPool.waitForDeployment();

    // 部署 Vault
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

    // 添加 token
    await epochManager.addToken(DOGE, await mockPool.getAddress());

    // 给用户铸造 USDT 并 approve
    const mintAmount = ethers.parseEther("100000");
    await usdt.mint(user1.address, mintAmount);
    await usdt.mint(user2.address, mintAmount);
    await usdt.connect(user1).approve(await vault.getAddress(), mintAmount);
    await usdt.connect(user2).approve(await vault.getAddress(), mintAmount);
  });

  describe("参与", function () {
    beforeEach(async function () {
      await epochManager.startEpoch(DOGE);
    });

    it("应该正常参与", async function () {
      const amount = ethers.parseEther("200");
      await vault.connect(user1).participate(DOGE, 0, amount); // Long

      const depositCount = await vault.getUserDepositCount(DOGE, 1, user1.address);
      expect(depositCount).to.equal(1);

      const deposit = await vault.getUserDeposit(DOGE, 1, user1.address, 0);
      expect(deposit.amount).to.equal(amount);
      expect(deposit.direction).to.equal(0); // Long
    });

    it("应该正确扣除 0.3% 手续费", async function () {
      const amount = ethers.parseEther("1000");
      const expectedFee = ethers.parseEther("3"); // 0.3%

      await vault.connect(user1).participate(DOGE, 0, amount);

      const deposit = await vault.getUserDeposit(DOGE, 1, user1.address, 0);
      expect(deposit.fee).to.equal(expectedFee);
      expect(deposit.netAmount).to.equal(amount - expectedFee);
    });

    it("手续费应转入 RewardPool", async function () {
      const amount = ethers.parseEther("1000");
      const expectedFee = ethers.parseEther("3");

      const balBefore = await usdt.balanceOf(await rewardPool.getAddress());
      await vault.connect(user1).participate(DOGE, 0, amount);
      const balAfter = await usdt.balanceOf(await rewardPool.getAddress());

      expect(balAfter - balBefore).to.equal(expectedFee);
    });

    it("低于最低金额应被拒绝", async function () {
      const amount = ethers.parseEther("50"); // < $100
      await expect(
        vault.connect(user1).participate(DOGE, 0, amount)
      ).to.be.revertedWithCustomError(vault, "BelowMinParticipation");
    });

    it("epoch 最后 30 秒应禁止参与", async function () {
      const epoch = await epochManager.getCurrentEpoch(DOGE);
      // 快进到 epoch 结束前 25 秒
      await time.increaseTo(Number(epoch.endTime) - 25);

      const amount = ethers.parseEther("200");
      await expect(
        vault.connect(user1).participate(DOGE, 0, amount)
      ).to.be.revertedWithCustomError(vault, "EntryPeriodClosed");
    });
  });

  describe("Claim", function () {
    it("epoch 未结算时不能 claim", async function () {
      await epochManager.startEpoch(DOGE);
      const amount = ethers.parseEther("200");
      await vault.connect(user1).participate(DOGE, 0, amount);

      await expect(
        vault.connect(user1).claim(DOGE, 1)
      ).to.be.revertedWithCustomError(vault, "EpochNotSettled");
    });

    it("结算后应返还本金 (已扣手续费)", async function () {
      await epochManager.startEpoch(DOGE);
      const amount = ethers.parseEther("1000");
      await vault.connect(user1).participate(DOGE, 0, amount);

      // 快进 + 结算
      const epoch = await epochManager.getCurrentEpoch(DOGE);
      await time.increaseTo(Number(epoch.endTime) + 1);
      await epochManager.settleEpoch(DOGE); // VOID (单边)

      // Claim
      const balBefore = await usdt.balanceOf(user1.address);
      await vault.connect(user1).claim(DOGE, 1);
      const balAfter = await usdt.balanceOf(user1.address);

      const expectedReturn = amount - ethers.parseEther("3"); // 本金 - 手续费
      expect(balAfter - balBefore).to.equal(expectedReturn);
    });

    it("重复 claim 应被拒绝", async function () {
      await epochManager.startEpoch(DOGE);
      const amount = ethers.parseEther("200");
      await vault.connect(user1).participate(DOGE, 0, amount);

      const epoch = await epochManager.getCurrentEpoch(DOGE);
      await time.increaseTo(Number(epoch.endTime) + 1);
      await epochManager.settleEpoch(DOGE);

      await vault.connect(user1).claim(DOGE, 1);
      await expect(
        vault.connect(user1).claim(DOGE, 1)
      ).to.be.revertedWithCustomError(vault, "AlreadyWithdrawn");
    });
  });
});
