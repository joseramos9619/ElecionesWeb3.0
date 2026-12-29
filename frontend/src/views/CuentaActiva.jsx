// Cuenta de la sesión y botón para dejar libre el equipo
export default function CuentaActiva({ cuenta, onSalir }) {
  return (
    <div className="header-acciones">
      <span className="cuenta-chip" title={cuenta}>
        {cuenta.slice(0, 6)}...{cuenta.slice(-4)}
      </span>
      <button type="button" className="btn btn-secundario" onClick={onSalir}>
        Salir
      </button>
    </div>
  );
}
