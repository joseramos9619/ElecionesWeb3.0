import { useContrato } from "./hooks/useContrato";
import ConectarView from "./views/ConectarView";
import AdminView from "./views/AdminView";
import VotarView from "./views/VotarView";
import "./App.css";

export default function App() {
  const estado = useContrato();
  const { cuenta, esAdmin, estaAutorizado, yaVoto, error, avisoOperacion, pasoConexion, avisoSalida, otraRed, conectarWallet, cambiarRed, salir } = estado;

  if (!cuenta) {
    return (
      <ConectarView
        onConectar={otraRed ? cambiarRed : conectarWallet}
        error={error}
        avisoOperacion={avisoOperacion}
        otraRed={otraRed}
        pasoConexion={pasoConexion}
        avisoSalida={avisoSalida}
        onSalir={salir}
      />
    );
  }

  if (esAdmin) {
    return <AdminView estado={estado} />;
  }

  if (estaAutorizado || yaVoto) {
    return <VotarView estado={estado} />;
  }

  return (
    <div className="pantalla-centrada">
      <div className="card card-grande">
        <div className="logo-urna">🔒</div>
        <h2 className="titulo-principal">Sin acceso</h2>
        <p className="subtitulo">
          Tu wallet no está autorizada para votar en esta elección.
        </p>
        <p className="cuenta-chip-grande" title={cuenta}>
          {cuenta.slice(0, 10)}...{cuenta.slice(-6)}
        </p>
        <p className="nota">
          Comunica esta dirección al administrador para que te autorice.
        </p>
        <p className="nota">¿No es tu cuenta? Sal y conecta la tuya.</p>
        <button type="button" className="btn btn-secundario" onClick={salir}>
          Salir
        </button>
      </div>
    </div>
  );
}
