import { ethers } from "ethers";
import { CONTRATO_ABI } from "../constants/contrato";

export const ADMIN = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
export const VOTANTE = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

const abi = new ethers.Interface(CONTRATO_ABI);
const HASH = "0x" + "11".repeat(32);
const BLOQUE = "0x" + "22".repeat(32);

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
 *
 * `alEnviar` se ejecuta al enviar una transacción, `enviadas` guarda las transacciones
 * enviadas y `pedidos`, los métodos pedidos.
 */
export function simularWallet({ cuenta = ADMIN, eleccion = {}, alEnviar } = {}) {
  const wallet = {
    pedidos: [],
    enviadas: [],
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
  const datosMinados = () => ({
    blockHash: BLOQUE,
    blockNumber: "0x1",
    transactionIndex: "0x0",
    type: "0x0",
    from: enviada.from,
    to: enviada.to,
  });

  const metodos = {
    eth_requestAccounts: () => [cuenta],
    eth_accounts: () => [cuenta],
    eth_chainId: () => "0x7a69", // 31337, la red local de Hardhat
    eth_blockNumber: () => "0x1",
    eth_estimateGas: () => "0x30d40",
    eth_call: ([{ data }]) => {
      const { name, args } = abi.parseTransaction({ data });
      const valor = wallet.eleccion[name];
      return abi.encodeFunctionResult(name, [typeof valor === "function" ? valor(...args) : valor]);
    },
    eth_sendTransaction: ([transaccion]) => {
      enviada = transaccion;
      wallet.enviadas.push(transaccion);
      alEnviar?.(wallet);
      return HASH;
    },
    eth_getTransactionByHash: () => ({
      ...datosMinados(),
      hash: HASH,
      input: enviada.data,
      nonce: "0x0",
      value: "0x0",
      gas: "0x30d40",
      gasPrice: "0x1",
      chainId: "0x7a69",
      r: "0x" + "33".repeat(32),
      s: "0x" + "44".repeat(32),
      v: "0xf4f6",
    }),
    eth_getTransactionReceipt: () => ({
      ...datosMinados(),
      transactionHash: HASH,
      contractAddress: null,
      status: "0x1",
      logs: [],
      logsBloom: "0x" + "00".repeat(256),
      gasUsed: "0x1",
      cumulativeGasUsed: "0x1",
      effectiveGasPrice: "0x1",
    }),
  };

  window.ethereum = {
    on() {},
    removeListener() {},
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
