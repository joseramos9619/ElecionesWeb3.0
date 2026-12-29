import { EventEmitter } from "node:events";
import { ethers } from "ethers";
import { CONTRATO_ABI } from "../constants/contrato";

export const ADMIN = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
export const VOTANTE = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

const abi = new ethers.Interface(CONTRATO_ABI);
const HASH = "0x" + "11".repeat(32);
const BLOQUE = "0x" + "22".repeat(32);
const HARDHAT = "0x7a69"; // 31337, la red local de Hardhat
const MAINNET = "0x1";
const SEPOLIA = "0xaa36a7";
const SIN_PERMISO = "The requested account and/or method has not been authorized by the user.";

// Error con la forma que entrega MetaMask (EIP-1193)
export const errorWallet = (code, message = "fallo simulado") =>
  Object.assign(new Error(message), { code });

/**
 * Pone en window.ethereum una wallet simulada, sin nodo. ethers es el real: codifica,
 * decodifica y crea sus propios errores. No aplica las reglas del contrato (eso se
 * prueba en contracts/): cada lectura devuelve lo que diga `eleccion`. Si ahí hay una
 * función, se llama con los argumentos de la lectura; si no, se ignoran.
 *
 * La prueba puede cambiar el comportamiento de un método RPC con:
 * - `fallos`: error que lanza.
 * - `respuestas`: valor que devuelve en lugar del simulado.
 * - `pausas`: promesa que se espera antes de responder.
 * Pedir un método no simulado, sin fallo ni respuesta, deja un aviso en la consola y falla.
 *
 * `alEnviar` se ejecuta al enviar una transacción, `enviadas` guarda las transacciones
 * enviadas y `pedidos`, los métodos pedidos.
 *
 * La red activa es `chainId`, en hexadecimal como en MetaMask; `redes` son las que la
 * wallet conoce y `agregadas`, las recibidas con wallet_addEthereumChain, que además
 * cambia a la red agregada. `cambiarRed` imita un cambio de red y emite `chainChanged`.
 * La cuenta activa es `cuenta`; con `null` no hay ninguna, como con la wallet bloqueada.
 * `cambiarCuenta` la cambia y emite `accountsChanged` con la lista de cuentas.
 *
 * Los permisos imitan los de MetaMask 13.61.1. `redesPermitidas` son las redes en las que la
 * web tiene permiso sobre `cuenta`; vacía, no tiene ninguno y `eth_accounts` no la devuelve.
 * `otras` son más cuentas con permiso: `eth_accounts` las devuelve detrás de `cuenta`.
 * `seleccionada` es una cuenta sin permiso elegida en MetaMask: no emite ningún evento.
 * Las ventanas de MetaMask se aceptan solas (para cancelarlas, `fallos`) y proponen la cuenta
 * con permiso o, si no hay, la seleccionada.
 * - `eth_requestAccounts` solo abre ventana sin permiso. Lo concede en las redes conocidas
 *   menos Sepolia; si Sepolia es la activa, además pasa a la 0x1.
 * - `wallet_requestPermissions` abre ventana siempre. Con `endowment:permitted-chains` concede
 *   esas redes, y una desconocida da -32603; sin él, las mismas que `eth_requestAccounts`.
 * - `wallet_revokePermissions` retira el permiso.
 * - `wallet_switchEthereumChain` a una red sin permiso lo concede; `wallet_addEthereumChain`, no.
 * - Enviar sin permiso en la red activa da el error 4100.
 * `emitir` envía un evento a la app sin cambiar la red ni la cuenta.
 * `estadoRecibo` es el resultado con el que se mina: con "0x0" la transacción se revierte.
 * Como MetaMask, al recibir un envío con un `chainId` distinto del de la red activa lo
 * rechaza sin enviarlo.
 */
export function simularWallet({
  cuenta = ADMIN,
  chainId = HARDHAT,
  eleccion = {},
  alEnviar,
} = {}) {
  const oyentes = new EventEmitter();
  const wallet = {
    pedidos: [],
    enviadas: [],
    agregadas: [],
    cuenta,
    seleccionada: null,
    otras: [],
    redesPermitidas: [],
    chainId,
    estadoRecibo: "0x1",
    redes: [...new Set([MAINNET, HARDHAT, chainId])],
    emitir: (evento, dato) => oyentes.emit(evento, dato),
    cambiarRed(nueva) {
      if (nueva === wallet.chainId) return;
      wallet.chainId = nueva;
      wallet.emitir("chainChanged", nueva);
    },
    cambiarCuenta(nueva) {
      wallet.cuenta = nueva;
      wallet.emitir("accountsChanged", nueva ? [nueva] : []);
    },
    fallos: {},
    respuestas: {},
    pausas: {},
    eleccion: {
      admin: ADMIN,
      urnasCerradas: false,
      obtenerCandidatos: [],
      votantesAutorizados: false,
      yaVoto: false,
      ...eleccion,
    },
  };

  let enviada; // última transacción enviada
  let redEnviada; // red en la que se envió
  // Como un nodo real, el de otra red no conoce la transacción
  const enRedEnviada = (datos) => (wallet.chainId === redEnviada ? datos : null);
  const datosMinados = () => ({
    blockHash: BLOQUE,
    blockNumber: "0x1",
    transactionIndex: "0x0",
    type: "0x0",
    from: enviada.from,
    to: enviada.to,
  });

  const conectada = () => wallet.redesPermitidas.length > 0;
  const cuentas = () => (conectada() && wallet.cuenta ? [wallet.cuenta, ...wallet.otras] : []);
  const principales = () => wallet.redes.filter((red) => red !== SEPOLIA);
  // Como MetaMask, solo avisa si cambia lo que ve la web
  const fijarPermiso = (redes) => {
    const antes = String(cuentas());
    if (!conectada()) wallet.cuenta = wallet.seleccionada ?? wallet.cuenta;
    wallet.redesPermitidas = redes;
    if (String(cuentas()) !== antes) wallet.emitir("accountsChanged", cuentas());
  };
  const metodos = {
    eth_requestAccounts: () => {
      if (!conectada()) {
        fijarPermiso(principales());
        if (wallet.chainId === SEPOLIA) wallet.cambiarRed(MAINNET);
      }
      return cuentas();
    },
    wallet_requestPermissions: ([permisos]) => {
      const pedidas = permisos["endowment:permitted-chains"]?.caveats[0].value;
      const desconocida = pedidas?.find((red) => !wallet.redes.includes(red));
      if (desconocida) {
        throw errorWallet(
          -32603,
          `endowment:caip25 error: Received scopeString value(s): eip155:${Number(desconocida)} for caveat of type "authorizedScopes" that are not supported by the wallet.`,
        );
      }
      fijarPermiso(pedidas ?? principales());
      return Object.keys(permisos).map((parentCapability) => ({ parentCapability }));
    },
    wallet_revokePermissions: () => {
      const antes = cuentas().length;
      wallet.redesPermitidas = [];
      if (antes) wallet.emitir("accountsChanged", []);
      return null;
    },
    eth_accounts: cuentas,
    eth_chainId: () => wallet.chainId,
    wallet_switchEthereumChain: ([{ chainId }]) => {
      if (!wallet.redes.includes(chainId)) throw errorWallet(4902);
      // Pedir la red que ya está activa no abre ventana ni concede nada
      if (conectada() && chainId !== wallet.chainId && !wallet.redesPermitidas.includes(chainId)) {
        wallet.redesPermitidas = [...wallet.redesPermitidas, chainId];
      }
      wallet.cambiarRed(chainId);
      return null;
    },
    wallet_addEthereumChain: ([red]) => {
      wallet.agregadas.push(red);
      wallet.redes.push(red.chainId);
      wallet.cambiarRed(red.chainId);
      return null;
    },
    eth_blockNumber: () => "0x1",
    eth_estimateGas: () => "0x30d40",
    eth_call: ([{ data }]) => {
      const { name, args } = abi.parseTransaction({ data });
      const valor = wallet.eleccion[name];
      return abi.encodeFunctionResult(name, [typeof valor === "function" ? valor(...args) : valor]);
    },
    eth_sendTransaction: ([transaccion]) => {
      const { chainId } = transaccion;
      if (chainId && chainId !== wallet.chainId) {
        throw errorWallet(
          -32602,
          `Invalid transaction params: chainId must match the network client, got: ${chainId}, expected: ${wallet.chainId}`,
        );
      }
      const [activa] = cuentas();
      if (
        !wallet.redesPermitidas.includes(wallet.chainId) ||
        activa?.toLowerCase() !== transaccion.from.toLowerCase()
      ) {
        throw errorWallet(4100, SIN_PERMISO);
      }
      enviada = transaccion;
      redEnviada = wallet.chainId;
      wallet.enviadas.push(transaccion);
      alEnviar?.(wallet);
      return HASH;
    },
    eth_getTransactionByHash: () => enRedEnviada({
      ...datosMinados(),
      hash: HASH,
      input: enviada.data,
      nonce: "0x0",
      value: "0x0",
      gas: "0x30d40",
      gasPrice: "0x1",
      chainId: redEnviada,
      r: "0x" + "33".repeat(32),
      s: "0x" + "44".repeat(32),
      v: ethers.toQuantity(BigInt(redEnviada) * 2n + 36n), // EIP-155
    }),
    eth_getTransactionReceipt: () => enRedEnviada({
      ...datosMinados(),
      transactionHash: HASH,
      contractAddress: null,
      status: wallet.estadoRecibo,
      logs: [],
      logsBloom: "0x" + "00".repeat(256),
      gasUsed: "0x1",
      cumulativeGasUsed: "0x1",
      effectiveGasPrice: "0x1",
    }),
  };

  window.ethereum = {
    on: oyentes.on.bind(oyentes),
    removeListener: oyentes.removeListener.bind(oyentes),
    async request({ method, params }) {
      wallet.pedidos.push(method);
      await wallet.pausas[method];
      if (method in wallet.fallos) throw wallet.fallos[method];
      if (method in wallet.respuestas) return wallet.respuestas[method];
      if (!(method in metodos)) {
        // La app captura el error, así que el aviso deja el motivo a la vista
        console.warn(`Método RPC no simulado: ${method}`);
        throw new Error(`Método RPC no simulado: ${method}`);
      }
      return metodos[method](params);
    },
  };

  return wallet;
}
