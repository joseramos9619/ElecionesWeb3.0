import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import App from "./App";
import { ADMIN, VOTANTE, simularWallet } from "./pruebas/wallet";

const botonConectar = () => screen.getByRole("button", { name: "Conectar con MetaMask" });

// Abre la app con la wallet simulada y pulsa el botón de conectar
async function conectar(cuenta, eleccion) {
  simularWallet({ cuenta, eleccion: { obtenerCandidatos: [[0, "Ana", 0]], ...eleccion } });
  render(<App />);
  await userEvent.click(botonConectar());
}

const titulo = (texto) => screen.findByText(texto);

test("sin conectar muestra el botón y no pide nada a la wallet", () => {
  const wallet = simularWallet();
  render(<App />);

  expect(botonConectar()).toBeEnabled();
  expect(wallet.pedidos).toEqual([]);
});

test("el admin ve su panel", async () => {
  await conectar(ADMIN);

  expect(await titulo(/Panel Administrativo/)).toBeInTheDocument();
});

test("el admin autorizado para votar sigue viendo su panel", async () => {
  await conectar(ADMIN, { votantesAutorizados: true });

  expect(await titulo(/Panel Administrativo/)).toBeInTheDocument();
});

test("el votante autorizado ve la papeleta", async () => {
  await conectar(VOTANTE, { votantesAutorizados: true });

  expect(await titulo(/Emite tu voto/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Ana/ })).toBeEnabled();
});

test("quien ya votó ve los resultados", async () => {
  await conectar(VOTANTE, { votantesAutorizados: true, yaVoto: true });

  expect(await titulo(/Resultados en vivo/)).toBeInTheDocument();
});

test("la wallet sin autorizar ve «Sin acceso»", async () => {
  await conectar(VOTANTE);

  expect(await titulo("Sin acceso")).toBeInTheDocument();
});

const AVISO_SIN_VOTO =
  "La elección terminó y no consta ningún voto de esta cuenta. Ya no se puede votar; estos son los resultados.";

test("con las urnas cerradas, el votante que no votó ve los resultados (#15)", async () => {
  await conectar(VOTANTE, { votantesAutorizados: true, urnasCerradas: true });

  expect(await screen.findByRole("heading", { name: "Conteo de votos" })).toBeInTheDocument();
  expect(screen.getByText("Ana", { selector: ".barra-nombre" })).toBeInTheDocument();
  expect(screen.getByText(AVISO_SIN_VOTO)).toBeInTheDocument();
  expect(screen.queryByText(/Emite tu voto/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Ana/ })).not.toBeInTheDocument();
  expect(screen.queryByText(/Tu voto fue registrado/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Si compartes este equipo/)).not.toBeInTheDocument();
});

test("con las urnas cerradas, quien ya votó ve que su voto consta", async () => {
  await conectar(VOTANTE, { votantesAutorizados: true, urnasCerradas: true, yaVoto: true });

  expect(await screen.findByText(/Tu voto fue registrado/)).toBeInTheDocument();
  expect(screen.queryByText(AVISO_SIN_VOTO)).not.toBeInTheDocument();
});
