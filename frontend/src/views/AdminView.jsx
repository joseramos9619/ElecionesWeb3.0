import { useState } from "react";
import { ethers } from "ethers";
import ResultadosView from "./ResultadosView";

export default function AdminView({ estado }) {
  const {
    cuenta,
    candidatos,
    urnasCerradas,
    cargando,
    error,
    txExitosa,
    registrarCandidato,
    autorizarVotante,
    cerrarUrnas,
    limpiarMensajes,
  } = estado;

  const [nombreCandidato, setNombreCandidato] = useState("");
  const [direccionVotante, setDireccionVotante] = useState("");
  const [vistaActiva, setVistaActiva] = useState("admin");
  const [confirmandoCierre, setConfirmandoCierre] = useState(false);

  const handleRegistrar = async (e) => {
    e.preventDefault();
    if (!nombreCandidato.trim()) return;
    await registrarCandidato(nombreCandidato.trim());
    setNombreCandidato("");
  };

  const handleAutorizar = async (e) => {
    e.preventDefault();
    if (!ethers.isAddress(direccionVotante)) {
      return;
    }
    await autorizarVotante(direccionVotante.trim());
    setDireccionVotante("");
  };

  const handleCerrar = async () => {
    if (!confirmandoCierre) {
      setConfirmandoCierre(true);
      return;
    }
    await cerrarUrnas();
    setConfirmandoCierre(false);
  };

  if (vistaActiva === "resultados") {
    return (
      <ResultadosView
        estado={estado}
        onVolver={() => setVistaActiva("admin")}
        esAdmin
      />
    );
  }

  return (
    <div className="contenedor">
      <header className="header">
        <span className="header-titulo">🗳️ Panel Administrativo</span>
        <div className="header-acciones">
          <span className={`badge ${urnasCerradas ? "badge-cerrado" : "badge-abierto"}`}>
            {urnasCerradas ? "Urnas cerradas" : "Elección abierta"}
          </span>
          <button className="btn btn-secundario" onClick={() => setVistaActiva("resultados")}>
            Ver resultados
          </button>
        </div>
        <span className="cuenta-chip" title={cuenta}>
          {cuenta.slice(0, 6)}...{cuenta.slice(-4)}
        </span>
      </header>

      {(error || txExitosa) && (
        <div
          className={`alerta ${error ? "alerta-error" : "alerta-exito"}`}
          onClick={limpiarMensajes}
        >
          {error || txExitosa} <span className="alerta-cerrar">✕</span>
        </div>
      )}

      <div className="grid-dos-columnas">
        {/* Registrar candidato */}
        <div className="card">
          <h2 className="card-titulo">Registrar candidato</h2>
          {urnasCerradas ? (
            <p className="texto-apagado">No se pueden agregar candidatos con urnas cerradas.</p>
          ) : (
            <form onSubmit={handleRegistrar} className="form-fila">
              <input
                className="input"
                type="text"
                placeholder="Nombre del candidato"
                value={nombreCandidato}
                onChange={(e) => setNombreCandidato(e.target.value)}
                disabled={cargando}
              />
              <button className="btn btn-primario" type="submit" disabled={cargando || !nombreCandidato.trim()}>
                {cargando ? "..." : "Agregar"}
              </button>
            </form>
          )}

          {candidatos.length > 0 ? (
            <ul className="lista-candidatos">
              {candidatos.map((c) => (
                <li key={c.id} className="lista-item">
                  <span className="lista-num">{c.id + 1}</span>
                  {c.nombre}
                </li>
              ))}
            </ul>
          ) : (
            <p className="texto-apagado">Sin candidatos aún.</p>
          )}
        </div>

        {/* Autorizar votante */}
        <div className="card">
          <h2 className="card-titulo">Autorizar votante</h2>
          {urnasCerradas ? (
            <p className="texto-apagado">No se pueden autorizar votantes con urnas cerradas.</p>
          ) : (
            <form onSubmit={handleAutorizar} className="form-columna">
              <input
                className="input"
                type="text"
                placeholder="0x... dirección del votante"
                value={direccionVotante}
                onChange={(e) => setDireccionVotante(e.target.value)}
                disabled={cargando}
              />
              {direccionVotante && !ethers.isAddress(direccionVotante) && (
                <p className="texto-error-inline">Dirección inválida</p>
              )}
              <button
                className="btn btn-primario"
                type="submit"
                disabled={cargando || !ethers.isAddress(direccionVotante)}
              >
                {cargando ? "..." : "Autorizar"}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Cerrar urnas */}
      {!urnasCerradas && (
        <div className="card card-peligro">
          <h2 className="card-titulo">Cerrar urnas</h2>
          <p className="texto-apagado">
            Esta acción es permanente e irreversible. Finaliza la elección y congela los resultados.
          </p>
          {confirmandoCierre ? (
            <div className="fila-botones">
              <button className="btn btn-peligro" onClick={handleCerrar} disabled={cargando}>
                {cargando ? "Cerrando..." : "Sí, cerrar definitivamente"}
              </button>
              <button className="btn btn-secundario" onClick={() => setConfirmandoCierre(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <button className="btn btn-peligro" onClick={handleCerrar}>
              Cerrar urnas
            </button>
          )}
        </div>
      )}
    </div>
  );
}
