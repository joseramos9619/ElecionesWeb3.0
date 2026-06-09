import { expect } from "chai";
import hre from "hardhat";

const { ethers } = hre;

describe("VotacionEscolar", function () {
  it("debe desplegarse correctamente", async function () {
    const VotacionEscolar = await ethers.getContractFactory("VotacionEscolar");
    const contrato = await VotacionEscolar.deploy();
    expect(await contrato.getAddress()).to.be.a("string");
  });
});
