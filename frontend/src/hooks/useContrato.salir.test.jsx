import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ethers } from "ethers";
import { describe, expect, test, vi } from "vitest";
import App from "../App";
import { ADMIN, VOTANTE, errorWallet, simularWallet } from "../pruebas/wallet";

const SEPOLIA = "0xaa36a7";
const OTRO = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const SIN_CONFIRMAR =
  "Cerramos tu sesión, pero no pudimos confirmar que MetaMask se desconectara de esta web. Compruébalo en MetaMask.";
const POR_COMPROBAR =
  "La sesión se cerró con una operación en curso. Puede haberse guardado: quien la envió debe comprobarlo en la actividad de MetaMask antes de repetirla.";
const RETIRAR = "wallet_revokePermissions";

const pulsar = (nombre) => userEvent.click(screen.getByRole("button", { name: nombre }));
const salir = () => pulsar("Salir");
const avisos = () => screen.queryAllByRole("alert").map((aviso) => aviso.textContent);
const reposar = () => act(() => new Promise((resolver) => setTimeout(resolver, 100)));
const veces = (wallet, metodo) => wallet.pedidos.filter((pedido) => pedido === metodo).length;

async function entrar({ cuenta = VOTANTE, eleccion, pantalla = /Emite tu voto/ } = {}) {
  const wallet = simularWallet({
    cuenta,
    eleccion: { obtenerCandidatos: [[0, "Ana", 3]], votantesAutorizados: true, ...eleccion },
  });
  render(<App />);
  await pulsar("Conectar con MetaMask");
  await screen.findByText(pantalla);
  return wallet;
}

// La pantalla de inicio, sin nada de quien estaba antes
function esperarInicio() {
  expect(screen.getByRole("button")).toHaveAccessibleName("Conectar con MetaMask");
  expect(screen.getByRole("button")).toBeEnabled();
  expect(screen.queryByText(/Ana|0x|votos/)).not.toBeInTheDocument();
  expect(screen.queryByTitle(/0x/)).not.toBeInTheDocument();
}

// Detiene las respuestas de un método hasta llamar a la función devuelta
function pausar(wallet, metodo) {
  let soltar;
  wallet.pausas[metodo] = new Promise((resolver) => (soltar = resolver));
  return async () => {
    soltar();
    await reposar();
  };
}

const PANTALLAS = [
  { nombre: "el panel del administrador", cuenta: ADMIN, pantalla: /Panel Administrativo/ },
  {
    nombre: "los resultados del administrador",
    cuenta: ADMIN,
    pantalla: /Panel Administrativo/,
    despues: () => pulsar("Ver resultados"),
  },
  { nombre: "la papeleta", despues: () => pulsar(/Ana/) },
  { nombre: "los resultados tras votar", eleccion: { yaVoto: true }, pantalla: /Resultados en vivo/ },
  { nombre: "«Sin acceso»", eleccion: { votantesAutorizados: false }, pantalla: "Sin acceso" },
  {
    nombre: "el aviso de otra red",
    despues: async (wallet) => act(() => wallet.cambiarRed(SEPOLIA)),
  },
];

describe("salir (#24)", () => {
  test.each(PANTALLAS)("desde $nombre retira el permiso y vuelve al inicio", async ({ despues, ...opciones }) => {
    const wallet = await entrar(opciones);
    await despues?.(wallet);
    const retiradas = veces(wallet, RETIRAR);

    await salir();
    await reposar();

    expect(veces(wallet, RETIRAR)).toBe(retiradas + 1);
    expect(wallet.redesPermitidas).toEqual([]);
    esperarInicio();
    expect(avisos()).toEqual([]);
  });

  test("después entra quien conecta y el voto sale de su cuenta", async () => {
    const wallet = await entrar();
    await salir();
    await reposar();
    wallet.seleccionada = OTRO;

    await pulsar("Conectar con MetaMask");
    expect(await screen.findByTitle(OTRO.toLowerCase())).toBeInTheDocument();
    await pulsar(/Ana/);
    await pulsar("Confirmar voto");
    await pulsar("Firmar y emitir");

    await vi.waitFor(() => expect(wallet.enviadas).toHaveLength(1));
    expect(wallet.enviadas[0].from.toLowerCase()).toBe(OTRO.toLowerCase());
  });

  test("cierra la sesión sin esperar a MetaMask y bloquea el botón mientras sale", async () => {
    const wallet = await entrar();
    const soltar = pausar(wallet, RETIRAR);
    const retiradas = veces(wallet, RETIRAR);

    await salir();

    expect(screen.getByRole("button")).toHaveAccessibleName("Saliendo...");
    expect(screen.getByRole("button")).toBeDisabled();
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button"));
    await soltar();
    expect(veces(wallet, RETIRAR)).toBe(retiradas + 1);
    esperarInicio();
  });

  test("si la retirada cambia de red, no muestra avisos", async () => {
    const wallet = await entrar();
    const soltar = pausar(wallet, RETIRAR);

    await salir();
    await act(() => wallet.cambiarRed(SEPOLIA));
    await soltar();

    expect(avisos()).toEqual([]);
    esperarInicio();
  });

  test.each([
    ["la retirada falla", (wallet) => (wallet.fallos[RETIRAR] = errorWallet(-32601))],
    ["responde sin haber retirado", (wallet) => (wallet.respuestas[RETIRAR] = null)],
    ["no se puede comprobar", (wallet) => (wallet.fallos.eth_accounts = errorWallet(-32603))],
  ])("si %s, avisa de que no pudo confirmar la desconexión", async (_caso, romper) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    romper(wallet);

    await salir();
    await reposar();

    expect(avisos()).toEqual([SIN_CONFIRMAR]);
    esperarInicio();

    wallet.fallos = {};
    wallet.respuestas = {};
    await pulsar("Conectar con MetaMask");
    expect(await screen.findByText(/Emite tu voto/)).toBeInTheDocument();
    expect(avisos()).toEqual([]);
  });

  test("el aviso de desconexión sin confirmar no reaparece al cerrarse otra sesión", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    wallet.fallos[RETIRAR] = errorWallet(-32601);
    await salir();
    await reposar();
    await pulsar("Conectar con MetaMask");
    await screen.findByText(/Emite tu voto/);

    await act(() => wallet.cambiarCuenta(OTRO));

    expect(avisos()).toHaveLength(1);
    expect(avisos()).not.toContain(SIN_CONFIRMAR);
  });

  test("desde otra red, espera a que responda el cambio y no deja su mensaje", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const wallet = await entrar();
    await act(() => wallet.cambiarRed(SEPOLIA));
    wallet.fallos.wallet_switchEthereumChain = errorWallet(4001);
    const soltar = pausar(wallet, "wallet_switchEthereumChain");

    await pulsar(/^Cambiar a la red/);
    expect(screen.getByRole("button", { name: "Salir" })).toBeDisabled();
    await soltar();
    expect(avisos()).toEqual(["Cancelaste la solicitud en MetaMask."]);

    await salir();
    await reposar();

    expect(avisos()).toEqual([]);
    esperarInicio();
  });

  // Sin destruir el provider, las respuestas tardías llegan y es la app la que debe descartarlas
  describe.each([
    { caso: "con el provider destruido", sinDestruir: false },
    { caso: "con respuestas que llegan", sinDestruir: true },
  ])("con un voto en curso, $caso", ({ sinDestruir }) => {
    test.each([
      ["envío correcto", "eth_sendTransaction", () => {}],
      ["envío fallido", "eth_sendTransaction", (wallet) => (wallet.fallos.eth_sendTransaction = errorWallet(-32603))],
      ["voto revertido", "eth_getTransactionReceipt", (wallet) => (wallet.estadoRecibo = "0x0")],
      ["relectura", "eth_call", () => {}],
    ])("avisa y la respuesta tardía no toca la pantalla: %s", async (_caso, metodo, preparar) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      if (sinDestruir) vi.spyOn(ethers.BrowserProvider.prototype, "destroy").mockImplementation(() => {});
      const wallet = await entrar();
      await pulsar(/Ana/);
      await pulsar("Confirmar voto");
      const antes = veces(wallet, metodo);
      const soltar = pausar(wallet, metodo);
      await pulsar("Firmar y emitir");
      await vi.waitFor(() => expect(veces(wallet, metodo)).toBeGreaterThan(antes));
      delete wallet.pausas[metodo];

      await salir();
      // La relectura es posterior a la confirmación: ya no hay duda sobre el voto
      const esperados = metodo === "eth_call" ? [] : [POR_COMPROBAR];
      expect(avisos()).toEqual(esperados);
      preparar(wallet);
      await soltar();

      expect(avisos()).toEqual(esperados);
      esperarInicio();
    });

    // El contrato ya dijo que no: no queda nada por comprobar
    test("no avisa si sale durante la relectura tras un rechazo", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      if (sinDestruir) vi.spyOn(ethers.BrowserProvider.prototype, "destroy").mockImplementation(() => {});
      const wallet = await entrar();
      await pulsar(/Ana/);
      await pulsar("Confirmar voto");
      wallet.fallos.eth_estimateGas = Object.assign(errorWallet(3, "execution reverted"), {
        data: new ethers.Interface(["error Error(string)"]).encodeErrorResult("Error", ["La eleccion ha finalizado"]),
      });
      const antes = veces(wallet, "eth_call");
      // ethers reutiliza durante 250 ms la respuesta a una lectura igual
      await act(() => new Promise((resolver) => setTimeout(resolver, 300)));
      const soltar = pausar(wallet, "eth_call");
      await pulsar("Firmar y emitir");
      await vi.waitFor(() => expect(veces(wallet, "eth_call")).toBeGreaterThan(antes));
      delete wallet.pausas.eth_call;

      await salir();
      expect(avisos()).toEqual([]);
      await soltar();

      expect(avisos()).toEqual([]);
      esperarInicio();
    });
  });
});
