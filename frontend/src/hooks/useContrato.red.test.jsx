import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, onTestFinished, test, vi } from "vitest";
import App from "../App";
import { VOTANTE, errorWallet, simularWallet } from "../pruebas/wallet";

const HARDHAT = "0x7a69";
const SEPOLIA = "0xaa36a7";
const CAMBIAR = "Cambiar a la red Hardhat local";
const CAMBIO = "wallet_switchEthereumChain";
const ALTA = "wallet_addEthereumChain";
const avisoOtraRed = (nombre) => `MetaMask está en otra red. Esta elección usa la red ${nombre}.`;

const pulsar = (nombre) => userEvent.click(screen.getByRole("button", { name: nombre }));
const conectar = () => pulsar("Conectar con MetaMask");
const papeleta = () => screen.findByText(/Emite tu voto/);
const pedidos = (wallet, metodo) => wallet.pedidos.filter((pedido) => pedido === metodo);
const lecturas = (wallet) => pedidos(wallet, "eth_call");
const botonCambiar = () => screen.getByRole("button", { name: CAMBIAR });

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

// Abre la app en Sepolia cuando la elección está en Hardhat local, y conecta
async function conectarEnOtraRed() {
  const wallet = abrirApp({ chainId: SEPOLIA });
  await conectar();
  await screen.findByRole("alert");
  return wallet;
}

// Guarda los parámetros de cada solicitud. Con `anidar`, el 4902 llega como en el móvil
function espiarSolicitudes({ anidar = false } = {}) {
  const pedir = window.ethereum.request;
  const solicitudes = [];
  window.ethereum.request = async (solicitud) => {
    solicitudes.push(solicitud);
    try {
      return await pedir(solicitud);
    } catch (e) {
      if (!anidar || e.code !== 4902) throw e;
      throw Object.assign(errorWallet(-32603), { data: { originalError: { code: 4902 } } });
    }
  };
  return () => solicitudes.filter(({ method }) => method.startsWith("wallet_"));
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
    expect(screen.getByRole("button")).toHaveAccessibleName(/^Cambiar a la red /);
  });
});

describe("red de MetaMask", () => {
  test("en otra red avisa sin leer el contrato y, si se vuelve a mano, el botón entra", async () => {
    // Sin autorización: si se leyera el contrato, saldría «Sin acceso»
    const wallet = abrirApp({ chainId: SEPOLIA, eleccion: { votantesAutorizados: false } });

    await conectar();

    expect(await screen.findByRole("alert")).toHaveTextContent(avisoOtraRed("Hardhat local"));
    expect(screen.queryByText("Sin acceso")).not.toBeInTheDocument();
    expect(lecturas(wallet)).toEqual([]);

    wallet.eleccion.votantesAutorizados = true;
    wallet.cambiarRed(HARDHAT);
    await pulsar(CAMBIAR);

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

describe("cambiar de red desde la app", () => {
  test("solo lo pide al pulsar el botón, y entonces lleva a la papeleta", async () => {
    const wallet = abrirApp({ chainId: SEPOLIA });
    const cambios = espiarSolicitudes();

    await conectar();

    expect(await screen.findByRole("alert")).toHaveTextContent(avisoOtraRed("Hardhat local"));
    // ethers envía las solicitudes con un temporizador: se deja pasar antes de comprobar
    await act(() => new Promise((resolver) => setTimeout(resolver, 50)));
    expect(botonCambiar()).toBeEnabled();
    expect(cambios()).toEqual([]);

    await pulsar(CAMBIAR);

    expect(await papeleta()).toBeInTheDocument();
    expect(cambios()).toEqual([{ method: CAMBIO, params: [{ chainId: HARDHAT }] }]);
    expect(wallet.agregadas).toEqual([]);
  });

  test.each([
    { forma: "directo", anidar: false },
    { forma: "anidado, como en el móvil", anidar: true },
  ])("si MetaMask no tiene la red (4902 $forma), la agrega y entra", async ({ anidar }) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await conectarEnOtraRed();
    wallet.redes = [SEPOLIA];
    const cambios = espiarSolicitudes({ anidar });

    await pulsar(CAMBIAR);

    expect(await papeleta()).toBeInTheDocument();
    expect(cambios().map(({ method }) => method)).toEqual([CAMBIO, ALTA, CAMBIO]);
    expect(wallet.agregadas).toEqual([
      {
        chainId: HARDHAT,
        chainName: "Hardhat local",
        rpcUrls: ["http://127.0.0.1:8545"],
        nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      },
    ]);
  });

  test("sin datos de la red no la agrega y explica qué pedir", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const AppSepolia = await importarApp("11155111");
    const wallet = simularWallet({ chainId: HARDHAT });
    const cambios = espiarSolicitudes();
    render(<AppSepolia />);
    await conectar();
    await screen.findByRole("alert");

    await pulsar("Cambiar a la red Sepolia");

    await vi.waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Tu MetaMask no tiene la red Sepolia. Pide al administrador los datos para agregarla.",
      ),
    );
    expect(screen.getByRole("button", { name: "Cambiar a la red Sepolia" })).toBeEnabled();
    expect(cambios()).toEqual([{ method: CAMBIO, params: [{ chainId: SEPOLIA }] }]);
    expect(wallet.agregadas).toEqual([]);
  });

  test.each([
    { caso: "se cancela el cambio", metodo: CAMBIO, codigo: 4001, mensaje: "Cancelaste la solicitud en MetaMask." },
    { caso: "se cancela el alta", metodo: ALTA, codigo: 4001, mensaje: "Cancelaste la solicitud en MetaMask." },
    {
      caso: "hay una solicitud pendiente",
      metodo: CAMBIO,
      codigo: -32002,
      mensaje: "MetaMask tiene una solicitud pendiente. Abre la extensión y respóndela.",
    },
    {
      caso: "MetaMask falla",
      metodo: CAMBIO,
      codigo: -32603,
      mensaje: "No pudimos cambiar de red. Cambia a la red Hardhat local desde MetaMask y vuelve a intentarlo.",
    },
  ])("si $caso lo explica y deja repetirlo", async ({ metodo, codigo, mensaje }) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await conectarEnOtraRed();
    if (metodo === ALTA) wallet.redes = [SEPOLIA];
    wallet.fallos[metodo] = errorWallet(codigo);

    await pulsar(CAMBIAR);

    await vi.waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(mensaje));
    expect(botonCambiar()).toBeEnabled();
    expect(lecturas(wallet)).toEqual([]);

    wallet.fallos = {};
    await pulsar(CAMBIAR);

    expect(await papeleta()).toBeInTheDocument();
    expect(screen.queryByText(mensaje)).not.toBeInTheDocument();
  });

  test("si MetaMask responde bien pero sigue en otra red, no entra", async () => {
    const wallet = await conectarEnOtraRed();
    wallet.respuestas[CAMBIO] = null;

    await pulsar(CAMBIAR);

    await vi.waitFor(() => expect(botonCambiar()).toBeEnabled());
    expect(pedidos(wallet, CAMBIO)).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(avisoOtraRed("Hardhat local"));
    expect(lecturas(wallet)).toEqual([]);
  });

  test("si la persona ya la cambió a mano, entra sin pedir el cambio", async () => {
    const wallet = await conectarEnOtraRed();
    wallet.cambiarRed(HARDHAT);

    await pulsar(CAMBIAR);

    expect(await papeleta()).toBeInTheDocument();
    expect(pedidos(wallet, CAMBIO)).toEqual([]);
  });

  test("si tras el cambio falla la lectura, ofrece reintentar y no cambiar de red", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await conectarEnOtraRed();
    wallet.fallos.eth_call = errorWallet(-32603);

    await pulsar(CAMBIAR);

    expect(await screen.findByText(/No pudimos leer la elección/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeEnabled();
  });

  test("mientras espera a MetaMask el botón está desactivado", async () => {
    const wallet = await conectarEnOtraRed();
    const soltar = pausar(wallet, CAMBIO);

    await pulsar(CAMBIAR);

    const boton = screen.getByRole("button", { name: "Esperando a MetaMask..." });
    expect(boton).toBeDisabled();
    await userEvent.click(boton);
    soltar();

    expect(await papeleta()).toBeInTheDocument();
    expect(pedidos(wallet, CAMBIO)).toHaveLength(1);
  });
});
