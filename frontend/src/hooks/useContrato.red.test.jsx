import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { ethers } from "ethers";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import App from "../App";
import { CONTRATO_ABI } from "../constants/contrato";
import { ADMIN, VOTANTE, errorWallet, simularWallet } from "../pruebas/wallet";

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
    expect(screen.getByRole("button", { name: /^Cambiar a la red / })).toBeEnabled();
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
    const alConectar = ["wallet_revokePermissions", "wallet_requestPermissions"];
    expect(cambios().map(({ method }) => method)).toEqual(alConectar);

    await pulsar(CAMBIAR);

    expect(await papeleta()).toBeInTheDocument();
    expect(cambios().slice(alConectar.length)).toEqual([{ method: CAMBIO, params: [{ chainId: HARDHAT }] }]);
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
    expect(cambios().map(({ method }) => method)).toEqual([CAMBIO, ALTA, CAMBIO, "wallet_requestPermissions"]);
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
    render(<AppSepolia />);
    await conectar();
    await screen.findByRole("alert");
    const cambios = espiarSolicitudes();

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

const INTERRUMPIDA =
  "La sesión se cerró con una operación en curso. Puede haberse guardado: quien la envió debe comprobarlo en la actividad de MetaMask antes de repetirla.";
const RED_CAMBIO = "La red de MetaMask cambió mientras conectábamos. Vuelve a conectar.";
const cambiarRed = (wallet, chainId) => act(() => wallet.cambiarRed(chainId));
const avisos = () => screen.queryAllByRole("alert").map((aviso) => aviso.textContent);
// ethers trabaja con temporizadores: se dejan pasar antes de comprobar que algo NO ocurre
const reposar = () => act(() => new Promise((resolver) => setTimeout(resolver, 100)));

async function entrar(opciones) {
  const wallet = abrirApp(opciones);
  await conectar();
  await screen.findByText(/Emite tu voto|Panel Administrativo/);
  return wallet;
}

// ethers rechaza lo que sigue pendiente al destruir el provider. Sin eso, las respuestas
// llegan bien después de cerrar la sesión y es la app la que debe descartarlas
const RESPUESTAS_TARDIAS = [
  { caso: "rechazadas por ethers", sinDestruir: false },
  { caso: "correctas", sinDestruir: true },
];
function prepararTardias(sinDestruir) {
  vi.spyOn(console, "error").mockImplementation(() => {});
  if (sinDestruir) vi.spyOn(ethers.BrowserProvider.prototype, "destroy").mockImplementation(() => {});
}

async function votar() {
  await pulsar(/Ana/);
  await pulsar("Confirmar voto");
  await pulsar("Firmar y emitir");
}

// Deja en la wallet las próximas peticiones del método; las posteriores responden normal
function retener(wallet, metodo) {
  const soltar = pausar(wallet, metodo);
  return {
    async recibida(veces = 1) {
      await vi.waitFor(() => expect(pedidos(wallet, metodo).length).toBeGreaterThanOrEqual(veces));
      delete wallet.pausas[metodo];
    },
    async soltar() {
      soltar();
      await reposar();
    },
  };
}

describe("cambio de red sin sesión", () => {
  test("sin haber intentado conectar no avisa", async () => {
    const wallet = abrirApp();

    await cambiarRed(wallet, SEPOLIA);

    expect(avisos()).toEqual([]);
    expect(screen.getByRole("button")).toHaveAccessibleName("Conectar con MetaMask");
  });

  test("el aviso desaparece y reaparece con la red", async () => {
    const wallet = await conectarEnOtraRed();

    await cambiarRed(wallet, HARDHAT);
    expect(avisos()).toEqual([]);
    expect(screen.getByRole("button")).toHaveAccessibleName("Conectar con MetaMask");

    await cambiarRed(wallet, SEPOLIA);
    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
    expect(botonCambiar()).toBeEnabled();
    expect(lecturas(wallet)).toEqual([]);
  });

  test("un mensaje del cambio de red que falló no se queda", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await conectarEnOtraRed();
    wallet.fallos[CAMBIO] = errorWallet(-32603);
    await pulsar(CAMBIAR);
    await screen.findByText(/No pudimos cambiar de red/);

    await cambiarRed(wallet, HARDHAT);

    expect(avisos()).toEqual([]);
  });
});

describe("cambio de red mientras conecta", () => {
  test("ida y vuelta durante la lectura: no entra con esos datos", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = abrirApp();
    const lectura = retener(wallet, "eth_call");
    await conectar();
    await lectura.recibida(5);

    await cambiarRed(wallet, SEPOLIA);
    wallet.eleccion.obtenerCandidatos = [[0, "Fantasma", 0]];
    // La wallet vuelve cuando las lecturas ya se respondieron con la otra red
    wallet.eleccion.yaVoto = () => {
      wallet.cambiarRed(HARDHAT);
      return false;
    };
    await lectura.soltar();

    expect(avisos()).toEqual([RED_CAMBIO]);
    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
    expect(screen.getByRole("button")).toHaveAccessibleName("Reintentar");
    expect(screen.getByRole("button")).toBeEnabled();

    wallet.eleccion.obtenerCandidatos = [[0, "Ana", 0]];
    wallet.eleccion.yaVoto = false;
    await pulsar("Reintentar");
    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(screen.queryByText("Fantasma")).not.toBeInTheDocument();
  });

  test("si la otra red no tiene el contrato y vuelve, explica el cambio de red", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = abrirApp();
    const lectura = retener(wallet, "eth_call");
    await conectar();
    await lectura.recibida(5);

    wallet.respuestas.eth_call = "0x";
    await cambiarRed(wallet, SEPOLIA);
    await cambiarRed(wallet, HARDHAT);
    await lectura.soltar();

    expect(avisos()).toEqual([RED_CAMBIO]);
    expect(screen.getByRole("button")).toBeEnabled();
  });

  test("el aviso del cambio propio puede llegar tarde sin interrumpir", async () => {
    const wallet = await conectarEnOtraRed();
    wallet.respuestas[CAMBIO] = null;
    const solicitar = window.ethereum.request;
    window.ethereum.request = async (solicitud) => {
      if (solicitud.method === CAMBIO) wallet.chainId = HARDHAT;
      return solicitar(solicitud);
    };
    const lectura = retener(wallet, "eth_call");
    await pulsar(CAMBIAR);
    await lectura.recibida(5);

    await act(() => wallet.emitir("chainChanged", HARDHAT));
    await lectura.soltar();

    expect(await papeleta()).toBeInTheDocument();
  });
});

describe("cambio de red con la sesión abierta", () => {
  test("cierra la sesión, ofrece volver y la reconexión lee de nuevo", async () => {
    const wallet = await entrar();

    await cambiarRed(wallet, SEPOLIA);

    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
    expect(botonCambiar()).toBeEnabled();

    wallet.eleccion.obtenerCandidatos = [[0, "Beto", 0]];
    await pulsar(CAMBIAR);
    expect(await screen.findByText("Beto")).toBeInTheDocument();
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
    expect(avisos()).toEqual([]);
  });

  test("un chainChanged de la red correcta no borra los errores de la sesión", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    wallet.fallos.eth_sendTransaction = errorWallet(4001);
    await votar();
    await screen.findByText(/Cancelaste/);

    await act(() => wallet.emitir("chainChanged", HARDHAT));

    expect(screen.getByText(/Cancelaste/)).toBeInTheDocument();

    // La operación terminó: al cambiar de red no se avisa de ninguna en curso
    await cambiarRed(wallet, SEPOLIA);
    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
  });

  test.each(RESPUESTAS_TARDIAS)(
    "con la confirmación pendiente avisa, y las respuestas tardías $caso no tocan la sesión nueva",
    async ({ sinDestruir }) => {
      prepararTardias(sinDestruir);
      const wallet = await entrar();
      const recibo = retener(wallet, "eth_getTransactionReceipt");
      await votar();
      await recibo.recibida();

      await cambiarRed(wallet, SEPOLIA);
      expect(avisos()).toEqual([INTERRUMPIDA, avisoOtraRed("Hardhat local")]);

      await cambiarRed(wallet, HARDHAT);
      expect(avisos()).toEqual([INTERRUMPIDA]);

      await conectar();
      await papeleta();
      // Sigue a la vista tras reconectar; se cierra para ver si llega algún otro mensaje
      await userEvent.click(screen.getByText(INTERRUMPIDA, { exact: false }));
      expect(screen.queryByText(INTERRUMPIDA, { exact: false })).not.toBeInTheDocument();
      await recibo.soltar();

      expect(screen.queryByText("✕")).not.toBeInTheDocument();
    },
  );

  test("si al reconectar el voto ya consta, el aviso se retira y no reaparece", async () => {
    const wallet = await entrar();
    const recibo = retener(wallet, "eth_getTransactionReceipt");
    await votar();
    await recibo.recibida();
    await cambiarRed(wallet, SEPOLIA);
    expect(avisos()).toContain(INTERRUMPIDA);

    wallet.eleccion.yaVoto = true;
    await pulsar(CAMBIAR);
    expect(await screen.findByText(/Tu voto fue registrado/)).toBeInTheDocument();

    await cambiarRed(wallet, SEPOLIA);
    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
  });

  test("el mensaje de éxito de la sesión cerrada no reaparece al reconectar", async () => {
    const wallet = await entrar();
    await votar();
    expect(await screen.findByText(/Voto emitido con éxito/)).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByText("Procesando en blockchain...")).not.toBeInTheDocument());

    await cambiarRed(wallet, SEPOLIA);
    await pulsar(CAMBIAR);

    await papeleta();
    expect(screen.queryByText(/Voto emitido con éxito/)).not.toBeInTheDocument();
  });

  test("lo que quedó pendiente no apaga el «Procesando» de una operación nueva", async () => {
    const wallet = await entrar();
    const recibo = retener(wallet, "eth_getTransactionReceipt");
    await votar();
    await recibo.recibida();
    await cambiarRed(wallet, SEPOLIA);
    await cambiarRed(wallet, HARDHAT);
    await conectar();
    await papeleta();
    retener(wallet, "eth_estimateGas");
    await votar();

    await recibo.soltar();

    expect(screen.getByRole("button", { name: "Procesando en blockchain..." })).toBeDisabled();
    // La operación nueva aún no está confirmada: el aviso de la anterior sigue
    expect(screen.getByText(INTERRUMPIDA, { exact: false })).toBeInTheDocument();
  });

  test.each(RESPUESTAS_TARDIAS)(
    "una recarga con respuestas tardías $caso no pisa la sesión nueva ni avisa de una operación confirmada",
    async ({ sinDestruir }) => {
      prepararTardias(sinDestruir);
      const wallet = await entrar();
      const recibo = retener(wallet, "eth_getTransactionReceipt");
      await votar();
      await recibo.recibida();
      const recarga = retener(wallet, "eth_call");
      await recibo.soltar();
      await recarga.recibida(10);

      await cambiarRed(wallet, SEPOLIA);
      await cambiarRed(wallet, HARDHAT);
      await conectar();
      await papeleta();
      wallet.eleccion.obtenerCandidatos = [[0, "Fantasma", 0]];
      await recarga.soltar();

      expect(screen.getByText("Ana")).toBeInTheDocument();
      expect(screen.queryByText("Fantasma")).not.toBeInTheDocument();
      expect(screen.queryByText(INTERRUMPIDA, { exact: false })).not.toBeInTheDocument();
    },
  );

  test("un error tardío no llega a la pantalla", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    const firma = retener(wallet, "eth_sendTransaction");
    await votar();
    await firma.recibida();
    await cambiarRed(wallet, SEPOLIA);
    await cambiarRed(wallet, HARDHAT);
    wallet.fallos.eth_sendTransaction = errorWallet(4001);

    await firma.soltar();

    expect(avisos()).toEqual([INTERRUMPIDA]);
    expect(screen.getByRole("button")).toBeEnabled();
  });

  test("si cambia mientras estima el gas, no llega a pedir la firma", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    const estimacion = retener(wallet, "eth_estimateGas");
    await votar();
    await estimacion.recibida();

    await cambiarRed(wallet, SEPOLIA);
    await estimacion.soltar();

    expect(wallet.pedidos).not.toContain("eth_sendTransaction");
    expect(avisos()).toEqual([INTERRUMPIDA, avisoOtraRed("Hardhat local")]);
  });

  test("si el envío llega con MetaMask ya en otra red, se rechaza y la pantalla no cambia", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    const firma = retener(wallet, "eth_sendTransaction");
    await votar();
    await firma.recibida();

    await cambiarRed(wallet, SEPOLIA);
    await firma.soltar();

    expect(wallet.enviadas).toEqual([]);
    expect(avisos()).toEqual([INTERRUMPIDA, avisoOtraRed("Hardhat local")]);
  });

  test("también cierra la sesión del administrador", async () => {
    const wallet = await entrar({ cuenta: ADMIN });

    await cambiarRed(wallet, SEPOLIA);

    expect(screen.queryByText(/Panel Administrativo/)).not.toBeInTheDocument();
    expect(botonCambiar()).toBeEnabled();
  });
});

const botonProcesando = () => screen.getByRole("button", { name: "Procesando en blockchain..." });
const exito = () => screen.findByText(/Voto emitido con éxito/);
const RECHAZADA =
  "MetaMask no envió la operación porque no está en la red Hardhat local. Cambia a esa red y vuelve a intentarlo.";

describe("antes de enviar", () => {
  test("si la wallet cambió sin avisar, no envía, cierra la sesión y después deja repetir", async () => {
    const wallet = await entrar();
    wallet.chainId = SEPOLIA; // sin chainChanged

    await votar();

    expect(await screen.findByRole("button", { name: CAMBIAR })).toBeEnabled();
    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
    expect(wallet.pedidos).not.toContain("eth_estimateGas");
    expect(wallet.pedidos).not.toContain("eth_sendTransaction");

    await pulsar(CAMBIAR);
    await papeleta();
    await votar();

    expect(await exito()).toBeInTheDocument();
    expect(wallet.enviadas).toHaveLength(1);
  });

  test("mientras comprueba la red no se puede enviar dos veces", async () => {
    const wallet = await entrar();
    const comprobacion = retener(wallet, "eth_chainId");

    await votar();

    expect(botonProcesando()).toBeDisabled();
    await userEvent.click(botonProcesando());
    await comprobacion.soltar();

    expect(await exito()).toBeInTheDocument();
    expect(wallet.enviadas).toHaveLength(1);
  });

  test("si no puede comprobar la red, dice que no se envió nada y deja repetir", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    wallet.fallos.eth_chainId = errorWallet(-32603);

    await votar();

    expect(await screen.findByText(/no se envió nada/)).toBeInTheDocument();
    expect(wallet.pedidos).not.toContain("eth_sendTransaction");

    wallet.fallos = {};
    await pulsar("Firmar y emitir");
    expect(await exito()).toBeInTheDocument();
  });

  test("si cambia mientras comprueba la red, no habla de una operación en curso", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    const comprobacion = retener(wallet, "eth_chainId");
    const anteriores = pedidos(wallet, "eth_chainId").length;
    await votar();
    await comprobacion.recibida(anteriores + 1);

    await cambiarRed(wallet, SEPOLIA);
    await comprobacion.soltar();

    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
    expect(wallet.pedidos).not.toContain("eth_sendTransaction");
  });

  test("si cambia y vuelve mientras comprueba la red, la sesión cerrada no envía", async () => {
    prepararTardias(true);
    const wallet = await entrar();
    const comprobacion = retener(wallet, "eth_chainId");
    const anteriores = pedidos(wallet, "eth_chainId").length;
    await votar();
    await comprobacion.recibida(anteriores + 1);

    await cambiarRed(wallet, SEPOLIA);
    await cambiarRed(wallet, HARDHAT);
    await comprobacion.soltar();

    expect(avisos()).toEqual([]);
    expect(wallet.pedidos).not.toContain("eth_estimateGas");
    expect(wallet.enviadas).toEqual([]);
  });

  test("si no llega a enviar, no borra el aviso de la operación anterior", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    const recibo = retener(wallet, "eth_getTransactionReceipt");
    await votar();
    await recibo.recibida();
    await cambiarRed(wallet, SEPOLIA);
    await cambiarRed(wallet, HARDHAT);
    await conectar();
    await papeleta();
    wallet.chainId = SEPOLIA;

    await votar();

    await screen.findByRole("button", { name: CAMBIAR });
    expect(avisos()).toEqual([INTERRUMPIDA, avisoOtraRed("Hardhat local")]);
    expect(wallet.enviadas).toHaveLength(1);
  });

  test("si MetaMask cambia después de la comprobación, rechaza el envío y lo explica", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    const envio = retener(wallet, "eth_sendTransaction");
    await votar();
    await envio.recibida();

    wallet.chainId = SEPOLIA; // sin chainChanged
    await envio.soltar();

    expect(screen.getByText(RECHAZADA, { exact: false })).toBeInTheDocument();
    expect(wallet.enviadas).toEqual([]);

    wallet.chainId = HARDHAT;
    await pulsar("Firmar y emitir");

    expect(await exito()).toBeInTheDocument();
    expect(wallet.enviadas).toHaveLength(1);
  });
});

describe("chainId de las escrituras", () => {
  const escrituras = new ethers.Interface(CONTRATO_ABI);
  const enviadas = (wallet) =>
    wallet.enviadas.map(({ chainId, data }) => [escrituras.parseTransaction({ data }).name, chainId]);
  const enviar = async (wallet, total) => {
    await vi.waitFor(() => expect(wallet.enviadas).toHaveLength(total));
    await vi.waitFor(() => expect(screen.queryByText("...")).not.toBeInTheDocument());
  };

  test("el administrador registra, autoriza y cierra en la red de la elección", async () => {
    const wallet = await entrar({ cuenta: ADMIN });

    await userEvent.type(screen.getByPlaceholderText("Nombre del candidato"), "Beto");
    await pulsar("Agregar");
    await enviar(wallet, 1);
    await userEvent.type(screen.getByPlaceholderText("0x... dirección del votante"), VOTANTE);
    await pulsar("Autorizar");
    await enviar(wallet, 2);
    await pulsar("Cerrar urnas");
    await pulsar("Sí, cerrar definitivamente");
    await enviar(wallet, 3);

    expect(enviadas(wallet)).toEqual([
      ["registrarCandidato", HARDHAT],
      ["autorizarVotante", HARDHAT],
      ["cerrarUrnas", HARDHAT],
    ]);
  });

  test("el voto sale en la red de la elección", async () => {
    const wallet = await entrar();

    await votar();
    await exito();

    expect(enviadas(wallet)).toEqual([["emitirVoto", HARDHAT]]);
  });
});

const OTRA = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const CUENTA_CAMBIO = "La cuenta de MetaMask cambió mientras conectábamos. Vuelve a conectar.";
const CUENTA_SALIO =
  "Cerramos tu sesión porque la cuenta de MetaMask cambió o se desconectó. Vuelve a conectar.";
const cambiarCuenta = (wallet, cuenta) => act(() => wallet.cambiarCuenta(cuenta));

describe("cambio de cuenta", () => {
  // jsdom no deja espiar location.reload: se sustituye location entera
  let recargar;
  beforeEach(() => {
    recargar = vi.fn();
    vi.stubGlobal("location", { reload: recargar });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    expect(recargar).not.toHaveBeenCalled();
  });

  test("sin haber intentado conectar no hace nada", async () => {
    const wallet = abrirApp();

    await cambiarCuenta(wallet, OTRA);
    await cambiarCuenta(wallet, null);

    expect(avisos()).toEqual([]);
    expect(screen.getByRole("button")).toHaveAccessibleName("Conectar con MetaMask");
  });

  test("tras un intento que no abrió sesión, no añade ni quita avisos", async () => {
    const wallet = await conectarEnOtraRed();

    await cambiarCuenta(wallet, OTRA);

    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
  });

  test.each(["wallet_requestPermissions", "eth_call"])(
    "el primer permiso, emitido durante %s, no interrumpe la conexión",
    async (metodo) => {
      const wallet = abrirApp();
      const peticion = retener(wallet, metodo);
      await conectar();
      await peticion.recibida();

      await cambiarCuenta(wallet, VOTANTE);
      await peticion.soltar();

      expect(await papeleta()).toBeInTheDocument();
      expect(avisos()).toEqual([]);
    },
  );

  test.each([
    { caso: "a otra cuenta", nueva: OTRA },
    { caso: "a ninguna", nueva: null },
  ])("si cambia $caso durante la lectura, no entra con la anterior", async ({ nueva }) => {
    const wallet = abrirApp();
    const lectura = retener(wallet, "eth_call");
    await conectar();
    await lectura.recibida(5);

    await cambiarCuenta(wallet, nueva);
    await lectura.soltar();

    expect(avisos()).toEqual([CUENTA_CAMBIO]);
    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
    expect(screen.getByRole("button")).toHaveAccessibleName("Reintentar");
    expect(screen.getByRole("button")).toBeEnabled();

    wallet.cuenta = OTRA;
    await pulsar("Reintentar");
    expect(await papeleta()).toBeInTheDocument();
  });

  test.each([
    { caso: "igual", cuentas: [VOTANTE] },
    { caso: "en minúsculas", cuentas: [VOTANTE.toLowerCase()] },
    { caso: "en mayúsculas", cuentas: ["0x" + VOTANTE.slice(2).toUpperCase()] },
    { caso: "la primera de varias", cuentas: [VOTANTE, OTRA] },
  ])("en sesión, la misma cuenta escrita $caso no la cierra", async ({ cuentas }) => {
    const wallet = await entrar();

    await act(() => wallet.emitir("accountsChanged", cuentas));

    expect(screen.getByText(/Emite tu voto/)).toBeInTheDocument();
    expect(avisos()).toEqual([]);
  });

  test.each([
    { caso: "con otra cuenta", nueva: OTRA },
    { caso: "sin ninguna cuenta", nueva: null },
  ])("en sesión, $caso la cierra y lo explica", async ({ nueva }) => {
    const wallet = await entrar();

    await cambiarCuenta(wallet, nueva);

    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
    expect(avisos()).toEqual([CUENTA_SALIO]);
    expect(screen.getByRole("button")).toBeEnabled();
  });

  test("la cuenta nueva entra con sus datos y firma ella", async () => {
    // Solo la primera cuenta es la administradora
    const wallet = await entrar({ cuenta: ADMIN, eleccion: { votantesAutorizados: true } });

    await cambiarCuenta(wallet, VOTANTE);
    await pulsar("Reintentar");

    expect(await papeleta()).toBeInTheDocument();
    expect(screen.queryByText(/Panel Administrativo/)).not.toBeInTheDocument();
    expect(avisos()).toEqual([]);

    await votar();
    await screen.findByText("¡Voto emitido con éxito!");
    expect(wallet.enviadas.map(({ from }) => from.toLowerCase())).toEqual([VOTANTE.toLowerCase()]);
  });

  test.each([
    { caso: "a otra cuenta", nueva: OTRA },
    { caso: "a ninguna", nueva: null },
  ])("si cambia $caso sin avisar, no envía con la anterior", async ({ nueva }) => {
    const wallet = await entrar();
    wallet.cuenta = nueva;

    await votar();

    await screen.findByRole("alert");
    expect(avisos()).toEqual([CUENTA_SALIO]);
    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
    expect(wallet.pedidos).not.toContain("eth_sendTransaction");
  });

  test("si cambia mientras comprueba antes de enviar, no envía ni habla de una operación", async () => {
    prepararTardias(true);
    const wallet = await entrar();
    const comprobacion = retener(wallet, "eth_chainId");
    const anteriores = pedidos(wallet, "eth_chainId").length;
    await votar();
    await comprobacion.recibida(anteriores + 1);

    await cambiarCuenta(wallet, OTRA);
    await comprobacion.soltar();

    expect(avisos()).toEqual([CUENTA_SALIO]);
    expect(wallet.enviadas).toEqual([]);
  });

  describe.each(RESPUESTAS_TARDIAS)("con un voto en curso y respuestas $caso", ({ sinDestruir }) => {
    test("cierra con el aviso de la operación y descarta lo pendiente", async () => {
      prepararTardias(sinDestruir);
      const wallet = await entrar();
      const recibo = retener(wallet, "eth_getTransactionReceipt");
      await votar();
      await recibo.recibida();

      await cambiarCuenta(wallet, OTRA);
      expect(avisos()).toEqual([INTERRUMPIDA]);
      await recibo.soltar();

      expect(avisos()).toEqual([INTERRUMPIDA]);
      expect(screen.queryByText("¡Voto emitido con éxito!")).not.toBeInTheDocument();
      expect(screen.getByRole("button")).toBeEnabled();
    });
  });

  // Los resultados no muestran avisos: se comprueba lo que queda al volver a cerrar la sesión
  test.each([
    { caso: "la misma cuenta, que ya votó, retira", nueva: VOTANTE, quedan: [CUENTA_SALIO] },
    { caso: "otra cuenta que ya votó mantiene", nueva: OTRA, quedan: [INTERRUMPIDA, CUENTA_SALIO] },
  ])("al reconectar $caso el aviso", async ({ nueva, quedan }) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    const recibo = retener(wallet, "eth_getTransactionReceipt");
    await votar();
    await recibo.recibida();
    await cambiarCuenta(wallet, null);
    wallet.eleccion.yaVoto = true;
    wallet.cuenta = nueva;

    await conectar();
    await screen.findByText(/Resultados en vivo/);
    await cambiarCuenta(wallet, null);

    expect(avisos()).toEqual(quedan);
  });

  test("no registra la wallet ni el candidato", async () => {
    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    const recibo = retener(wallet, "eth_getTransactionReceipt");
    await votar();
    await recibo.recibida();

    await cambiarCuenta(wallet, OTRA);
    await recibo.soltar();

    const escrito = JSON.stringify(registro.mock.calls).toLowerCase();
    expect(escrito).not.toContain(VOTANTE.slice(2).toLowerCase());
    expect(escrito).not.toContain(OTRA.slice(2).toLowerCase());
  });
});

const SIN_CONFIRMAR = /No pudimos confirmar la operación/;
const avisoALaVista = () => screen.queryByText(INTERRUMPIDA, { exact: false });
const sinOcupar = () =>
  vi.waitFor(() => expect(screen.queryByText("...")).not.toBeInTheDocument());

async function agregar(nombre) {
  await userEvent.clear(screen.getByPlaceholderText("Nombre del candidato"));
  await userEvent.type(screen.getByPlaceholderText("Nombre del candidato"), nombre);
  await pulsar("Agregar");
}

async function volverAEntrar(wallet, cuenta) {
  wallet.cuenta = cuenta;
  await pulsar(/Conectar con MetaMask|Reintentar/);
  await screen.findByText(/Emite tu voto|Panel Administrativo|Resultados en vivo/);
}

// La sesión se cierra con el envío sin confirmar; `salida` es la cuenta a la que se pasa
async function interrumpir(wallet, operar, salida = null) {
  const recibo = retener(wallet, "eth_getTransactionReceipt");
  const antes = pedidos(wallet, "eth_getTransactionReceipt").length;
  await operar();
  await recibo.recibida(antes + 1);
  await cambiarCuenta(wallet, salida);
  await recibo.soltar();
}

const salirDeLaRed = (wallet) => cambiarRed(wallet, SEPOLIA);

const revertidaAlEstimar = () =>
  Object.assign(errorWallet(3, "execution reverted"), {
    data: "0x08c379a0" + ethers.AbiCoder.defaultAbiCoder().encode(["string"], ["Urnas cerradas"]).slice(2),
  });

describe("operaciones por comprobar", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  test("si ethers detecta la otra red antes que el evento, el aviso no se pierde", async () => {
    const wallet = await entrar({ cuenta: ADMIN });
    const consulta = retener(wallet, "eth_getTransactionByHash");
    await agregar("Beto");
    await consulta.recibida();

    wallet.chainId = SEPOLIA; // todavía sin chainChanged
    await consulta.soltar();
    expect(await screen.findByText(SIN_CONFIRMAR, {}, { timeout: 10000 })).toBeInTheDocument();
    await act(() => wallet.emitir("chainChanged", SEPOLIA));

    expect(avisos()).toEqual([INTERRUMPIDA, avisoOtraRed("Hardhat local")]);
  }, 15000);

  test.each([
    { caso: "se cambia de cuenta", cambio: (w) => cambiarCuenta(w, null) },
    { caso: "se cambia de red", cambio: salirDeLaRed },
    {
      caso: "al enviar otra ya estaba en otra red",
      cambio: async (w) => {
        w.chainId = SEPOLIA;
        await agregar("Caro");
        await screen.findByRole("button", { name: CAMBIAR });
      },
    },
  ])("si falla la confirmación y después $caso, avisa", async ({ cambio }) => {
    const wallet = await entrar({ cuenta: ADMIN });
    wallet.fallos.eth_getTransactionReceipt = errorWallet(-32603);
    await agregar("Beto");
    await screen.findByText(SIN_CONFIRMAR);
    expect(avisoALaVista()).not.toBeInTheDocument();

    await cambio(wallet);

    expect(avisos()).toContain(INTERRUMPIDA);
  });

  test("cancelar la siguiente no quita la duda sobre la que no se pudo confirmar", async () => {
    const wallet = await entrar({ cuenta: ADMIN });
    wallet.fallos.eth_getTransactionReceipt = errorWallet(-32603);
    await agregar("Beto");
    await screen.findByText(SIN_CONFIRMAR);
    wallet.fallos = { eth_sendTransaction: errorWallet(4001) };
    await agregar("Caro");
    await screen.findByText(/Cancelaste/);

    await salirDeLaRed(wallet);

    expect(avisos()).toContain(INTERRUMPIDA);
  });

  test("si la siguiente se confirma, la que no se pudo confirmar deja de avisar", async () => {
    const wallet = await entrar({ cuenta: ADMIN });
    wallet.fallos.eth_getTransactionReceipt = errorWallet(-32603);
    await agregar("Beto");
    await screen.findByText(SIN_CONFIRMAR);
    wallet.fallos = {};
    // ethers reutiliza durante 250 ms la respuesta de una petición idéntica
    await act(() => new Promise((resolver) => setTimeout(resolver, 300)));
    await agregar("Caro");
    await screen.findByText(/Candidato "Caro" registrado/);
    await sinOcupar();

    await salirDeLaRed(wallet);

    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
  });

  test.each([
    {
      caso: "se cancela en MetaMask",
      preparar: (w) => (w.fallos.eth_sendTransaction = errorWallet(4001)),
      mensaje: /Cancelaste/,
    },
    {
      caso: "el contrato la rechaza al estimar",
      preparar: (w) => (w.fallos.eth_estimateGas = revertidaAlEstimar()),
      mensaje: /Urnas cerradas ✕/,
    },
    {
      caso: "el nodo la rechaza con el motivo en el mensaje",
      preparar: (w) =>
        (w.fallos.eth_sendTransaction = errorWallet(-32603, "reverted with reason string 'Urnas cerradas'")),
      mensaje: /Urnas cerradas ✕/,
    },
    {
      caso: "se mina revertida",
      preparar: (w) => (w.estadoRecibo = "0x0"),
      mensaje: /El contrato rechazó este envío/,
    },
    {
      caso: "MetaMask la rechaza por el chainId",
      preparar: (w) =>
        (w.fallos.eth_sendTransaction = errorWallet(-32602, "chainId must match the network client")),
      mensaje: /MetaMask no envió la operación/,
    },
  ])("si $caso, al cambiar de red no avisa", async ({ preparar, mensaje }) => {
    const wallet = await entrar({ cuenta: ADMIN });
    preparar(wallet);
    await agregar("Beto");
    expect(await screen.findByRole("button", { name: "Agregar" })).toBeInTheDocument();
    await vi.waitFor(() => expect(document.querySelector(".alerta-error")).toHaveTextContent(mensaje));

    await salirDeLaRed(wallet);

    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
  });

  test("una operación que se cancela no borra el aviso de la anterior", async () => {
    const wallet = await entrar({ cuenta: ADMIN });
    await interrumpir(wallet, () => agregar("Beto"));
    await volverAEntrar(wallet, ADMIN);
    wallet.fallos.eth_sendTransaction = errorWallet(4001);
    await agregar("Caro");

    // Cerrar el mensaje que lo tapa no lo borra
    await userEvent.click(await screen.findByText(/Cancelaste/));
    expect(avisoALaVista()).toBeInTheDocument();

    await userEvent.click(avisoALaVista());
    expect(avisoALaVista()).not.toBeInTheDocument();
  });

  test("se retira cuando se confirma otra operación de la misma cuenta", async () => {
    const wallet = await entrar({ cuenta: ADMIN });
    await interrumpir(wallet, () => agregar("Beto"));
    await volverAEntrar(wallet, ADMIN);

    await agregar("Caro");

    expect(await screen.findByText(/Candidato "Caro" registrado/)).toBeInTheDocument();
    await sinOcupar();
    await salirDeLaRed(wallet);
    expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);
  });

  test("el administrador lo conserva aunque conste su voto", async () => {
    const wallet = await entrar({ cuenta: ADMIN });
    await interrumpir(wallet, () => agregar("Beto"));
    wallet.eleccion.yaVoto = true;

    await volverAEntrar(wallet, ADMIN);

    expect(avisoALaVista()).toBeInTheDocument();
  });

  test("quien llega después no lo ve como propio y en la conexión no sale ninguna wallet", async () => {
    const wallet = await entrar();
    await interrumpir(wallet, votar, OTRA);

    expect(avisos()).toEqual([INTERRUMPIDA]);
    expect(document.body.innerHTML.toLowerCase()).not.toContain(VOTANTE.slice(2, 10).toLowerCase());

    await volverAEntrar(wallet, OTRA);
    await papeleta();
    expect(avisos()).toEqual([]);
  });

  test("con las urnas ya cerradas, quien vuelve ve los resultados y conserva el aviso (#15)", async () => {
    const wallet = await entrar();
    await interrumpir(wallet, votar);
    wallet.eleccion.urnasCerradas = true;

    await volverAEntrar(wallet, VOTANTE);

    expect(screen.getByRole("heading", { name: "Conteo de votos" })).toBeInTheDocument();
    expect(screen.getByText(/no consta ningún voto de esta cuenta/)).toBeInTheDocument();
    expect(avisoALaVista()).toBeInTheDocument();
    await userEvent.click(avisoALaVista());
    expect(avisoALaVista()).not.toBeInTheDocument();
  });

  test("guarda a la vez las de dos cuentas", async () => {
    const wallet = await entrar();
    await interrumpir(wallet, votar, OTRA);
    await volverAEntrar(wallet, OTRA);
    await interrumpir(wallet, votar);

    await volverAEntrar(wallet, VOTANTE);
    expect(avisoALaVista()).toBeInTheDocument();
    await userEvent.click(avisoALaVista());
    expect(avisoALaVista()).not.toBeInTheDocument();

    // La de la otra cuenta sigue pendiente
    await cambiarCuenta(wallet, OTRA);
    expect(avisos()).toContain(INTERRUMPIDA);
    await volverAEntrar(wallet, OTRA);
    expect(avisoALaVista()).toBeInTheDocument();
  });
});

test("si la cuenta cambia tras responder eth_accounts, no entra con la anterior", async () => {
  const wallet = abrirApp();
  const lectura = retener(wallet, "eth_call");
  await conectar();
  await lectura.recibida(5);
  // La respuesta se calcula con la cuenta anterior y se entrega después del cambio
  const pedir = window.ethereum.request;
  let entregar;
  window.ethereum.request = async (solicitud) => {
    const respuesta = await pedir(solicitud);
    if (solicitud.method === "eth_accounts") await new Promise((resolver) => (entregar = resolver));
    return respuesta;
  };
  await lectura.soltar();
  await vi.waitFor(() => expect(entregar).toBeDefined());

  await cambiarCuenta(wallet, OTRA);
  await act(async () => entregar());
  await reposar();

  expect(avisos()).toEqual([CUENTA_CAMBIO]);
  expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
});

test("si MetaMask se inyecta después de montar, escucha sus eventos una sola vez", async () => {
  delete window.ethereum;
  const { unmount } = render(<App />, { wrapper: StrictMode });
  const wallet = simularWallet({ cuenta: VOTANTE, eleccion: { votantesAutorizados: true } });
  const alta = vi.spyOn(window.ethereum, "on");
  const baja = vi.spyOn(window.ethereum, "removeListener");
  const propios = (espia) =>
    espia.mock.calls.filter(([evento]) => ["chainChanged", "accountsChanged"].includes(evento));

  await conectar();
  await papeleta();
  await cambiarCuenta(wallet, OTRA);
  expect(avisos()).toEqual([CUENTA_SALIO]);
  await pulsar("Reintentar");
  await papeleta();
  await salirDeLaRed(wallet);
  expect(avisos()).toEqual([avisoOtraRed("Hardhat local")]);

  // ethers registra los suyos aparte: solo cuentan los dos de la app
  expect(propios(alta).map(([evento]) => evento)).toEqual(["chainChanged", "accountsChanged"]);
  unmount();
  expect(propios(baja)).toEqual(propios(alta));
});

test.each(["chainChanged", "accountsChanged"])(
  "escucha %s una sola vez y deja de hacerlo al desmontar, también en StrictMode",
  (nombre) => {
    simularWallet();
    const alta = vi.spyOn(window.ethereum, "on");
    const baja = vi.spyOn(window.ethereum, "removeListener");
    const de = (espia) => espia.mock.calls.filter(([evento]) => evento === nombre).map(([, f]) => f);

    const { unmount } = render(<App />, { wrapper: StrictMode });
    expect(de(alta).length - de(baja).length).toBe(1);
    unmount();

    expect(de(baja)).toEqual(de(alta));
  },
);
