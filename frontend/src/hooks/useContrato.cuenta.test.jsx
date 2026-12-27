import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import App from "../App";
import { VOTANTE, simularWallet } from "../pruebas/wallet";

const HARDHAT = "0x7a69";
const MAINNET = "0x1";
const OTRA = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";

const pulsar = (nombre) => userEvent.click(screen.getByRole("button", { name: nombre }));
const conectar = () => pulsar("Conectar con MetaMask");
const papeleta = () => screen.findByText(/Emite tu voto/);

// Muestra la app, sin conectar todavía, a un votante autorizado
function abrirApp(opciones) {
  const wallet = simularWallet({
    cuenta: VOTANTE,
    eleccion: { obtenerCandidatos: [[0, "Ana", 0]], votantesAutorizados: true },
    ...opciones,
  });
  render(<App />);
  return wallet;
}

describe("permiso de otra cuenta (#24)", () => {
  // La web conserva el permiso de una cuenta y en MetaMask está elegida otra
  async function conectarConOtraSeleccionada() {
    const wallet = abrirApp();
    wallet.redesPermitidas = [HARDHAT];
    wallet.seleccionada = OTRA;

    await conectar();
    await papeleta();
  }

  // La cuenta completa aparece en el título del recorte de la cabecera
  const cuentaEnPantalla = (cuenta) => screen.queryByTitle(cuenta.toLowerCase());

  test("«Conectar» llega a la papeleta", async () => {
    await conectarConOtraSeleccionada();

    expect(screen.getByRole("button", { name: /Ana/ })).toBeEnabled();
  });

  // Error conocido (#24): hoy entra la cuenta que ya tenía permiso
  test.fails("«Conectar» entra con la cuenta seleccionada en MetaMask (#24)", async () => {
    await conectarConOtraSeleccionada();

    expect(cuentaEnPantalla(OTRA)).toBeInTheDocument();
  });
});

describe("permiso en una red recién agregada (#26)", () => {
  // MetaMask no tiene la red de la elección: se agrega desde la app y se vota
  async function agregarRedYVotar() {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = abrirApp({ chainId: MAINNET });
    wallet.redes = [MAINNET];

    await conectar();
    await screen.findByRole("alert");
    await pulsar("Cambiar a la red Hardhat local");
    await papeleta();
    await pulsar(/Ana/);
    await pulsar("Confirmar voto");
    await pulsar("Firmar y emitir");
    await vi.waitFor(() => expect(wallet.pedidos).toContain("eth_sendTransaction"));
    return wallet;
  }

  test("tras agregar la red, el voto llega a pedirse a la wallet", async () => {
    const wallet = await agregarRedYVotar();

    expect(wallet.agregadas).toHaveLength(1);
    expect(wallet.chainId).toBe(HARDHAT);
  });

  // Error conocido (#26): la cuenta queda sin permiso en la red agregada y MetaMask rechaza el envío
  test.fails("tras agregar la red, el voto se envía (#26)", async () => {
    const wallet = await agregarRedYVotar();

    await vi.waitFor(() => expect(wallet.enviadas).toHaveLength(1));
  });
});
