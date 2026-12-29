import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import App from "../App";
import { VOTANTE, errorWallet, simularWallet } from "../pruebas/wallet";

const HARDHAT = "0x7a69";
const MAINNET = "0x1";
const SEPOLIA = "0xaa36a7";
const OTRA = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const CUENTA_ANTERIOR =
  "Tu wallet sigue conectada con la cuenta anterior. Desconecta esta web desde la wallet y vuelve a conectar.";
const POR_COMPROBAR =
  "La sesión se cerró con una operación en curso. Puede haberse guardado: quien la envió debe comprobarlo en la actividad de MetaMask antes de repetirla.";
const PEDIR = "wallet_requestPermissions";
const CAMBIAR = "Cambiar a la red Hardhat local";
const OTRA_RED = "MetaMask está en otra red. Esta elección usa la red Hardhat local.";
const CANCELADA = "Cancelaste la solicitud en MetaMask.";
const PENDIENTE = "MetaMask tiene una solicitud pendiente. Abre la extensión y respóndela.";
const CUENTA_SALIO = "Cerramos tu sesión porque la cuenta de MetaMask cambió o se desconectó. Vuelve a conectar.";
const SIN_PERMISO =
  "MetaMask no envió la operación porque esta cuenta no tiene permiso en la red Hardhat local. Pulsa «Salir», conecta de nuevo y vuelve a intentarlo.";

const pulsar = (nombre) => userEvent.click(screen.getByRole("button", { name: nombre }));
const conectar = () => pulsar("Conectar con MetaMask");
const papeleta = () => screen.findByText(/Emite tu voto/);
// La cuenta completa aparece en el título del recorte de la cabecera
const cuentaEnPantalla = (cuenta) => screen.queryByTitle(cuenta.toLowerCase());
const avisos = () => screen.queryAllByRole("alert").map((aviso) => aviso.textContent);
const pedidos = (wallet, metodo) => wallet.pedidos.filter((pedido) => pedido === metodo);
const conCadenas = ({ method, params }) => method === PEDIR && "endowment:permitted-chains" in params[0];

// Muestra la app, sin conectar todavía, a un votante autorizado
function abrirApp({ App: Aplicacion = App, ...opciones } = {}) {
  const wallet = simularWallet({
    cuenta: VOTANTE,
    eleccion: { obtenerCandidatos: [[0, "Ana", 0]], votantesAutorizados: true },
    ...opciones,
  });
  const vista = render(<Aplicacion />);
  return Object.assign(wallet, { cerrarPagina: vista.unmount });
}

// Ejecuta `antes` con cada solicitud a la wallet: puede anotarla, emitir eventos o rechazarla
function interceptar(antes) {
  const pedir = window.ethereum.request;
  window.ethereum.request = async (solicitud) => {
    antes(solicitud);
    return pedir(solicitud);
  };
}

// Como una wallet que no sabe de permisos por red
const sinPermisosPorRed = (codigo) =>
  interceptar((solicitud) => {
    if (conCadenas(solicitud)) throw errorWallet(codigo);
  });

// Recorre la papeleta hasta pedir la firma
async function firmar() {
  await papeleta();
  await pulsar(/Ana/);
  await pulsar("Confirmar voto");
  await pulsar("Firmar y emitir");
}

// Y espera a que el envío llegue a la wallet
async function votar(wallet) {
  await firmar();
  await vi.waitFor(() => expect(wallet.enviadas).toHaveLength(1));
}

// MetaMask está en otra red y no tiene la de la elección
async function conectarSinLaRed() {
  const wallet = abrirApp({ chainId: MAINNET });
  wallet.redes = [MAINNET];
  await conectar();
  await screen.findByRole("alert");
  return wallet;
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("cuenta al conectar (#24)", () => {
  // La web conserva el permiso de una cuenta y en MetaMask está elegida otra
  function abrirConOtraSeleccionada() {
    const wallet = abrirApp();
    wallet.redesPermitidas = [HARDHAT];
    wallet.seleccionada = OTRA;
    return wallet;
  }

  test("«Conectar» entra con la cuenta seleccionada en MetaMask", async () => {
    abrirConOtraSeleccionada();

    await conectar();
    await papeleta();

    expect(screen.getByRole("button", { name: /Ana/ })).toBeEnabled();
    expect(cuentaEnPantalla(OTRA)).toBeInTheDocument();
  });

  test("tras recargar, quien conecta después entra con su cuenta", async () => {
    const wallet = abrirApp();
    await conectar();
    await papeleta();
    expect(cuentaEnPantalla(VOTANTE)).toBeInTheDocument();

    wallet.cerrarPagina();
    wallet.seleccionada = OTRA;
    render(<App />);
    await conectar();
    await papeleta();

    expect(cuentaEnPantalla(OTRA)).toBeInTheDocument();
  });

  test("si no se puede retirar el permiso, igualmente pregunta", async () => {
    const wallet = abrirConOtraSeleccionada();
    wallet.fallos.wallet_revokePermissions = errorWallet(-32601);

    await conectar();
    await papeleta();

    expect(pedidos(wallet, PEDIR)).toHaveLength(1);
    // MetaMask propone la cuenta que conserva el permiso, no la seleccionada
    expect(cuentaEnPantalla(VOTANTE)).toBeInTheDocument();
    expect(cuentaEnPantalla(OTRA)).not.toBeInTheDocument();
  });

  test("si no puede retirar el permiso ni pedir otra cuenta, explica cómo desconectar", async () => {
    const wallet = abrirConOtraSeleccionada();
    wallet.fallos.wallet_revokePermissions = errorWallet(-32601);
    wallet.fallos[PEDIR] = errorWallet(-32601);

    await conectar();

    expect((await screen.findByRole("alert")).textContent).toBe(CUENTA_ANTERIOR);
    expect(wallet.pedidos).not.toContain("eth_requestAccounts");
    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
    expect(console.error).toHaveBeenCalled();

    // La persona desconecta la web desde la wallet y sigue el mensaje
    wallet.redesPermitidas = [];
    await act(() => wallet.emitir("accountsChanged", []));
    await pulsar("Reintentar");
    await papeleta();

    expect(cuentaEnPantalla(OTRA)).toBeInTheDocument();
    expect(avisos()).toEqual([]);
  });

  test.each([
    { caso: "se cancela", codigo: 4001, mensaje: CANCELADA },
    { caso: "queda pendiente", codigo: -32002, mensaje: PENDIENTE },
  ])("si la petición de solo la cuenta $caso, lo explica", async ({ codigo, mensaje }) => {
    const wallet = abrirConOtraSeleccionada();
    wallet.fallos.wallet_revokePermissions = errorWallet(-32601);
    interceptar((solicitud) => {
      if (solicitud.method === PEDIR) throw errorWallet(conCadenas(solicitud) ? -32601 : codigo);
    });

    await conectar();

    expect((await screen.findByRole("alert")).textContent).toBe(mensaje);
    expect(wallet.pedidos).not.toContain("eth_requestAccounts");
  });

  // La retirada responde bien pero no quita nada, y además falla la solicitud con la red
  test("si la retirada no surte efecto, no entra sin preguntar por la cuenta", async () => {
    const wallet = abrirApp({ chainId: MAINNET });
    wallet.redes = [MAINNET];
    wallet.redesPermitidas = [MAINNET];
    wallet.respuestas.wallet_revokePermissions = null;
    const solicitudes = [];
    interceptar((solicitud) => solicitudes.push(solicitud));

    await conectar();
    await screen.findByRole("alert");

    const permisos = solicitudes.filter(({ method }) => method === PEDIR);
    expect(permisos).toHaveLength(2);
    expect(permisos[1].params).toEqual([{ eth_accounts: {} }]);
    expect(wallet.pedidos).not.toContain("eth_requestAccounts");
  });

  test.each([
    { caso: "se cancela", codigo: 4001, mensaje: CANCELADA },
    { caso: "hay una solicitud pendiente", codigo: -32002, mensaje: PENDIENTE },
  ])("si $caso, queda sin permiso y no abre otra ventana", async ({ codigo, mensaje }) => {
    const wallet = abrirConOtraSeleccionada();
    wallet.fallos[PEDIR] = errorWallet(codigo);

    await conectar();

    expect(await screen.findByRole("alert")).toHaveTextContent(mensaje);
    expect(wallet.redesPermitidas).toEqual([]);
    expect(pedidos(wallet, PEDIR)).toHaveLength(1);
    expect(wallet.pedidos).not.toContain("eth_requestAccounts");

    wallet.fallos = {};
    await pulsar("Reintentar");
    await papeleta();
    expect(cuentaEnPantalla(OTRA)).toBeInTheDocument();
  });

  // Retirar el permiso puede cambiar la red que ve la web
  const alRetirarCambiaLaRed = (wallet) =>
    interceptar(({ method }) => method === "wallet_revokePermissions" && wallet.cambiarRed(MAINNET));

  test("los cambios de red de la propia conexión no la interrumpen ni dejan avisos", async () => {
    const wallet = abrirApp();
    alRetirarCambiaLaRed(wallet);
    // Y concederlo la devuelve
    interceptar(({ method }) => method === PEDIR && wallet.cambiarRed(HARDHAT));

    await conectar();
    await papeleta();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("si cancela y la red quedó cambiada, lo explica y el botón de cambiar termina bien", async () => {
    const wallet = abrirApp();
    alRetirarCambiaLaRed(wallet);
    wallet.fallos[PEDIR] = errorWallet(4001);

    await conectar();

    expect(await screen.findByRole("alert")).toHaveTextContent(CANCELADA);
    wallet.fallos = {};
    await pulsar(CAMBIAR);
    await votar(wallet);
  });
});

describe("varias cuentas con permiso (#24)", () => {
  // La wallet concede las dos y pone delante OTRA
  async function conectarConDos() {
    const wallet = abrirApp({ cuenta: OTRA });
    wallet.otras = [VOTANTE];
    await conectar();
    await papeleta();
    return wallet;
  }

  test("entra, muestra y firma con la primera", async () => {
    const wallet = await conectarConDos();

    expect(cuentaEnPantalla(OTRA)).toBeInTheDocument();
    expect(cuentaEnPantalla(VOTANTE)).not.toBeInTheDocument();
    await votar(wallet);
    expect(wallet.enviadas[0].from.toLowerCase()).toBe(OTRA.toLowerCase());
  });

  test("si antes de firmar cambia el orden sin evento, cierra la sesión y no envía", async () => {
    const wallet = await conectarConDos();
    await pulsar(/Ana/);
    await pulsar("Confirmar voto");
    wallet.cuenta = VOTANTE;
    wallet.otras = [OTRA];

    await pulsar("Firmar y emitir");

    await vi.waitFor(() => expect(avisos()).toEqual([CUENTA_SALIO]));
    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
    expect(wallet.pedidos).not.toContain("eth_sendTransaction");
  });
});

describe("permiso por red (#26)", () => {
  test("«Conectar» sin la red en MetaMask pide solo la cuenta y ofrece cambiar", async () => {
    const wallet = await conectarSinLaRed();

    expect(screen.getByRole("alert")).toHaveTextContent(OTRA_RED);
    expect(screen.getByRole("button", { name: CAMBIAR })).toBeEnabled();
    expect(pedidos(wallet, "eth_requestAccounts")).toHaveLength(1);
    expect(wallet.pedidos).not.toContain("wallet_switchEthereumChain");
    expect(wallet.agregadas).toEqual([]);
  });

  test("tras agregar la red desde la app, el voto se envía", async () => {
    const wallet = await conectarSinLaRed();

    await pulsar(CAMBIAR);
    await votar(wallet);

    expect(wallet.agregadas).toHaveLength(1);
    expect(wallet.chainId).toBe(HARDHAT);
  });

  test("si MetaMask ya conocía la red, tras cambiar a ella el voto se envía", async () => {
    const wallet = abrirApp({ chainId: MAINNET });
    await conectar();
    await screen.findByRole("alert");

    await pulsar(CAMBIAR);

    await votar(wallet);
    expect(wallet.agregadas).toEqual([]);
  });

  test("con Sepolia ya activa, entra y el voto se envía", async () => {
    vi.stubEnv("VITE_CHAIN_ID", "11155111");
    vi.resetModules();
    onTestFinished(() => {
      vi.resetModules();
    });
    const { default: AppSepolia } = await import("../App");
    const wallet = abrirApp({ App: AppSepolia, chainId: SEPOLIA });

    await conectar();

    await votar(wallet);
    expect(wallet.chainId).toBe(SEPOLIA);
  });

  test.each([
    { caso: "se cancela", codigo: 4001, mensaje: CANCELADA },
    { caso: "queda pendiente", codigo: -32002, mensaje: PENDIENTE },
  ])("si el permiso tras agregar la red $caso, lo explica y después se puede votar", async ({ codigo, mensaje }) => {
    const wallet = await conectarSinLaRed();
    wallet.fallos[PEDIR] = errorWallet(codigo);

    await pulsar(CAMBIAR);

    await vi.waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(mensaje));
    expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();

    wallet.fallos = {};
    await pulsar("Reintentar");
    await votar(wallet);
  });

  test.each([-32601, -32602])(
    "una wallet que no admite pedir redes (%s) conecta pidiendo solo la cuenta",
    async (codigo) => {
      const wallet = abrirApp();
      sinPermisosPorRed(codigo);

      await conectar();

      await votar(wallet);
      expect(pedidos(wallet, "eth_requestAccounts")).toHaveLength(1);
    },
  );

  test("una wallet que no admite pedir redes no se bloquea al agregar la red", async () => {
    const wallet = await conectarSinLaRed();
    sinPermisosPorRed(-32601);

    await pulsar(CAMBIAR);

    expect(await papeleta()).toBeInTheDocument();
    expect(wallet.agregadas).toHaveLength(1);
  });

  // La cuenta conserva permiso en otra red, pero no en la activa: MetaMask responde 4100
  async function votarSinPermiso() {
    const wallet = abrirApp();
    await conectar();
    await papeleta();
    wallet.redesPermitidas = [MAINNET];
    await firmar();
    await screen.findByText(/MetaMask no envió la operación|No pudimos confirmar/);
    return wallet;
  }

  test("sin permiso en la red, explica que el voto no se envió y qué hacer", async () => {
    const wallet = await votarSinPermiso();

    expect(document.querySelector(".alerta-error").textContent).toBe(`${SIN_PERMISO} ✕`);
    expect(pedidos(wallet, "eth_sendTransaction")).toHaveLength(1);
    expect(wallet.enviadas).toEqual([]);
  });

  test.each([
    { caso: "de cuenta", cambio: (w) => w.cambiarCuenta(OTRA), mensaje: CUENTA_SALIO },
    { caso: "de red", cambio: (w) => w.cambiarRed(MAINNET), mensaje: OTRA_RED },
  ])("tras ese rechazo, un cambio $caso no avisa de una operación por comprobar", async ({ cambio, mensaje }) => {
    const wallet = await votarSinPermiso();

    await act(() => cambio(wallet));

    expect(screen.getAllByRole("alert").map((aviso) => aviso.textContent)).toEqual([mensaje]);
  });

  test("si el 4100 llega después de enviar, no dice que no se envió", async () => {
    const wallet = abrirApp();
    await conectar();
    wallet.fallos.eth_getTransactionReceipt = errorWallet(4100);

    await votar(wallet);

    expect(await screen.findByText(/No pudimos confirmar la operación/)).toBeInTheDocument();
  });

  // Lo que pide el mensaje del 4100
  async function salirYConectar() {
    await pulsar("Salir");
    await vi.waitFor(() => expect(screen.getByRole("button", { name: "Conectar con MetaMask" })).toBeEnabled());
    await conectar();
    await papeleta();
  }

  test("tras ese rechazo, salir y conectar permite votar", async () => {
    const wallet = await votarSinPermiso();

    await salirYConectar();

    expect(avisos()).toEqual([]);
    await votar(wallet);
  });

  test("seguir ese mensaje no borra el aviso de una operación anterior sin confirmar", async () => {
    const wallet = abrirApp();
    await conectar();
    wallet.fallos.eth_getTransactionReceipt = errorWallet(-32603);
    await votar(wallet);
    await screen.findByText(/No pudimos confirmar la operación/);
    wallet.fallos = {};
    wallet.redesPermitidas = [MAINNET];
    await pulsar("Firmar y emitir");
    await screen.findByText(new RegExp("no tiene permiso"));

    await salirYConectar();

    expect(document.querySelector(".alerta-error").textContent).toBe(`${POR_COMPROBAR} ✕`);
    expect(wallet.enviadas).toHaveLength(1);
  });

  test("tras ese rechazo, recargar y conectar permite votar", async () => {
    const wallet = await votarSinPermiso();

    wallet.cerrarPagina();
    render(<App />);
    await conectar();

    await votar(wallet);
  });
});
