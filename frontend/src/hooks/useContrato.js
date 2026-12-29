import { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import { CONTRATO_ADDRESS, CONTRATO_ABI } from "../constants/contrato";
import { CHAIN_ID, DATOS_RED, NOMBRE_RED } from "../constants/red";

const MENSAJE_CANCELADA = "Cancelaste la solicitud en MetaMask.";
const MENSAJE_SIN_COMPROBAR = "No pudimos comprobar MetaMask y no se envió nada. Revisa tu conexión y vuelve a intentarlo.";
const MENSAJE_RED_CAMBIO = "La red de MetaMask cambió mientras conectábamos. Vuelve a conectar.";
const MENSAJE_CUENTA_CAMBIO = "La cuenta de MetaMask cambió mientras conectábamos. Vuelve a conectar.";
const MENSAJE_CUENTA_SALIO = "Cerramos tu sesión porque la cuenta de MetaMask cambió o se desconectó. Vuelve a conectar.";
// Sirve también para quien no la envió: no da por hecho quién lo lee ni muestra la wallet
const MENSAJE_POR_COMPROBAR = "La sesión se cerró con una operación en curso. Puede haberse guardado: quien la envió debe comprobarlo en la actividad de MetaMask antes de repetirla.";
const MENSAJE_SALIDA_SIN_CONFIRMAR = "Cerramos tu sesión, pero no pudimos confirmar que MetaMask se desconectara de esta web. Compruébalo en MetaMask.";
const MENSAJE_CUENTA_ANTERIOR = "Tu wallet sigue conectada con la cuenta anterior. Desconecta esta web desde la wallet y vuelve a conectar.";
const SIN_DATOS = { adminAddr: null, candidatos: [], urnasCerradas: false, estaAutorizado: false, yaVoto: false };

const enRedEsperada = async (provider) =>
  Number(await provider.send("eth_chainId", [])) === CHAIN_ID;

// En minúsculas. Sin cuenta (permiso retirado o wallet bloqueada) no hay ninguna
const cuentaActiva = async (provider) =>
  (await provider.send("eth_accounts", []))[0]?.toLowerCase();

// 4902: MetaMask no tiene la red. En el móvil puede llegar anidado dentro de otro error
const redDesconocida = (e) =>
  e?.error?.code === 4902 || e?.error?.data?.originalError?.code === 4902;

// La persona cerró la ventana de MetaMask o tiene otra sin responder: no se le abre una más
const canceladaOPendiente = (e) => e?.code === "ACTION_REJECTED" || e?.error?.code === -32002;

const PERMISO_CUENTA = { eth_accounts: {} };

// Juntas, porque MetaMask da permiso a cada cuenta red por red (#26). En MetaMask siempre abre ventana
const pedirCuentaYRed = (provider) =>
  provider.send("wallet_requestPermissions", [{
    ...PERMISO_CUENTA,
    "endowment:permitted-chains": {
      caveats: [{ type: "restrictNetworkSwitching", value: [ethers.toQuantity(CHAIN_ID)] }],
    },
  }]);

// No todas las wallets lo admiten: devuelve false si la petición falló
async function retirarPermiso(provider) {
  try {
    await provider.send("wallet_revokePermissions", [PERMISO_CUENTA]);
    return true;
  } catch (e) {
    registrarError(e);
    return false;
  }
}

// Retira el permiso anterior: en un equipo compartido puede ser de otra persona (#24).
// Devuelve false si la wallet se quedó con la cuenta anterior y no permite elegir otra
async function pedirCuentaNueva(provider) {
  await retirarPermiso(provider);
  try {
    await pedirCuentaYRed(provider);
  } catch (e) {
    if (canceladaOPendiente(e)) throw e;
    registrarError(e);
    // MetaMask no tiene la red o la wallet no admite pedirla: se pide solo la cuenta.
    // Si aún hay una, la retirada no surtió efecto y eth_requestAccounts no preguntaría
    if (!(await cuentaActiva(provider))) {
      await provider.send("eth_requestAccounts", []);
      return true;
    }
    try {
      await provider.send("wallet_requestPermissions", [PERMISO_CUENTA]);
    } catch (otro) {
      if (canceladaOPendiente(otro)) throw otro;
      registrarError(otro);
      return false;
    }
  }
  return true;
}

// Al agregar una red, MetaMask deja la cuenta sin permiso en ella (#26).
// Otras wallets no lo necesitan: si no admiten pedirlo, se sigue
async function permitirRedAgregada(provider) {
  try {
    await pedirCuentaYRed(provider);
  } catch (e) {
    if (canceladaOPendiente(e)) throw e;
    registrarError(e);
  }
}

async function pedirCambioDeRed(provider) {
  const chainId = ethers.toQuantity(CHAIN_ID);
  const cambiar = () => provider.send("wallet_switchEthereumChain", [{ chainId }]);
  try {
    await cambiar();
  } catch (e) {
    if (!redDesconocida(e) || !DATOS_RED) throw e;
    await provider.send("wallet_addEthereumChain", [{ chainId, ...DATOS_RED }]);
    await cambiar();
    await permitirRedAgregada(provider);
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
  if (canceladaOPendiente(e)) return mensajeConexion(e);
  if (redDesconocida(e)) return `Tu MetaMask no tiene la red ${NOMBRE_RED}. Pide al administrador los datos para agregarla.`;
  return `No pudimos cambiar de red. Cambia a la red ${NOMBRE_RED} desde MetaMask y vuelve a intentarlo.`;
}

// MetaMask rechaza antes de firmar un envío cuyo chainId no es el de su red
const rechazadaPorChainId = (e) =>
  e?.error?.code === -32602 && !!e.error.message?.includes("chainId must match");

// 4100: la cuenta no tiene permiso en la red activa. MetaMask rechaza el envío sin abrir ventana.
// Se mira el método porque en una consulta posterior el envío ya estaría hecho
const sinPermiso = (e) =>
  e?.error?.code === 4100 && e.payload?.method === "eth_sendTransaction";

const motivoEnTexto = (e) => e?.message?.match(/reverted with reason string '(.+?)'/)?.[1];

// No se guardó: falló al estimar, antes de enviarse, o el contrato la rechazó. La elección pudo cambiar desde que se leyó
const rechazadaPorContrato = (e) =>
  !!motivoEnTexto(e) || (e?.code === "CALL_EXCEPTION" && (!!e.receipt || e.action === "estimateGas"));

// Solo en estos casos consta que la operación no queda pendiente ni se guardó.
// Ante cualquier otro fallo puede haberse enviado
const falloDefinitivo = (e) =>
  e?.code === "ACTION_REJECTED" ||
  rechazadaPorChainId(e) ||
  sinPermiso(e) ||
  rechazadaPorContrato(e);

function mensajeTransaccion(e) {
  if (e?.code === "ACTION_REJECTED") return MENSAJE_CANCELADA;
  if (rechazadaPorChainId(e)) {
    return `MetaMask no envió la operación porque no está en la red ${NOMBRE_RED}. Cambia a esa red y vuelve a intentarlo.`;
  }
  if (sinPermiso(e)) {
    return `MetaMask no envió la operación porque esta cuenta no tiene permiso en la red ${NOMBRE_RED}. Pulsa «Salir», conecta de nuevo y vuelve a intentarlo.`;
  }
  // Solo se muestra el motivo de un require: ethers usa `reason` también en otros errores
  if (e?.revert?.name === "Error") return e.revert.args[0];
  const motivo = motivoEnTexto(e);
  if (motivo) return motivo;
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
  const [pasoConexion, setPasoConexion] = useState(null); // null | "wallet" | "contrato" | "salida"
  const [avisoSalida, setAvisoSalida] = useState(null); // aparte de error: no hay nada que reintentar
  const [otraRed, setOtraRed] = useState(false);
  // Cuentas con una operación que puede haberse guardado sin que la app lo sepa.
  // Solo en memoria: al recargar la página se pierde
  const [porComprobar, setPorComprobar] = useState([]);
  // Refs: el listener de la wallet necesita el valor actual, sin esperar a otro renderizado
  const sesion = useRef(null); // { provider, cuenta, enCurso, sinConfirmar } mientras hay sesión
  const cuentaAvisada = useRef(null); // la última que se sabe activa mientras se conecta
  const dejarDeEscuchar = useRef(null); // mientras se escuchan los eventos de la wallet
  const haIntentado = useRef(false);
  const salidasDeRed = useRef(0); // veces que la wallet pasó a otra red

  const retirarAviso = (deCuenta) =>
    setPorComprobar((cuentas) => cuentas.filter((otra) => otra !== deCuenta));

  // Lo que quede pendiente de la sesión cerrada ya no debe tocar la pantalla
  const cerrarSesion = useCallback((motivo = null) => {
    const abierta = sesion.current;
    if (!abierta) return;
    sesion.current = null;
    abierta.provider.destroy(); // también impide un envío que aún no llegó a MetaMask
    const dudosa = abierta.enCurso || abierta.sinConfirmar;
    if (dudosa) setPorComprobar((cuentas) => [...cuentas, abierta.cuenta]);
    setContrato(null);
    setCuenta(null);
    setDatos(SIN_DATOS);
    setCargando(false);
    setTxExitosa(null);
    setError(dudosa ? null : motivo); // con el aviso de operación ya queda explicado
  }, []);

  // MetaMask puede inyectarse después de montar: se intenta al montar y al conectar
  const escucharWallet = useCallback(() => {
    const wallet = window.ethereum;
    if (!wallet || dejarDeEscuchar.current) return;

    const alCambiarRed = (chainId) => {
      const fuera = Number(chainId) !== CHAIN_ID;
      if (fuera) salidasDeRed.current++;
      // Sin haber intentado conectar no hay nada que avisar; en sesión solo importa salir de la red
      if (!haIntentado.current || (sesion.current && !fuera)) return;
      cerrarSesion();
      setOtraRed(fuera);
      setError(null); // el mensaje anterior puede haber dejado de ser cierto
    };
    // MetaMask también avisa al conceder el primer permiso: sin sesión solo se anota la cuenta,
    // y la conexión la compara antes de entrar
    const alCambiarCuenta = ([activa]) => {
      cuentaAvisada.current = activa?.toLowerCase();
      if (!sesion.current || cuentaAvisada.current === sesion.current.cuenta) return;
      cerrarSesion(MENSAJE_CUENTA_SALIO);
    };

    wallet.on("chainChanged", alCambiarRed);
    wallet.on("accountsChanged", alCambiarCuenta);
    dejarDeEscuchar.current = () => {
      wallet.removeListener("chainChanged", alCambiarRed);
      wallet.removeListener("accountsChanged", alCambiarCuenta);
      dejarDeEscuchar.current = null;
    };
  }, [cerrarSesion]);

  useEffect(() => {
    escucharWallet();
    return () => dejarDeEscuchar.current?.();
  }, [escucharWallet]);

  const conectar = async (cambiarRed) => {
    setError(null);
    setAvisoSalida(null);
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
    escucharWallet();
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
      // «Cambiar de red» sigue con la cuenta que ya se eligió; «Conectar» vuelve a preguntarla
      if (cambiarRed) await provider.send("eth_requestAccounts", []);
      else if (!(await pedirCuentaNueva(provider))) {
        setError(MENSAJE_CUENTA_ANTERIOR);
        return;
      }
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
      cuentaAvisada.current = cuentaActual;

      setPasoConexion("contrato");
      const instance = new ethers.Contract(ethers.getAddress(CONTRATO_ADDRESS), CONTRATO_ABI, signer);
      const leidos = await leerEstado(instance, cuentaActual);
      // La red o la cuenta pudieron cambiar mientras se leía; la red, incluso ida y vuelta
      const [sigueEnRed, activa] = await Promise.all([enRedEsperada(provider), cuentaActiva(provider)]);
      if (!sigueEnRed || salioDeLaRed()) {
        await descartarConexion();
        return;
      }
      // El aviso de otra cuenta puede llegar después de la respuesta de eth_accounts
      if (activa !== cuentaActual || cuentaAvisada.current !== cuentaActual) {
        setError(MENSAJE_CUENTA_CAMBIO);
        return;
      }
      sesion.current = { provider, cuenta: cuentaActual, enCurso: false, sinConfirmar: false };
      // Si el voto de esta cuenta ya consta, no queda nada que comprobar.
      // El admin puede tener otra operación pendiente
      if (leidos.yaVoto && cuentaActual !== leidos.adminAddr) retirarAviso(cuentaActual);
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

  const salir = async () => {
    cerrarSesion();
    // La propia retirada emite eventos: sin intento de conexión no dejan avisos
    haIntentado.current = false;
    setOtraRed(false);
    setError(null);
    setAvisoSalida(null);
    setPasoConexion("salida");
    const provider = new ethers.BrowserProvider(window.ethereum, CHAIN_ID);
    try {
      // La wallet puede responder sin haberlo retirado
      const retirado = await retirarPermiso(provider);
      if (!retirado || (await cuentaActiva(provider))) setAvisoSalida(MENSAJE_SALIDA_SIN_CONFIRMAR);
    } catch (e) {
      registrarError(e);
      setAvisoSalida(MENSAJE_SALIDA_SIN_CONFIRMAR);
    } finally {
      setPasoConexion(null);
    }
  };

  // Toda escritura pasa por aquí: así ninguna sale sin comprobar la red y la cuenta, ni sin chainId
  async function ejecutarTx(metodo, args, mensajeExito) {
    const estaSesion = sesion.current;
    const terminada = () => estaSesion !== sesion.current;
    const releer = async () => {
      const leidos = await leerEstado(contrato, cuenta);
      if (!terminada()) setDatos(leidos);
    };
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
      const tx = await contrato[metodo](...args, { chainId: CHAIN_ID });
      await tx.wait();
      if (terminada()) return;
      // Los nonces van en orden: si esta se confirmó, las que la cuenta ya había firmado se resolvieron
      estaSesion.enCurso = false;
      estaSesion.sinConfirmar = false;
      retirarAviso(estaSesion.cuenta);
      setTxExitosa(mensajeExito);
      try {
        await releer();
      } catch (e) {
        registrarError(e);
        if (!terminada()) setError("La operación se guardó, pero no pudimos actualizar los datos. No la repitas: recarga la página.");
      }
    } catch (e) {
      registrarError(e);
      if (estaSesion.enCurso && !falloDefinitivo(e)) estaSesion.sinConfirmar = true;
      if (!terminada()) setError(estaSesion.enCurso ? mensajeTransaccion(e) : MENSAJE_SIN_COMPROBAR);
      if (estaSesion.enCurso && rechazadaPorContrato(e)) {
        // El rechazo es seguro: «Salir» durante la lectura no debe dejar nada por comprobar
        estaSesion.enCurso = false;
        try {
          await releer();
        } catch (otro) {
          registrarError(otro); // en pantalla queda el motivo del rechazo
        }
      }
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

  const avisoPropio = porComprobar.includes(cuenta) ? MENSAJE_POR_COMPROBAR : null;

  return {
    cuenta,
    esAdmin,
    candidatos: datos.candidatos,
    urnasCerradas: datos.urnasCerradas,
    estaAutorizado: datos.estaAutorizado,
    yaVoto: datos.yaVoto,
    cargando,
    // En sesión, el aviso solo lo ve la cuenta que envió la operación
    error: error ?? avisoPropio,
    // Para la pantalla de conexión, sea de la cuenta que sea
    avisoOperacion: porComprobar.length ? MENSAJE_POR_COMPROBAR : null,
    txExitosa,
    pasoConexion,
    avisoSalida,
    otraRed,
    salir,
    conectarWallet: () => conectar(false),
    cambiarRed: () => conectar(true),
    registrarCandidato,
    autorizarVotante,
    emitirVoto,
    cerrarUrnas,
    limpiarMensajes: () => {
      // El aviso solo se retira si es lo que se está viendo, no si hay otro mensaje delante
      if (error === null) retirarAviso(cuenta);
      setError(null);
      setTxExitosa(null);
    },
  };
}
