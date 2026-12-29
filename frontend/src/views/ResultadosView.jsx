import CuentaActiva from "./CuentaActiva";

const AVATARES = ["🎓", "📚", "🏆", "🌟", "🎯", "💡", "🔬", "🎨"];

function textoVotos(n) {
  return n === 1 ? "1 voto" : `${n} votos`;
}

export default function ResultadosView({ estado, onVolver, votoReciente, sinVotar }) {
  const { cuenta, candidatos, urnasCerradas, error, txExitosa, limpiarMensajes, salir } = estado;

  const totalVotos = candidatos.reduce((s, c) => s + c.votos, 0);
  const maxVotos = Math.max(...candidatos.map((c) => c.votos), 1);
  // maxVotos es 1 como mínimo: sin votos, nadie encabeza el conteo
  const ganadores = urnasCerradas ? candidatos.filter((c) => c.votos === maxVotos) : [];

  return (
    <div className="contenedor">
      <header className="header">
        <span className="header-titulo">📊 Resultados en vivo</span>
        <div className="header-acciones">
          <span className={`badge ${urnasCerradas ? "badge-cerrado" : "badge-abierto"}`}>
            {urnasCerradas ? "Elección cerrada" : "Votación en curso"}
          </span>
          {onVolver && (
            <button className="btn btn-secundario" onClick={onVolver}>
              ← Panel admin
            </button>
          )}
        </div>
        <CuentaActiva cuenta={cuenta} onSalir={salir} />
      </header>

      {sinVotar && (
        <>
          {/* Puede ser el aviso de una operación que quizá se envió: no debe perderse */}
          {error && (
            <div className="alerta alerta-error" onClick={limpiarMensajes}>
              {error} <span className="alerta-cerrar">✕</span>
            </div>
          )}
          {/* Recién votado, la lectura puede llegar sin ese voto si el nodo va atrasado */}
          {txExitosa ? (
            <div className="alerta alerta-exito">{txExitosa}</div>
          ) : (
            <p className="instruccion">
              La elección terminó y no consta ningún voto de esta cuenta. Ya no se puede votar; estos son los resultados.
            </p>
          )}
        </>
      )}

      {votoReciente && (
        <>
          {/* Con error, el voto que consta es uno anterior: no se da por bueno el último intento */}
          {error ? (
            <>
              <div className="alerta alerta-error">{error}</div>
              <p className="instruccion">
                Ya constaba un voto de esta cuenta en la blockchain. Este último intento no se guardó.
              </p>
            </>
          ) : (
            <div className="alerta alerta-exito">
              ¡Tu voto fue registrado en la blockchain! Los resultados se actualizan en tiempo real.
            </div>
          )}
          <p className="nota nota-centro">Si compartes este equipo, pulsa «Salir» antes de dejarlo.</p>
        </>
      )}

      {ganadores.length === 1 && (
        <div className="card card-ganador">
          <span className="ganador-corona" aria-hidden="true">👑</span>
          <h2 className="ganador-nombre">{ganadores[0].nombre}</h2>
          <p className="ganador-votos">{textoVotos(maxVotos)} — Ganador oficial</p>
        </div>
      )}

      {ganadores.length > 1 && (
        <div className="card card-ganador">
          <span className="ganador-corona" aria-hidden="true">🤝</span>
          <h2 className="ganador-nombre">Empate entre {ganadores.length} candidatos</h2>
          <ul className="lista-candidatos">
            {ganadores.map((c) => (
              <li key={c.id} className="lista-item">
                {c.nombre}
              </li>
            ))}
          </ul>
          <p className="ganador-votos">{textoVotos(maxVotos)} cada uno</p>
        </div>
      )}

      {urnasCerradas && ganadores.length === 0 && (
        <div className="card">
          <p className="texto-apagado">Las urnas se cerraron sin votos, así que no hay ganador.</p>
        </div>
      )}

      <div className="card">
        <div className="resultados-header">
          <h2 className="card-titulo">Conteo de votos</h2>
          <span className="total-votos">
            {totalVotos === 1 ? "1 voto total" : `${totalVotos} votos totales`}
          </span>
        </div>

        {candidatos.length === 0 ? (
          <p className="texto-apagado">Sin candidatos registrados.</p>
        ) : (
          <div className="barras-contenedor">
            {candidatos
              .slice()
              .sort((a, b) => b.votos - a.votos)
              .map((c, i) => {
                const porcentaje = totalVotos > 0 ? Math.round((c.votos / totalVotos) * 100) : 0;
                const esElGanador = ganadores.includes(c);
                return (
                  <div key={c.id} className="barra-fila">
                    <div className="barra-etiqueta">
                      <span className="barra-avatar">{AVATARES[i % AVATARES.length]}</span>
                      <span className={`barra-nombre ${esElGanador ? "barra-nombre-ganador" : ""}`}>
                        {c.nombre}
                      </span>
                    </div>
                    <div className="barra-pista">
                      <div
                        className={`barra-relleno ${esElGanador ? "barra-relleno-ganador" : ""}`}
                        style={{ width: `${(c.votos / maxVotos) * 100}%` }}
                      />
                    </div>
                    <span className="barra-stat">
                      {c.votos} <span className="barra-porcentaje">({porcentaje}%)</span>
                    </span>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {!urnasCerradas && (
        <p className="nota nota-centro">
          Los resultados se actualizan al recargar la página. Las urnas siguen abiertas.
        </p>
      )}
    </div>
  );
}
