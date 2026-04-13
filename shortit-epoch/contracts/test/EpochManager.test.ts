import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { EpochManager } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// 模拟 PancakeSwap V3 Pool, 返回固定 TWAP
const MOCK_POOL_ABI = [
  "function observe(uint32[] calldata secondsAgos) external view returns (int56[] memory tickCumulatives, uint160[] memory secondsPerLiquidityCumulativeX128s)",
  "function setTickCumulative(int56 value) external",
];

describe("EpochManager", function () {
  let epochManager: EpochManager;
  let owner: SignerWithAddress;
  let vault: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  let mockPool: any;
  const DOGE_ADDRESS = "0xbA2aE424d960c26247Dd6c32edC70B295c744C43";
  const EPOCH_DURATION = 900;

  beforeEach(async function () {
    [owner, vault, user1, user2] = await ethers.getSigners();

    // 部署 mock pool
    const MockPool = await ethers.getContractFactory("MockPancakeV3Pool");
    mockPool = await MockPool.deploy();
    await mockPool.waitForDeployment();

    // 部署 EpochManager
    const EpochManagerFactory = await ethers.getContractFactory("EpochManager");
    epochManager = await EpochManagerFactory.deploy();
    await epochManager.waitForDeployment();

    // 添加 token + 授权 vault
    await epochManager.addToken(DOGE_ADDRESS, await mockPool.getAddress());
    await epochManager.authorizeCaller(vault.address);
  });

  describe("Epoch 生命周期", function () {
    it("应该正常创建 epoch", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);

      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      expect(epoch.epochId).to.equal(1);
      expect(epoch.status).to.equal(0); // Active
      expect(epoch.token).to.equal(DOGE_ADDRESS);
    });

    it("应该将 startTime 对齐到 15 分钟整点", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);

      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      const startTime = Number(epoch.startTime);
      expect(startTime % EPOCH_DURATION).to.equal(0);
      expect(Number(epoch.endTime)).to.equal(startTime + EPOCH_DURATION);
    });

    it("活跃 epoch 期间不能创建新 epoch", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);
      await expect(epochManager.startEpoch(DOGE_ADDRESS))
        .to.be.revertedWithCustomError(epochManager, "EpochStillActive");
    });

    it("结算后可以创建新 epoch", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);

      // 快进到 epoch 结束
      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      await time.increaseTo(Number(epoch.endTime) + 1);

      // 结算 (单边参与, 会 VOID)
      await epochManager.settleEpoch(DOGE_ADDRESS);

      // 可以创建新 epoch
      await epochManager.startEpoch(DOGE_ADDRESS);
      const newEpoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      expect(newEpoch.epochId).to.equal(2);
    });
  });

  describe("参与记录", function () {
    beforeEach(async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);
    });

    it("应该正确记录 Long 参与", async function () {
      const amount = ethers.parseEther("200"); // $200
      const fee = ethers.parseEther("0.6");     // 0.3%

      await epochManager.connect(vault).recordParticipation(
        DOGE_ADDRESS, user1.address, 0, amount, fee
      );

      const p = await epochManager.getParticipation(DOGE_ADDRESS, 1, user1.address);
      expect(p.weightedVolumeLong).to.be.gt(0);
      expect(p.feesContributedLong).to.equal(fee);
    });

    it("应该正确记录 Short 参与", async function () {
      const amount = ethers.parseEther("300");
      const fee = ethers.parseEther("0.9");

      await epochManager.connect(vault).recordParticipation(
        DOGE_ADDRESS, user1.address, 1, amount, fee
      );

      const p = await epochManager.getParticipation(DOGE_ADDRESS, 1, user1.address);
      expect(p.weightedVolumeShort).to.be.gt(0);
      expect(p.feesContributedShort).to.equal(fee);
    });

    it("应该支持双侧参与", async function () {
      const amount = ethers.parseEther("200");
      const fee = ethers.parseEther("0.6");

      // 先做多
      await epochManager.connect(vault).recordParticipation(
        DOGE_ADDRESS, user1.address, 0, amount, fee
      );
      // 再做空
      await epochManager.connect(vault).recordParticipation(
        DOGE_ADDRESS, user1.address, 1, amount, fee
      );

      const p = await epochManager.getParticipation(DOGE_ADDRESS, 1, user1.address);
      expect(p.weightedVolumeLong).to.be.gt(0);
      expect(p.weightedVolumeShort).to.be.gt(0);
    });

    it("未授权地址应该被拒绝", async function () {
      const amount = ethers.parseEther("200");
      const fee = ethers.parseEther("0.6");

      await expect(
        epochManager.connect(user1).recordParticipation(
          DOGE_ADDRESS, user1.address, 0, amount, fee
        )
      ).to.be.revertedWithCustomError(epochManager, "NotAuthorized");
    });

    it("低于最低金额应该被拒绝", async function () {
      const amount = ethers.parseEther("50"); // < $100
      const fee = ethers.parseEther("0.15");

      await expect(
        epochManager.connect(vault).recordParticipation(
          DOGE_ADDRESS, user1.address, 0, amount, fee
        )
      ).to.be.revertedWithCustomError(epochManager, "BelowMinParticipation");
    });
  });

  describe("结算", function () {
    it("epoch 未结束时不能结算", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);

      await expect(epochManager.settleEpoch(DOGE_ADDRESS))
        .to.be.revertedWithCustomError(epochManager, "EpochNotEnded");
    });

    it("单边参与应标记为 VOID", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);

      // 只有 Long 方参与
      const amount = ethers.parseEther("200");
      const fee = ethers.parseEther("0.6");
      await epochManager.connect(vault).recordParticipation(
        DOGE_ADDRESS, user1.address, 0, amount, fee
      );

      // 快进
      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      await time.increaseTo(Number(epoch.endTime) + 1);

      await epochManager.settleEpoch(DOGE_ADDRESS);

      const settled = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      expect(settled.status).to.equal(3); // Void
    });

    it("无人参与应标记为 VOID", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);

      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      await time.increaseTo(Number(epoch.endTime) + 1);

      await epochManager.settleEpoch(DOGE_ADDRESS);

      const settled = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      expect(settled.status).to.equal(3); // Void
    });

    it("VOID epoch 的 bonus 应滚入下一轮", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);

      // 添加 bonus
      const bonusAmount = ethers.parseEther("100");
      await epochManager.addBonus(DOGE_ADDRESS, 1, bonusAmount);

      // 快进 + VOID 结算
      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      await time.increaseTo(Number(epoch.endTime) + 1);
      await epochManager.settleEpoch(DOGE_ADDRESS);

      // 创建新 epoch
      await epochManager.startEpoch(DOGE_ADDRESS);
      const newEpoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      expect(newEpoch.bonusIncentive).to.equal(bonusAmount);
    });
  });

  describe("权重计算", function () {
    it("epoch 开始时权重应为 1.0", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);
      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);

      const weight = await epochManager.calcWeight(
        epoch.startTime,
        epoch.startTime
      );
      expect(weight).to.equal(ethers.parseEther("1"));
    });

    it("权重应随时间下降", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);
      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      const start = Number(epoch.startTime);

      const w0 = await epochManager.calcWeight(start, start);
      const w5min = await epochManager.calcWeight(start + 300, start);
      const w10min = await epochManager.calcWeight(start + 600, start);

      // 权重应递减
      expect(w0).to.be.gt(w5min);
      expect(w5min).to.be.gt(w10min);

      // 与 JS 端对比: e^(-3*300/900) = e^(-1) ≈ 0.3679
      // 允许 1% 误差
      const expectedW5 = ethers.parseEther("0.367879441171442");
      const diff = w5min > expectedW5
        ? w5min - expectedW5
        : expectedW5 - w5min;
      const tolerance = expectedW5 / 100n; // 1%
      expect(diff).to.be.lte(tolerance);
    });

    it("epoch 结束后权重应为 0", async function () {
      await epochManager.startEpoch(DOGE_ADDRESS);
      const epoch = await epochManager.getCurrentEpoch(DOGE_ADDRESS);
      const start = Number(epoch.startTime);

      const weight = await epochManager.calcWeight(start + 900, start);
      expect(weight).to.equal(0);
    });
  });

  describe("管理函数", function () {
    it("非 owner 不能添加 token", async function () {
      await expect(
        epochManager.connect(user1).addToken(
          "0x0000000000000000000000000000000000000001",
          "0x0000000000000000000000000000000000000002"
        )
      ).to.be.revertedWithCustomError(epochManager, "OwnableUnauthorizedAccount");
    });

    it("非 owner 不能授权 caller", async function () {
      await expect(
        epochManager.connect(user1).authorizeCaller(user2.address)
      ).to.be.revertedWithCustomError(epochManager, "OwnableUnauthorizedAccount");
    });

    it("未激活 token 不能启动 epoch", async function () {
      await expect(
        epochManager.startEpoch("0x0000000000000000000000000000000000000001")
      ).to.be.revertedWithCustomError(epochManager, "TokenNotActive");
    });
  });
});
