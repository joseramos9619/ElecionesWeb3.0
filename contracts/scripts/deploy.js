const hre = require("hardhat");

async function main() {
  const VotacionEscolar = await hre.ethers.getContractFactory("VotacionEscolar");
  const contrato = await VotacionEscolar.deploy();
  await contrato.waitForDeployment();
  console.log("VotacionEscolar desplegado en:", await contrato.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
