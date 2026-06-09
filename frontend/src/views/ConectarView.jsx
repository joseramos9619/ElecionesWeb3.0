export default function ConectarView({ onConectar, error }) {
  return (
    <div className="pantalla-centrada">
      <div className="card card-grande">
        <div className="logo-urna">🗳️</div>
        <h1 className="titulo-principal">Elecciones Escolares</h1>
        <p className="subtitulo">
          Sistema de votación transparente y verificable en blockchain
        </p>
        <button className="btn btn-primario btn-grande" onClick={onConectar}>
          Conectar con MetaMask
        </button>
        {error && <p className="mensaje-error">{error}</p>}
        <p className="nota">
          Necesitas MetaMask instalado y tu wallet autorizada por el administrador.
        </p>
      </div>
    </div>
  );
}
