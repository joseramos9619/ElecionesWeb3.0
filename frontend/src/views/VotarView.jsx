import { useState } from "react";
import { ethers } from "ethers";
import CuentaActiva from "./CuentaActiva";
import ResultadosView from "./ResultadosView";

const AVATARES = ["🎓", "📚", "🏆", "🌟", "🎯", "💡", "🔬", "🎨"];

export default function VotarView({ estado }) {
  const { cuenta, candidatos, cargando, error, txExitosa, yaVoto, urnasCerradas, emitirVoto, limpiarMensajes, salir } = estado;
  const [seleccionado, setSeleccionado] = useState(null);
  const [confirmando, setConfirmar] = useState(false);

  if (yaVoto) {
    return <ResultadosView estado={estado} votoReciente />;
  }

  if (urnasCerradas) {
    return <ResultadosView estado={estado} sinVotar />;
  }

  const handleConfirmar = async () => {
    if (seleccionado === null) return;
    await emitirVoto(seleccionado);
  };

  return (
    <div className="contenedor">
      <header className="header">
        <span className="header-titulo">🗳️ Emite tu voto</span>
        <CuentaActiva cuenta={cuenta} onSalir={salir} />
      </header>

      {(error || txExitosa) && (
        <div
          className={`alerta ${error ? "alerta-error" : "alerta-exito"}`}
          onClick={limpiarMensajes}
        >
          {error || txExitosa} <span className="alerta-cerrar">✕</span>
        </div>
      )}

      {candidatos.length === 0 ? (
        <div className="card pantalla-centrada-contenido">
          <p className="texto-apagado">El administrador aún no ha registrado candidatos.</p>
        </div>
      ) : (
        <>
          <p className="instruccion">Selecciona un candidato y confirma tu voto. Esta acción es irreversible.</p>
          <div className="grid-candidatos">
            {candidatos.map((c, i) => (
              <button
                key={c.id}
                className={`card-candidato ${seleccionado === c.id ? "card-candidato-activo" : ""}`}
                onClick={() => { setSeleccionado(c.id); setConfirmar(false); }}
                disabled={cargando}
              >
                <span className="candidato-avatar">{AVATARES[i % AVATARES.length]}</span>
                <span className="candidato-nombre">{c.nombre}</span>
                {seleccionado === c.id && <span className="candidato-check">✓</span>}
              </button>
            ))}
          </div>

          {seleccionado !== null && (
            <div className="panel-confirmacion">
              <p>
                Votarás por: <strong>{candidatos.find((c) => c.id === seleccionado)?.nombre}</strong>
              </p>
              <div>
                <p>Votarás con la cuenta:</p>
                <p className="cuenta-completa">{ethers.getAddress(cuenta)}</p>
                <p className="nota">Si no es la tuya, pulsa «Salir» y conecta la tuya.</p>
              </div>
              {!confirmando ? (
                <button className="btn btn-primario btn-grande" onClick={() => setConfirmar(true)}>
                  Confirmar voto
                </button>
              ) : (
                <div className="fila-botones">
                  <button className="btn btn-primario" onClick={handleConfirmar} disabled={cargando}>
                    {cargando ? "Procesando en blockchain..." : "Firmar y emitir"}
                  </button>
                  <button className="btn btn-secundario" onClick={() => setConfirmar(false)} disabled={cargando}>
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
