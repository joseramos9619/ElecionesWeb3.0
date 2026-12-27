import { NOMBRE_RED } from "../constants/red";

export default function ConectarView({ onConectar, error, avisoOperacion, otraRed, pasoConexion }) {
  let textoBoton = error ? "Reintentar" : "Conectar con MetaMask";
  if (otraRed) textoBoton = `Cambiar a la red ${NOMBRE_RED}`;
  if (pasoConexion === "wallet") textoBoton = "Esperando a MetaMask...";
  if (pasoConexion === "contrato") textoBoton = "Cargando la elección...";

  // Si el último intento falló, se explica el fallo; el botón sigue ofreciendo el cambio de red
  const mensaje =
    error ?? (otraRed && `MetaMask está en otra red. Esta elección usa la red ${NOMBRE_RED}.`);

  return (
    <div className="pantalla-centrada">
      <div className="card card-grande">
        <div className="logo-urna">🗳️</div>
        <h1 className="titulo-principal">Elecciones Escolares</h1>
        <p className="subtitulo">
          Sistema de votación transparente y verificable en blockchain
        </p>
        <button
          className="btn btn-primario btn-grande"
          onClick={onConectar}
          disabled={pasoConexion !== null}
        >
          {textoBoton}
        </button>
        {avisoOperacion && <p className="mensaje-error" role="alert">{avisoOperacion}</p>}
        {mensaje && <p className="mensaje-error" role="alert">{mensaje}</p>}
        <p className="nota">
          Necesitas MetaMask instalado y tu wallet autorizada por el administrador.
        </p>
      </div>
    </div>
  );
}
