import { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import { CONTRATO_ADDRESS, CONTRATO_ABI } from "../constants/contrato";
import { CHAIN_ID, DATOS_RED, NOMBRE_RED } from "../constants/red";

const MENSAJE_CANCELADA = "Cancelaste la solicitud en MetaMask.";
const MENSAJE_SIN_COMPROBAR = "No pudimos comprobar MetaMask y no se envió nada. Revisa tu conexión y vuelve a intentarlo.";
const MENSAJE_RED_CAMBIO = "La red de MetaMask cambió mientras conectábamos. Vuelve a conectar.";
const MENSAJE_CUENTA_CAMBIO = "La cuenta de MetaMask cambió mientras conectábamos. Vuelve a conectar.";
const MENSAJE_CUENTA_SALIO = "Cerramos tu sesión porque la cuenta de MetaMask cambió o se desconectó. Vuelve a conectar.";
const MENSAJE_OPERACION_INTERRUMPIDA = "Cambiaste de red o de cuenta con una operación en curso. Puede haberse guardado: compruébalo en la actividad de MetaMask antes de repetirla.";
const SIN_DATOS = { adminAddr: null, candidatos: [], urnasCerradas: false, estaAutorizado: false, yaVoto: false };

const enRedEsperada = async (provider) =>
  Number(await provider.send("eth_chainId", [])) === CHAIN_ID;

// En minúsculas. Sin cuenta (permiso retirado o wallet bloqueada) no hay ninguna
const cuentaActiva = async (provider) =>
  (await provider.send("eth_accounts", []))[0]?.toLowerCase();

// 4902: MetaMask no tiene la red. En el móvil puede llegar anidado dentro de otro error
const redDesconocida = (e) =>
  e?.error?.code === 4902 || e?.error?.data?.originalError?.code === 4902;

async function pedirCambioDeRed(provider) {
  const chainId = ethers.toQuantity(CHAIN_ID);
  const cambiar = () => provider.send("wallet_switchEthereumChain", [{ chainId }]);
  try {
    await cambiar();
  } catch (e) {
    if (!redDesconocida(e) || !DATOS_RED) throw e;
    await provider.send("wallet_addEthereumChain", [{ chainId, ...DATOS_RED }]);
    await cambiar();
  }
}

function mensajeConexion(e) {
  if (e?.code === "ACTION_REJECTED") return MENSAJE_CANCELADA;
  if (e?.error?.code === -32002) return "MetaMask tiene una solicitud pendiente. Abre la extensión y respóndela.";
  if (e?.code === "BAD_DATA") return `No encontramos la elección en la red ${NOMBRE_RED}. Avisa al administrador.`;
  if (e?.code === "CALL_EXCEPTION") return "No pudimos leer la elección. Revisa tu conexión y vuelve a intentarlo.";
  return "No pudimos conectar. Vuelve a intentarlo; si sigue fallando, avisa al administrador.";
}

function mensajeCambioDeRed(e) {
  // Cancelada o pendiente: se explica igual que al conectar
  if (e?.code === "ACTION_REJECTED" || e?.error?.code === -32002) return mensajeConexion(e);
  if (redDesconocida(e)) return `Tu MetaMask no tiene la red ${NOMBRE_RED}. Pide al administrador los datos para agregarla.`;
  return `No pudimos cambiar de red. Cambia a la red ${NOMBRE_RED} desde MetaMask y vuelve a intentarlo.`;
}

function mensajeTransaccion(e) {
  if (e?.code === "ACTION_REJECTED") return MENSAJE_CANCELADA;
  // MetaMask rechaza antes de firmar un envío cuyo chainId no es el de su red
  if (e?.error?.code === -32602 && e.error.message?.includes("chainId must match")) {
    return `MetaMask no envió la operación porque no está en la red ${NOMBRE_RED}. Cambia a esa red y vuelve a intentarlo.`;
  }
  // Solo se muestra el motivo de un require: ethers usa `reason` también en otros errores
  if (e?.revert?.name === "Error") return e.revert.args[0];
  const motivo = e?.message?.match(/reverted with reason string '(.+?)'/);
  if (motivo) return motivo[1];
  if (e?.code === "CALL_EXCEPTION" && e.receipt) return "El contrato rechazó este envío. Recarga la página y comprueba el estado antes de repetirlo.";
  return "No pudimos confirmar la operación. Comprueba en la actividad de MetaMask si sigue pendiente y recarga la página antes de repetirla.";
}

// Sin el error completo: incluye la wallet y el candidato elegido, aunque el voto se cancele
function registrarError(e) {
  console.error(e?.code ?? e?.name, e?.shortMessage ?? "", e?.error?.code ?? "");
}

function normalizarCandidatos(lista) {
  return lista.map((c) => ({
    id: Number(c.id),
    nombre: c.nombre,
    votos: Number(c.votos),
  }));
}

async function leerEstado(c, cuentaActual) {
  const [admin, cerradas, listaCandidatos, autorizado, voto] = await Promise.all([
    c.admin(),
    c.urnasCerradas(),
    c.obtenerCandidatos(),
    c.votantesAutorizados(cuentaActual),
    c.yaVoto(cuentaActual),
  ]);
  return {
    adminAddr: admin.toLowerCase(),
    urnasCerradas: cerradas,
    candidatos: normalizarCandidatos(listaCandidatos),
    estaAutorizado: autorizado,
    yaVoto: voto,
  };
}

export function useContrato() {
  const [cuenta, setCuenta] = useState(null);
  const [contrato, setContrato] = useState(null);
  const [datos, setDatos] = useState(SIN_DATOS);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [txExitosa, setTxExitosa] = useState(null);
  const [pasoConexion, setPasoConexion] = useState(null); // null | "wallet" | "contrato"
  const [otraRed, setOtraRed] = useState(false);
  const [avisoOperacion, setAvisoOperacion] = useState(null);
  // Refs: el listener de la wallet necesita el valor actual, sin esperar a otro renderizado
  const sesion = useRef(null); // { provider, cuenta, enCurso } mientras hay una sesión abierta
  const cuentaInterrumpida = useRef(null); // la que envió la operación del aviso
  const haIntentado = useRef(false);
  const salidasDeRed = useRef(0); // veces que la wallet pasó a otra red

  // Lo que quede pendiente de la sesión cerrada ya no debe tocar la pantalla
  const cerrarSesion = useCallback((motivo = null) => {
    const abierta = sesion.current;
    if (!abierta) return;
    sesion.current = null;
    abierta.provider.destroy(); // también impide un envío que aún no llegó a MetaMask
    if (abierta.enCurso) {
      cuentaInterrumpida.current = abierta.cuenta;
      setAvisoOperacion(MENSAJE_OPERACION_INTERRUMPIDA);
    }
    setContrato(null);
    setCuenta(null);
    setDatos(SIN_DATOS);
    setCargando(false);
    setTxExitosa(null);
    setError(abierta.enCurso ? null : motivo); // con el aviso de operación ya queda explicado
  }, []);

  const conectar = async (cambiarRed) => {
    setError(null);
    if (!window.ethereum) {
      setError("No encontramos MetaMask. Instálalo desde metamask.io y recarga la página.");
      return;
    }
    if (!ethers.isAddress(CONTRATO_ADDRESS)) {
      setError("Falta configurar la elección. Avisa al administrador (VITE_CONTRACT_ADDRESS vacía o no válida).");
      return;
    }
    if (!CHAIN_ID) {
      setError("Falta configurar la elección. Avisa al administrador (VITE_CHAIN_ID vacía o no válida).");
      return;
    }
    haIntentado.current = true;
    const provider = new ethers.BrowserProvider(window.ethereum, CHAIN_ID);
    let salidasAlLeer = null; // sin valor hasta que empieza a importar la red
    const salioDeLaRed = () => salidasAlLeer !== null && salidasAlLeer !== salidasDeRed.current;
    // Lo leído puede ser de otra red, aunque la wallet ya haya vuelto
    const descartarConexion = async () => {
      const enRed = await enRedEsperada(provider).catch(() => true);
      setOtraRed(!enRed);
      if (enRed) setError(MENSAJE_RED_CAMBIO);
    };
    try {
      setPasoConexion("wallet");
      await provider.send("eth_requestAccounts", []);
      // La persona pudo cambiarla a mano: entonces no hace falta pedirlo
      if (cambiarRed && !(await enRedEsperada(provider))) {
        try {
          await pedirCambioDeRed(provider);
        } catch (e) {
          registrarError(e);
          setError(mensajeCambioDeRed(e));
          return;
        }
      }
      // Antes de leer: en otra red no se consulta el contrato. Se comprueba también tras un cambio.
      // Desde aquí, cualquier salida de la red invalida la conexión
      salidasAlLeer = salidasDeRed.current;
      const redCorrecta = await enRedEsperada(provider);
      setOtraRed(!redCorrecta);
      if (!redCorrecta) return;
      const signer = await provider.getSigner();
      const cuentaActual = (await signer.getAddress()).toLowerCase();

      setPasoConexion("contrato");
      const instance = new ethers.Contract(ethers.getAddress(CONTRATO_ADDRESS), CONTRATO_ABI, signer);
      const leidos = await leerEstado(instance, cuentaActual);
      // La red o la cuenta pudieron cambiar mientras se leía; la red, incluso ida y vuelta
      const [sigueEnRed, activa] = await Promise.all([enRedEsperada(provider), cuentaActiva(provider)]);
      if (!sigueEnRed || salioDeLaRed()) {
        await descartarConexion();
        return;
      }
      if (activa !== cuentaActual) {
        setError(MENSAJE_CUENTA_CAMBIO);
        return;
      }
      sesion.current = { provider, cuenta: cuentaActual, enCurso: false };
      // Si el voto de quien envió la operación ya consta, no queda nada que comprobar.
      // El admin puede tener otra operación pendiente
      const mismaCuenta = cuentaActual === cuentaInterrumpida.current;
      if (mismaCuenta && leidos.yaVoto && cuentaActual !== leidos.adminAddr) setAvisoOperacion(null);
      setDatos(leidos);
      setContrato(instance);
      setCuenta(cuentaActual);
    } catch (e) {
      registrarError(e);
      // ethers lanza NETWORK_ERROR si la red cambia a mitad de la conexión
      if (e?.code === "NETWORK_ERROR" || salioDeLaRed()) await descartarConexion();
      else setError(mensajeConexion(e));
    } finally {
      setPasoConexion(null);
    }
  };

  // Detectar cambio de red en MetaMask
  useEffect(() => {
    const wallet = window.ethereum;
    if (!wallet) return;
    const alCambiarRed = (chainId) => {
      const fuera = Number(chainId) !== CHAIN_ID;
      if (fuera) salidasDeRed.current++;
      // Sin haber intentado conectar no hay nada que avisar; en sesión solo importa salir de la red
      if (!haIntentado.current || (sesion.current && !fuera)) return;
      cerrarSesion();
      setOtraRed(fuera);
      setError(null); // el mensaje anterior puede haber dejado de ser cierto
    };
    wallet.on("chainChanged", alCambiarRed);
    return () => wallet.removeListener("chainChanged", alCambiarRed);
  }, [cerrarSesion]);

  // Detectar cambio de cuenta en MetaMask. MetaMask también avisa al conceder el primer permiso:
  // sin sesión no se hace nada, y la conexión comprueba la cuenta activa antes de entrar
  useEffect(() => {
    const wallet = window.ethereum;
    if (!wallet) return;
    const alCambiarCuenta = ([activa]) => {
      if (!sesion.current || activa?.toLowerCase() === sesion.current.cuenta) return;
      cerrarSesion(MENSAJE_CUENTA_SALIO);
    };
    wallet.on("accountsChanged", alCambiarCuenta);
    return () => wallet.removeListener("accountsChanged", alCambiarCuenta);
  }, [cerrarSesion]);

  // Toda escritura pasa por aquí: así ninguna sale sin comprobar la red y la cuenta, ni sin chainId
  async function ejecutarTx(metodo, args, mensajeExito) {
    const estaSesion = sesion.current;
    const terminada = () => estaSesion !== sesion.current;
    // Antes de cualquier espera, para que no se pueda pulsar dos veces
    setCargando(true);
    setError(null);
    setTxExitosa(null);
    try {
      // La wallet puede haber cambiado de red o de cuenta sin avisar
      const [enRed, activa] = await Promise.all([
        enRedEsperada(estaSesion.provider),
        cuentaActiva(estaSesion.provider),
      ]);
      if (terminada()) return;
      if (!enRed) {
        cerrarSesion();
        setOtraRed(true);
        return;
      }
      // Se firmaría con la cuenta que abrió la sesión, no con la activa
      if (activa !== estaSesion.cuenta) {
        cerrarSesion(MENSAJE_CUENTA_SALIO);
        return;
      }
      // Solo desde aquí hay algo que pueda guardarse
      estaSesion.enCurso = true;
      setAvisoOperacion(null);
      const tx = await contrato[metodo](...args, { chainId: CHAIN_ID });
      await tx.wait();
      if (terminada()) return;
      setTxExitosa(mensajeExito);
      try {
        const leidos = await leerEstado(contrato, cuenta);
        if (!terminada()) setDatos(leidos);
      } catch (e) {
        registrarError(e);
        if (!terminada()) setError("La operación se guardó, pero no pudimos actualizar los datos. No la repitas: recarga la página.");
      }
    } catch (e) {
      registrarError(e);
      if (!terminada()) setError(estaSesion.enCurso ? mensajeTransaccion(e) : MENSAJE_SIN_COMPROBAR);
    } finally {
      estaSesion.enCurso = false;
      if (!terminada()) setCargando(false);
    }
  }

  const registrarCandidato = (nombre) =>
    ejecutarTx("registrarCandidato", [nombre], `Candidato "${nombre}" registrado`);

  const autorizarVotante = (direccion) =>
    ejecutarTx("autorizarVotante", [direccion], `Votante ${direccion.slice(0, 6)}... autorizado`);

  const emitirVoto = (candidatoId) =>
    ejecutarTx("emitirVoto", [candidatoId], "¡Voto emitido con éxito!");

  const cerrarUrnas = () =>
    ejecutarTx("cerrarUrnas", [], "Urnas cerradas. Elección finalizada.");

  const esAdmin = !!(cuenta && datos.adminAddr && cuenta === datos.adminAddr);

  return {
    cuenta,
    esAdmin,
    candidatos: datos.candidatos,
    urnasCerradas: datos.urnasCerradas,
    estaAutorizado: datos.estaAutorizado,
    yaVoto: datos.yaVoto,
    cargando,
    // Tras reconectar, el aviso sigue a la vista hasta cerrarlo o enviar otra operación
    error: error ?? (cuenta && avisoOperacion),
    avisoOperacion,
    txExitosa,
    pasoConexion,
    otraRed,
    conectarWallet: () => conectar(false),
    cambiarRed: () => conectar(true),
    registrarCandidato,
    autorizarVotante,
    emitirVoto,
    cerrarUrnas,
    limpiarMensajes: () => {
      setError(null);
      setTxExitosa(null);
      setAvisoOperacion(null);
    },
  };
}
