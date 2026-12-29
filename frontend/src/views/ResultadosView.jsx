import CuentaActiva from "./CuentaActiva";

const AVATARES = ["🎓", "📚", "🏆", "🌟", "🎯", "💡", "🔬", "🎨"];

export default function ResultadosView({ estado, onVolver, votoReciente }) {
  const { cuenta, candidatos, urnasCerradas, salir } = estado;

  const totalVotos = candidatos.reduce((s, c) => s + c.votos, 0);
  const maxVotos = Math.max(...candidatos.map((c) => c.votos), 1);
  const ganador = urnasCerradas
    ? candidatos.reduce((g, c) => (c.votos > (g?.votos ?? -1) ? c : g), null)
    : null;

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

      {votoReciente && (
        <>
          <div className="alerta alerta-exito">
            ¡Tu voto fue registrado en la blockchain! Los resultados se actualizan en tiempo real.
          </div>
          <p className="nota nota-centro">Si compartes este equipo, pulsa «Salir» antes de dejarlo.</p>
        </>
      )}

      {ganador && (
        <div className="card card-ganador">
          <span className="ganador-corona">👑</span>
          <h2 className="ganador-nombre">{ganador.nombre}</h2>
          <p className="ganador-votos">{ganador.votos} votos — Ganador oficial</p>
        </div>
      )}

      <div className="card">
        <div className="resultados-header">
          <h2 className="card-titulo">Conteo de votos</h2>
          <span className="total-votos">{totalVotos} votos totales</span>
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
                const esElGanador = ganador?.id === c.id;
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
