import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { CONTRATO_ADDRESS, CONTRATO_ABI } from "../constants/contrato";

const MENSAJE_CANCELADA = "Cancelaste la solicitud en MetaMask.";

function mensajeConexion(e) {
  if (e?.code === "ACTION_REJECTED") return MENSAJE_CANCELADA;
  if (e?.error?.code === -32002) return "MetaMask tiene una solicitud pendiente. Abre la extensión y respóndela.";
  if (e?.code === "BAD_DATA") return "No encontramos la elección en esta red. Pregunta al administrador qué red debes elegir en MetaMask.";
  if (e?.code === "CALL_EXCEPTION") return "No pudimos leer la elección. Revisa tu conexión y la red elegida en MetaMask, y vuelve a intentarlo.";
  return "No pudimos conectar. Vuelve a intentarlo; si sigue fallando, avisa al administrador.";
}

function mensajeTransaccion(e) {
  if (e?.code === "ACTION_REJECTED") return MENSAJE_CANCELADA;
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

export function useContrato() {
  const [cuenta, setCuenta] = useState(null);
  const [contrato, setContrato] = useState(null);
  const [adminAddr, setAdminAddr] = useState(null);
  const [candidatos, setCandidatos] = useState([]);
  const [urnasCerradas, setUrnasCerradas] = useState(false);
  const [estaAutorizado, setEstaAutorizado] = useState(false);
  const [yaVoto, setYaVoto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [txExitosa, setTxExitosa] = useState(null);
  const [pasoConexion, setPasoConexion] = useState(null); // null | "wallet" | "contrato"

  const conectarWallet = async () => {
    setError(null);
    if (!window.ethereum) {
      setError("No encontramos MetaMask. Instálalo desde metamask.io y recarga la página.");
      return;
    }
    if (!ethers.isAddress(CONTRATO_ADDRESS)) {
      setError("Falta configurar la elección. Avisa al administrador (VITE_CONTRACT_ADDRESS vacía o no válida).");
      return;
    }
    try {
      setPasoConexion("wallet");
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const cuentaActual = (await signer.getAddress()).toLowerCase();

      setPasoConexion("contrato");
      const instance = new ethers.Contract(ethers.getAddress(CONTRATO_ADDRESS), CONTRATO_ABI, signer);
      await cargarEstado(instance, cuentaActual);
      setContrato(instance);
      setCuenta(cuentaActual);
    } catch (e) {
      registrarError(e);
      setError(mensajeConexion(e));
    } finally {
      setPasoConexion(null);
    }
  };

  // Detectar cambio de cuenta en MetaMask
  useEffect(() => {
    if (!window.ethereum) return;
    const handleCambio = () => window.location.reload();
    window.ethereum.on("accountsChanged", handleCambio);
    return () => window.ethereum.removeListener("accountsChanged", handleCambio);
  }, []);

  async function cargarEstado(c, cuentaActual) {
    const [admin, cerradas, listaCandidatos, autorizado, voto] = await Promise.all([
      c.admin(),
      c.urnasCerradas(),
      c.obtenerCandidatos(),
      c.votantesAutorizados(cuentaActual),
      c.yaVoto(cuentaActual),
    ]);
    setAdminAddr(admin.toLowerCase());
    setUrnasCerradas(cerradas);
    setCandidatos(normalizarCandidatos(listaCandidatos));
    setEstaAutorizado(autorizado);
    setYaVoto(voto);
  }

  function normalizarCandidatos(lista) {
    return lista.map((c) => ({
      id: Number(c.id),
      nombre: c.nombre,
      votos: Number(c.votos),
    }));
  }

  async function ejecutarTx(fn, mensajeExito) {
    setCargando(true);
    setError(null);
    setTxExitosa(null);
    try {
      const tx = await fn();
      await tx.wait();
      setTxExitosa(mensajeExito);
      try {
        await cargarEstado(contrato, cuenta);
      } catch (e) {
        registrarError(e);
        setError("La operación se guardó, pero no pudimos actualizar los datos. No la repitas: recarga la página.");
      }
    } catch (e) {
      registrarError(e);
      setError(mensajeTransaccion(e));
    } finally {
      setCargando(false);
    }
  }

  const registrarCandidato = (nombre) =>
    ejecutarTx(
      () => contrato.registrarCandidato(nombre),
      `Candidato "${nombre}" registrado`
    );

  const autorizarVotante = (direccion) =>
    ejecutarTx(
      () => contrato.autorizarVotante(direccion),
      `Votante ${direccion.slice(0, 6)}... autorizado`
    );

  const emitirVoto = (candidatoId) =>
    ejecutarTx(
      () => contrato.emitirVoto(candidatoId),
      "¡Voto emitido con éxito!"
    );

  const cerrarUrnas = () =>
    ejecutarTx(
      () => contrato.cerrarUrnas(),
      "Urnas cerradas. Elección finalizada."
    );

  const esAdmin = !!(cuenta && adminAddr && cuenta === adminAddr);

  return {
    cuenta,
    esAdmin,
    candidatos,
    urnasCerradas,
    estaAutorizado,
    yaVoto,
    cargando,
    error,
    txExitosa,
    pasoConexion,
    conectarWallet,
    registrarCandidato,
    autorizarVotante,
    emitirVoto,
    cerrarUrnas,
    limpiarMensajes: () => { setError(null); setTxExitosa(null); },
  };
}
