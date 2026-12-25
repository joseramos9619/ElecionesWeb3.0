import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, onTestFinished, test, vi } from "vitest";
import App from "../App";
import { VOTANTE, simularWallet } from "../pruebas/wallet";

const HARDHAT = "0x7a69";
const SEPOLIA = "0xaa36a7";
const avisoOtraRed = (nombre) =>
  `MetaMask está en otra red. Esta elección usa la red ${nombre}. Cambia a esa red en MetaMask y pulsa «Reintentar».`;

const pulsar = (nombre) => userEvent.click(screen.getByRole("button", { name: nombre }));
const conectar = () => pulsar("Conectar con MetaMask");
const papeleta = () => screen.findByText(/Emite tu voto/);
const lecturas = (wallet) => wallet.pedidos.filter((metodo) => metodo === "eth_call");

// Muestra la app, sin conectar todavía, a un votante autorizado
function abrirApp({ eleccion, ...opciones } = {}) {
  const wallet = simularWallet({
    cuenta: VOTANTE,
    eleccion: { obtenerCandidatos: [[0, "Ana", 0]], votantesAutorizados: true, ...eleccion },
    ...opciones,
  });
  render(<App />);
  return wallet;
}

// La red se lee al cargar el módulo: hay que importar la app de nuevo
async function importarApp(chainId) {
  vi.stubEnv("VITE_CHAIN_ID", chainId);
  vi.resetModules();
  onTestFinished(() => {
    vi.resetModules();
  });
  return (await import("../App")).default;
}

// Detiene las respuestas de un método de la wallet hasta llamar a la función devuelta
function pausar(wallet, metodo) {
  let soltar;
  wallet.pausas[metodo] = new Promise((resolver) => (soltar = resolver));
  return soltar;
}

describe("configuración de la red", () => {
  test.each([undefined, "", "0", "031337", "abc", "0x7a69", "1.5", " 31337", "31337 ", "9007199254740993"])(
    "con VITE_CHAIN_ID «%s» avisa sin abrir la wallet",
    async (chainId) => {
      const AppMalConfigurada = await importarApp(chainId);
      const wallet = simularWallet();
      render(<AppMalConfigurada />);

      await conectar();

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Falta configurar la elección. Avisa al administrador (VITE_CHAIN_ID vacía o no válida).",
      );
      expect(wallet.pedidos).toEqual([]);
    },
  );

  test.each([
    { chainId: "11155111", nombre: "Sepolia" },
    { chainId: "137", nombre: "137" },
  ])("el aviso de otra red nombra la red $chainId como «$nombre»", async ({ chainId, nombre }) => {
    const AppOtraRed = await importarApp(chainId);
    simularWallet({ chainId: HARDHAT });
    render(<AppOtraRed />);

    await conectar();

    expect(await screen.findByRole("alert")).toHaveTextContent(avisoOtraRed(nombre));
  });
});

describe("red de MetaMask", () => {
  test("en otra red avisa sin leer el contrato y, al volver, «Reintentar» entra", async () => {
    // Sin autorización: si se leyera el contrato, saldría «Sin acceso»
    const wallet = abrirApp({ chainId: SEPOLIA, eleccion: { votantesAutorizados: false } });

    await conectar();

    expect(await screen.findByRole("alert")).toHaveTextContent(avisoOtraRed("Hardhat local"));
    expect(screen.queryByText("Sin acceso")).not.toBeInTheDocument();
    expect(lecturas(wallet)).toEqual([]);

    wallet.eleccion.votantesAutorizados = true;
    wallet.cambiarRed(HARDHAT);
    await pulsar("Reintentar");

    expect(await papeleta()).toBeInTheDocument();
  });

  test("si cambia justo antes de leer, avisa sin esperar datos de la otra red", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = abrirApp();
    // eth_accounts se pide después de la primera comprobación y antes de las lecturas
    const soltar = pausar(wallet, "eth_accounts");
    // Las lecturas no responden: el aviso lo provoca la red fijada en el provider
    pausar(wallet, "eth_call");

    await conectar();
    await vi.waitFor(() => expect(wallet.pedidos).toContain("eth_accounts"));
    wallet.cambiarRed(SEPOLIA);
    soltar();

    expect(await screen.findByRole("alert")).toHaveTextContent(avisoOtraRed("Hardhat local"));
  });

  test("si cambia durante la lectura, no deja entrar", async () => {
    const wallet = abrirApp();
    const soltar = pausar(wallet, "eth_call");

    await conectar();
    // Las cinco lecturas ya están en la wallet
    await vi.waitFor(() => expect(lecturas(wallet)).toHaveLength(5));
    wallet.cambiarRed(SEPOLIA);
    soltar();

    expect(await screen.findByRole("alert")).toHaveTextContent(avisoOtraRed("Hardhat local"));
    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
  });
});
