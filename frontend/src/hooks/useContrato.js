import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { CONTRATO_ADDRESS, CONTRATO_ABI } from "../constants/contrato";

function parsearError(e) {
  if (e?.code === "ACTION_REJECTED") return "Cancelaste la solicitud en MetaMask.";
  if (e?.reason) return e.reason;
  const msg = e?.message || "";
  const match = msg.match(/reverted with reason string '(.+?)'/);
  if (match) return match[1];
  return msg || "Error desconocido";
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
      setError("MetaMask no detectado. Instálalo en metamask.io");
      return;
    }
    if (!CONTRATO_ADDRESS) {
      setError("VITE_CONTRACT_ADDRESS no configurado en .env");
      return;
    }
    try {
      setPasoConexion("wallet");
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const cuentaActual = (await signer.getAddress()).toLowerCase();

      setPasoConexion("contrato");
      const instance = new ethers.Contract(CONTRATO_ADDRESS, CONTRATO_ABI, signer);
      await cargarEstado(instance, cuentaActual);
      setContrato(instance);
      setCuenta(cuentaActual);
    } catch (e) {
      setError(parsearError(e));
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
        console.error(e);
        setError("La operación se guardó, pero no pudimos actualizar los datos. No la repitas: recarga la página.");
      }
    } catch (e) {
      setError(parsearError(e));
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
