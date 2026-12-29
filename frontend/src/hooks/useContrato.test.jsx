import { inspect } from "node:util";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ethers } from "ethers";
import { describe, expect, onTestFinished, test, vi } from "vitest";
import App from "../App";
import { CONTRATO_ABI } from "../constants/contrato";
import { ADMIN, VOTANTE, errorWallet, simularWallet } from "../pruebas/wallet";

const abi = new ethers.Interface(CONTRATO_ABI);
const CANDIDATOS = [
  [0, "Ana", 0],
  [1, "Beto", 0],
];
const CANCELADA = "Cancelaste la solicitud en MetaMask.";

const pulsar = (nombre) => userEvent.click(screen.getByRole("button", { name: nombre }));
const conectar = () => pulsar("Conectar con MetaMask");

// Muestra la app, sin conectar todavía, a un votante autorizado con dos candidatos
function abrirApp({ eleccion, ...opciones } = {}) {
  const wallet = simularWallet({
    cuenta: VOTANTE,
    eleccion: { obtenerCandidatos: CANDIDATOS, votantesAutorizados: true, ...eleccion },
    ...opciones,
  });
  render(<App />);
  return wallet;
}

// Silencia la consola y devuelve una función que da, en minúsculas, todo lo que se escribió
function espiarConsola() {
  const espias = ["log", "info", "warn", "error", "debug"].map((metodo) =>
    vi.spyOn(console, metodo).mockImplementation(() => {}),
  );
  // inspect, a diferencia de JSON.stringify, también muestra el mensaje y la traza de un Error
  return () =>
    inspect(
      espias.map((espia) => espia.mock.calls),
      { depth: Infinity, breakLength: Infinity, maxArrayLength: Infinity, maxStringLength: Infinity },
    ).toLowerCase();
}

const WALLET_VOTANTE = VOTANTE.slice(2).toLowerCase();

const papeleta = () => screen.findByText(/Emite tu voto/);
const resultados = () => screen.findByText(/Resultados en vivo/);

// Recorre la papeleta hasta firmar el voto
async function votarPor(nombre) {
  await papeleta();
  await pulsar(new RegExp(nombre));
  await pulsar("Confirmar voto");
  await pulsar("Firmar y emitir");
}

describe("antes de conectar", () => {
  test("sin MetaMask explica cómo instalarlo", async () => {
    render(<App />);
    await conectar();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "No encontramos MetaMask. Instálalo desde metamask.io y recarga la página.",
    );
  });

  test.each(["", "0x123"])(
    "con la dirección del contrato «%s» avisa sin abrir la wallet",
    async (direccion) => {
      // La dirección se lee al cargar el módulo: hay que importar la app de nuevo
      vi.stubEnv("VITE_CONTRACT_ADDRESS", direccion);
      vi.resetModules();
      onTestFinished(() => {
        vi.resetModules();
      });
      const { default: AppSinDireccion } = await import("../App");
      const wallet = simularWallet();
      render(<AppSinDireccion />);

      await conectar();

      expect(screen.getByRole("alert")).toHaveTextContent("Falta configurar la elección.");
      expect(wallet.pedidos).toEqual([]);
    },
  );
});

describe("al conectar", () => {
  test("mientras lee el contrato muestra la carga y no «Sin acceso»", async () => {
    const wallet = abrirApp();
    let soltar;
    wallet.pausas.eth_call = new Promise((resolver) => (soltar = resolver));

    await conectar();

    expect(await screen.findByRole("button", { name: "Cargando la elección..." })).toBeDisabled();
    expect(screen.queryByText("Sin acceso")).not.toBeInTheDocument();

    soltar();
    expect(await papeleta()).toBeInTheDocument();
  });

  test.each([
    {
      caso: "la solicitud cancelada",
      fallos: { wallet_requestPermissions: errorWallet(4001) },
      mensaje: CANCELADA,
    },
    {
      caso: "una solicitud pendiente",
      fallos: { wallet_requestPermissions: errorWallet(-32002) },
      mensaje: "MetaMask tiene una solicitud pendiente. Abre la extensión y respóndela.",
    },
    {
      caso: "una red sin el contrato",
      respuestas: { eth_call: "0x" },
      mensaje: "No encontramos la elección en la red Hardhat local. Avisa al administrador.",
    },
    {
      caso: "el nodo caído",
      fallos: { eth_call: errorWallet(-32603) },
      mensaje: "No pudimos leer la elección. Revisa tu conexión y vuelve a intentarlo.",
    },
  ])("con $caso lo explica y permite reintentar", async ({ fallos, respuestas, mensaje }) => {
    const registrado = espiarConsola();
    const wallet = abrirApp();
    Object.assign(wallet.fallos, fallos);
    Object.assign(wallet.respuestas, respuestas);

    await conectar();

    expect(await screen.findByRole("alert")).toHaveTextContent(mensaje);
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeEnabled();
    expect(registrado()).not.toContain(WALLET_VOTANTE);

    // Resuelto el problema, el mismo botón lleva a la papeleta
    wallet.fallos = {};
    wallet.respuestas = {};
    await pulsar("Reintentar");

    expect(await papeleta()).toBeInTheDocument();
  });

  // La wallet simulada solo da el permiso si se pregunta por la cuenta conectada
  test.each([
    { permiso: "votantesAutorizados", pantalla: "la papeleta", titulo: papeleta },
    { permiso: "yaVoto", pantalla: "los resultados", titulo: resultados },
  ])("consulta $permiso de la wallet conectada y muestra $pantalla", async ({ permiso, titulo }) => {
    abrirApp({
      eleccion: {
        votantesAutorizados: false,
        [permiso]: (direccion) => direccion === VOTANTE,
      },
    });

    await conectar();

    expect(await titulo()).toBeInTheDocument();
  });
});

describe("al votar", () => {
  test("envía el candidato elegido y lleva a los resultados", async () => {
    const wallet = abrirApp({
      alEnviar: ({ eleccion }) => (eleccion.yaVoto = true),
    });
    await conectar();

    await votarPor("Beto");

    expect(await resultados()).toBeInTheDocument();
    expect(screen.getByText(/Tu voto fue registrado/)).toBeInTheDocument();
    expect(wallet.enviadas).toHaveLength(1);
    const enviada = abi.parseTransaction({ data: wallet.enviadas[0].data });
    expect(enviada.name).toBe("emitirVoto");
    expect(enviada.args.toArray()).toEqual([1n]);
  });

  test("no lo da por guardado hasta que se confirma", async () => {
    let confirmar;
    abrirApp({
      alEnviar: ({ eleccion, pausas }) => {
        eleccion.yaVoto = true;
        pausas.eth_getTransactionReceipt = new Promise((resolver) => (confirmar = resolver));
      },
    });
    await conectar();

    await votarPor("Beto");

    // Con la espera se comprueba que la pantalla no avanza sola
    await expect(resultados()).rejects.toThrow();
    expect(screen.getByRole("button", { name: "Procesando en blockchain..." })).toBeDisabled();

    confirmar();
    expect(await resultados()).toBeInTheDocument();
  });

  test("si el contrato lo rechaza, muestra el motivo", async () => {
    espiarConsola();
    const wallet = abrirApp();
    const motivo = "La eleccion ha finalizado";
    wallet.fallos.eth_estimateGas = Object.assign(
      errorWallet(3, `execution reverted: ${motivo}`),
      { data: new ethers.Interface(["error Error(string)"]).encodeErrorResult("Error", [motivo]) },
    );
    await conectar();

    await votarPor("Beto");

    expect(await screen.findByText(new RegExp(motivo))).toBeInTheDocument();
    expect(wallet.enviadas).toEqual([]);
  });

  test("si el voto se guarda pero falla la recarga, pide no repetirlo", async () => {
    espiarConsola();
    abrirApp({
      // A partir del envío, las lecturas del contrato fallan
      alEnviar: ({ fallos }) => (fallos.eth_call = errorWallet(-32603)),
    });
    await conectar();

    await votarPor("Beto");

    expect(await screen.findByText(/La operación se guardó/)).toHaveTextContent(
      "La operación se guardó, pero no pudimos actualizar los datos. No la repitas: recarga la página.",
    );
  });

  test("si se cancela, lo explica y no registra la wallet ni el voto", async () => {
    const registrado = espiarConsola();
    const wallet = abrirApp();
    // ethers añade al error la petición completa, con la wallet y el candidato
    wallet.fallos.eth_sendTransaction = errorWallet(4001);
    await conectar();

    await votarPor("Beto");

    expect(await screen.findByText(CANCELADA)).toBeInTheDocument();
    expect(registrado()).toContain("action_rejected");
    expect(registrado()).not.toContain(WALLET_VOTANTE);
    expect(registrado()).not.toContain(abi.encodeFunctionData("emitirVoto", [1]));
  });
});

describe("si la elección cambia con la pantalla abierta (#15)", () => {
  const MOTIVO = "La eleccion ha finalizado";
  const SIN_VOTO = /no consta ningún voto de esta cuenta/;
  const RECHAZO_MINADO = /El contrato rechazó este envío/;

  const rechazoAlEstimar = (motivo = MOTIVO) =>
    Object.assign(errorWallet(3, `execution reverted: ${motivo}`), {
      data: new ethers.Interface(["error Error(string)"]).encodeErrorResult("Error", [motivo]),
    });

  const lecturas = (wallet) => wallet.pedidos.filter((pedido) => pedido === "eth_call").length;

  // ethers reutiliza durante 250 ms la respuesta a una lectura igual
  const caducarLecturas = () => new Promise((resolver) => setTimeout(resolver, 300));

  async function entrarYCerrar(opciones) {
    espiarConsola();
    const wallet = abrirApp(opciones);
    await conectar();
    await (opciones?.cuenta === ADMIN ? screen.findByText(/Panel Administrativo/) : papeleta());
    await caducarLecturas();
    return wallet;
  }

  test("si el contrato rechaza el voto al estimarlo, muestra los resultados y el motivo", async () => {
    const wallet = await entrarYCerrar();
    wallet.eleccion.urnasCerradas = true;
    wallet.fallos.eth_estimateGas = rechazoAlEstimar();

    await votarPor("Beto");

    expect(await resultados()).toBeInTheDocument();
    expect(screen.getByText(SIN_VOTO)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(MOTIVO))).toBeInTheDocument();
    expect(wallet.enviadas).toEqual([]);
  });

  test("si el voto se revierte al minarse, muestra los resultados y lo explica", async () => {
    const wallet = await entrarYCerrar({
      alEnviar: (simulada) => {
        simulada.eleccion.urnasCerradas = true;
        simulada.estadoRecibo = "0x0";
      },
    });

    await votarPor("Beto");

    expect(await resultados()).toBeInTheDocument();
    expect(screen.getByText(SIN_VOTO)).toBeInTheDocument();
    expect(screen.getByText(RECHAZO_MINADO)).toBeInTheDocument();
    expect(wallet.enviadas).toHaveLength(1);
  });

  test("si además falla la lectura, conserva el motivo y la papeleta sigue utilizable", async () => {
    const wallet = await entrarYCerrar();
    wallet.fallos.eth_estimateGas = rechazoAlEstimar();
    wallet.fallos.eth_call = errorWallet(-32603);
    const antes = lecturas(wallet);

    await votarPor("Beto");

    expect(await screen.findByRole("button", { name: "Firmar y emitir" })).toBeEnabled();
    expect(lecturas(wallet)).toBeGreaterThan(antes);
    expect(screen.getByText(new RegExp(MOTIVO))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ana/ })).toBeEnabled();
  });

  test.each([
    { caso: "una cancelación", codigo: 4001, mensaje: CANCELADA },
    { caso: "un fallo dudoso", codigo: -32603, mensaje: /No pudimos confirmar la operación/ },
  ])("tras $caso no vuelve a leer el contrato", async ({ codigo, mensaje }) => {
    const wallet = await entrarYCerrar();
    wallet.eleccion.urnasCerradas = true;
    wallet.fallos.eth_sendTransaction = errorWallet(codigo);
    const antes = lecturas(wallet);

    await votarPor("Beto");

    expect(await screen.findByText(mensaje)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Firmar y emitir" })).toBeEnabled();
    expect(lecturas(wallet)).toBe(antes);
  });

  test("si ya constaba un voto anterior, no da por bueno el intento rechazado", async () => {
    const wallet = await entrarYCerrar();
    wallet.eleccion.yaVoto = true;
    wallet.fallos.eth_estimateGas = rechazoAlEstimar("Ya emitiste tu voto");

    await votarPor("Beto");

    expect(await resultados()).toBeInTheDocument();
    expect(screen.getByText("Ya emitiste tu voto")).toBeInTheDocument();
    expect(screen.getByText(/Este último intento no se guardó/)).toBeInTheDocument();
    expect(screen.queryByText(/Tu voto fue registrado/)).not.toBeInTheDocument();
  });

  test("si el voto se guardó pero la lectura llega sin él, no dice que no consta", async () => {
    await entrarYCerrar({ alEnviar: (simulada) => (simulada.eleccion.urnasCerradas = true) });

    await votarPor("Beto");

    expect(await resultados()).toBeInTheDocument();
    expect(screen.getByText("¡Voto emitido con éxito!")).toBeInTheDocument();
    expect(screen.queryByText(SIN_VOTO)).not.toBeInTheDocument();
  });

  test("un rechazo también actualiza el panel del administrador", async () => {
    const wallet = await entrarYCerrar({ cuenta: ADMIN });
    wallet.eleccion.urnasCerradas = true;
    wallet.fallos.eth_estimateGas = rechazoAlEstimar();

    await userEvent.type(screen.getByPlaceholderText("Nombre del candidato"), "Carla");
    await pulsar("Agregar");

    expect(await screen.findByText("Urnas cerradas")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Nombre del candidato")).not.toBeInTheDocument();
    expect(screen.getByText(new RegExp(MOTIVO))).toBeInTheDocument();
  });
});
