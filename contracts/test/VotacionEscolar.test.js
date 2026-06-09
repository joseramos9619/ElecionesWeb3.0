const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("VotacionEscolar", function () {
  async function deployFixture() {
    const [admin, votante1, votante2, noAutorizado] = await ethers.getSigners();
    const VotacionEscolar = await ethers.getContractFactory("VotacionEscolar");
    const contrato = await VotacionEscolar.deploy();
    return { contrato, admin, votante1, votante2, noAutorizado };
  }

  // --- Deploy ---

  describe("Deploy", function () {
    it("asigna al deployer como admin", async function () {
      const { contrato, admin } = await deployFixture();
      expect(await contrato.admin()).to.equal(admin.address);
    });

    it("inicia con urnas abiertas", async function () {
      const { contrato } = await deployFixture();
      expect(await contrato.urnasCerradas()).to.equal(false);
    });

    it("inicia sin candidatos", async function () {
      const { contrato } = await deployFixture();
      expect(await contrato.totalCandidatos()).to.equal(0);
    });
  });

  // --- registrarCandidato ---

  describe("registrarCandidato", function () {
    it("el admin puede registrar un candidato", async function () {
      const { contrato } = await deployFixture();
      await contrato.registrarCandidato("Ana García");
      expect(await contrato.totalCandidatos()).to.equal(1);
    });

    it("emite el evento CandidatoRegistrado", async function () {
      const { contrato } = await deployFixture();
      await expect(contrato.registrarCandidato("Ana García"))
        .to.emit(contrato, "CandidatoRegistrado")
        .withArgs(0, "Ana García");
    });

    it("guarda el nombre correctamente", async function () {
      const { contrato } = await deployFixture();
      await contrato.registrarCandidato("Ana García");
      const candidatos = await contrato.obtenerCandidatos();
      expect(candidatos[0].nombre).to.equal("Ana García");
      expect(candidatos[0].votos).to.equal(0);
    });

    it("un no-admin no puede registrar candidatos", async function () {
      const { contrato, votante1 } = await deployFixture();
      await expect(
        contrato.connect(votante1).registrarCandidato("Impostor")
      ).to.be.revertedWith("Solo el administrador puede realizar esta accion");
    });

    it("no permite nombre vacío", async function () {
      const { contrato } = await deployFixture();
      await expect(contrato.registrarCandidato("")).to.be.revertedWith(
        "El nombre no puede estar vacio"
      );
    });

    it("no permite agregar candidatos si ya hubo votos", async function () {
      const { contrato, votante1 } = await deployFixture();
      await contrato.registrarCandidato("Ana García");
      await contrato.autorizarVotante(votante1.address);
      await contrato.connect(votante1).emitirVoto(0);

      await expect(contrato.registrarCandidato("Candidato Tardío")).to.be.revertedWith(
        "No se pueden agregar candidatos una vez iniciada la votacion"
      );
    });

    it("no permite registrar candidatos con urnas cerradas", async function () {
      const { contrato } = await deployFixture();
      await contrato.cerrarUrnas();
      await expect(contrato.registrarCandidato("Ana García")).to.be.revertedWith(
        "La eleccion ha finalizado"
      );
    });
  });

  // --- autorizarVotante ---

  describe("autorizarVotante", function () {
    it("el admin puede autorizar un votante", async function () {
      const { contrato, votante1 } = await deployFixture();
      await contrato.autorizarVotante(votante1.address);
      expect(await contrato.votantesAutorizados(votante1.address)).to.equal(true);
    });

    it("emite el evento VotanteAutorizado", async function () {
      const { contrato, votante1 } = await deployFixture();
      await expect(contrato.autorizarVotante(votante1.address))
        .to.emit(contrato, "VotanteAutorizado")
        .withArgs(votante1.address);
    });

    it("un no-admin no puede autorizar votantes", async function () {
      const { contrato, votante1, votante2 } = await deployFixture();
      await expect(
        contrato.connect(votante1).autorizarVotante(votante2.address)
      ).to.be.revertedWith("Solo el administrador puede realizar esta accion");
    });

    it("no permite autorizar la misma dirección dos veces", async function () {
      const { contrato, votante1 } = await deployFixture();
      await contrato.autorizarVotante(votante1.address);
      await expect(contrato.autorizarVotante(votante1.address)).to.be.revertedWith(
        "Votante ya autorizado"
      );
    });

    it("no permite la dirección cero", async function () {
      const { contrato } = await deployFixture();
      await expect(
        contrato.autorizarVotante(ethers.ZeroAddress)
      ).to.be.revertedWith("Direccion invalida");
    });
  });

  // --- emitirVoto ---

  describe("emitirVoto", function () {
    async function fixtureConCandidatos() {
      const base = await deployFixture();
      await base.contrato.registrarCandidato("Ana García");
      await base.contrato.registrarCandidato("Luis Pérez");
      return base;
    }

    it("un votante autorizado puede votar", async function () {
      const { contrato, votante1 } = await fixtureConCandidatos();
      await contrato.autorizarVotante(votante1.address);
      await contrato.connect(votante1).emitirVoto(0);

      const candidatos = await contrato.obtenerCandidatos();
      expect(candidatos[0].votos).to.equal(1);
    });

    it("el voto incrementa solo al candidato correcto", async function () {
      const { contrato, votante1 } = await fixtureConCandidatos();
      await contrato.autorizarVotante(votante1.address);
      await contrato.connect(votante1).emitirVoto(1);

      const candidatos = await contrato.obtenerCandidatos();
      expect(candidatos[0].votos).to.equal(0);
      expect(candidatos[1].votos).to.equal(1);
    });

    it("emite el evento VotoEmitido sin revelar el votante", async function () {
      const { contrato, votante1 } = await fixtureConCandidatos();
      await contrato.autorizarVotante(votante1.address);
      await expect(contrato.connect(votante1).emitirVoto(0))
        .to.emit(contrato, "VotoEmitido")
        .withArgs(0);
    });

    it("un votante NO puede votar dos veces", async function () {
      const { contrato, votante1 } = await fixtureConCandidatos();
      await contrato.autorizarVotante(votante1.address);
      await contrato.connect(votante1).emitirVoto(0);

      await expect(
        contrato.connect(votante1).emitirVoto(0)
      ).to.be.revertedWith("Ya emitiste tu voto");
    });

    it("un votante NO autorizado no puede votar", async function () {
      const { contrato, noAutorizado } = await fixtureConCandidatos();
      await expect(
        contrato.connect(noAutorizado).emitirVoto(0)
      ).to.be.revertedWith("No estas autorizado para votar");
    });

    it("no permite votar por un candidato que no existe", async function () {
      const { contrato, votante1 } = await fixtureConCandidatos();
      await contrato.autorizarVotante(votante1.address);
      await expect(
        contrato.connect(votante1).emitirVoto(99)
      ).to.be.revertedWith("Candidato no existe");
    });

    it("no permite votar con urnas cerradas", async function () {
      const { contrato, votante1 } = await fixtureConCandidatos();
      await contrato.autorizarVotante(votante1.address);
      await contrato.cerrarUrnas();

      await expect(
        contrato.connect(votante1).emitirVoto(0)
      ).to.be.revertedWith("La eleccion ha finalizado");
    });

    it("múltiples votantes acumulan votos correctamente", async function () {
      const { contrato, votante1, votante2 } = await fixtureConCandidatos();
      await contrato.autorizarVotante(votante1.address);
      await contrato.autorizarVotante(votante2.address);
      await contrato.connect(votante1).emitirVoto(0);
      await contrato.connect(votante2).emitirVoto(0);

      const candidatos = await contrato.obtenerCandidatos();
      expect(candidatos[0].votos).to.equal(2);
    });
  });

  // --- cerrarUrnas ---

  describe("cerrarUrnas", function () {
    it("el admin puede cerrar las urnas", async function () {
      const { contrato } = await deployFixture();
      await contrato.cerrarUrnas();
      expect(await contrato.urnasCerradas()).to.equal(true);
    });

    it("emite el evento UrnasCerradas", async function () {
      const { contrato } = await deployFixture();
      await expect(contrato.cerrarUrnas()).to.emit(contrato, "UrnasCerradas");
    });

    it("un no-admin no puede cerrar las urnas", async function () {
      const { contrato, votante1 } = await deployFixture();
      await expect(contrato.connect(votante1).cerrarUrnas()).to.be.revertedWith(
        "Solo el administrador puede realizar esta accion"
      );
    });

    it("no se pueden cerrar las urnas dos veces", async function () {
      const { contrato } = await deployFixture();
      await contrato.cerrarUrnas();
      await expect(contrato.cerrarUrnas()).to.be.revertedWith(
        "Las urnas ya estan cerradas"
      );
    });
  });
});
