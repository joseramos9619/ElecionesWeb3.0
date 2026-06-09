const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("VotacionEscolar", function () {
  it("debe desplegarse correctamente", async function () {
    const VotacionEscolar = await ethers.getContractFactory("VotacionEscolar");
    const contrato = await VotacionEscolar.deploy();
    expect(await contrato.getAddress()).to.be.a("string");
  });
});
