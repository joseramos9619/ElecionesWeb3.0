import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ethers } from "ethers";
import { describe, expect, test, vi } from "vitest";
import App from "../App";
import { VOTANTE, simularWallet } from "../pruebas/wallet";
import VotarView from "./VotarView";

const OTRO = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const AVISO = "Si no es la tuya, pulsa «Salir» y conecta la tuya.";

const pulsar = (nombre) => userEvent.click(screen.getByRole("button", { name: nombre }));

async function entrar() {
  const wallet = simularWallet({
    cuenta: VOTANTE,
    eleccion: { obtenerCandidatos: [[0, "Ana", 0]], votantesAutorizados: true },
  });
  render(<App />);
  await pulsar("Conectar con MetaMask");
  await screen.findByText(/Emite tu voto/);
  return wallet;
}

// La dirección entera, comparada carácter a carácter (mayúsculas incluidas)
function esperarCuenta(direccion) {
  expect(screen.getByText("Votarás con la cuenta:")).toBeInTheDocument();
  expect(screen.getByText(direccion, { exact: true })).toBeInTheDocument();
  expect(screen.getByText(AVISO)).toBeInTheDocument();
}

// Muestra la vista a un votante que todavía no ha votado
function mostrarVotacion() {
  const candidatos = [{ id: 0, nombre: "Ana", votos: 0 }];
  const estado = { cuenta: "0x" + "a".repeat(40), candidatos, urnasCerradas: false, yaVoto: false };
  render(<VotarView estado={estado} />);
}

test("con las urnas abiertas se puede elegir candidato", async () => {
  mostrarVotacion();

  await userEvent.click(screen.getByRole("button", { name: /Ana/ }));

  expect(screen.getByRole("button", { name: "Confirmar voto" })).toBeInTheDocument();
});

describe("cuenta con la que se va a votar (#24)", () => {
  test("sin candidato elegido no muestra la cuenta", async () => {
    await entrar();

    expect(screen.queryByText("Votarás con la cuenta:")).not.toBeInTheDocument();
    expect(screen.queryByText(VOTANTE)).not.toBeInTheDocument();
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument();
  });

  test("la muestra completa antes de firmar y mientras se procesa, y es la que envía", async () => {
    const wallet = await entrar();
    let soltar;
    wallet.pausas.eth_sendTransaction = new Promise((resolver) => (soltar = resolver));

    await pulsar(/Ana/);
    esperarCuenta(VOTANTE);
    await pulsar("Confirmar voto");
    esperarCuenta(VOTANTE);
    await pulsar("Firmar y emitir");
    expect(screen.getByRole("button", { name: "Procesando en blockchain..." })).toBeDisabled();
    esperarCuenta(VOTANTE);

    soltar();
    await vi.waitFor(() => expect(wallet.enviadas).toHaveLength(1));
    expect(ethers.getAddress(wallet.enviadas[0].from)).toBe(VOTANTE);
  });

  test("tras salir y entrar con otra cuenta muestra la nueva", async () => {
    const wallet = await entrar();
    await pulsar(/Ana/);
    esperarCuenta(VOTANTE);

    await pulsar("Salir");
    wallet.seleccionada = OTRO;
    await userEvent.click(await screen.findByRole("button", { name: "Conectar con MetaMask" }));
    await screen.findByText(/Emite tu voto/);
    await pulsar(/Ana/);

    esperarCuenta(OTRO);
    expect(screen.queryByText(VOTANTE)).not.toBeInTheDocument();
  });
});
