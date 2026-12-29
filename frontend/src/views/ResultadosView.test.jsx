import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import App from "../App";
import { ADMIN, VOTANTE, simularWallet } from "../pruebas/wallet";
import ResultadosView from "./ResultadosView";

const NOMBRES = ["Ana", "Beto", "Carla", "Diego"];

// Muestra la vista con un candidato por cada número de votos recibido
function mostrarResultados(votos, { urnasCerradas }) {
  const candidatos = votos.map((v, id) => ({ id, nombre: NOMBRES[id], votos: v }));
  const estado = { cuenta: "0x" + "a".repeat(40), candidatos, urnasCerradas };
  render(<ResultadosView estado={estado} />);
}

const anuncioGanador = () => screen.queryByText(/Ganador oficial/);

// Fila del conteo de un candidato (su nombre puede salir también en la tarjeta del ganador)
const filaDe = (nombre) =>
  screen.getByText(nombre, { selector: ".barra-nombre" }).closest(".barra-fila");

const tituloEmpate = () => screen.queryByRole("heading", { name: /Empate/ });
const nombresEmpatados = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((li) => li.textContent);

const SIN_VOTOS = "Las urnas se cerraron sin votos, así que no hay ganador.";

// Nombres resaltados en el conteo; cada uno debe tener también su barra resaltada
function resaltados() {
  const nombres = [...document.querySelectorAll(".barra-nombre-ganador")];
  expect(document.querySelectorAll(".barra-relleno-ganador")).toHaveLength(nombres.length);
  return nombres.map((n) => n.textContent);
}

test("con las urnas cerradas anuncia como ganador al más votado", () => {
  mostrarResultados([1, 3, 2], { urnasCerradas: true });

  expect(screen.getByRole("heading", { name: "Beto" })).toBeInTheDocument();
  expect(anuncioGanador()).toHaveTextContent("3 votos — Ganador oficial");
  expect(screen.getByText("6 votos totales")).toBeInTheDocument();
  expect(tituloEmpate()).not.toBeInTheDocument();
  expect(resaltados()).toEqual(["Beto"]);
  // El aviso de quien no votó solo sale con `sinVotar`
  expect(screen.queryByText(/no consta ningún voto/)).not.toBeInTheDocument();
});

test("con un solo voto lo anuncia en singular", () => {
  mostrarResultados([1], { urnasCerradas: true });

  expect(anuncioGanador()).toHaveTextContent("1 voto — Ganador oficial");
  expect(screen.getByText("1 voto total")).toBeInTheDocument();
  expect(tituloEmpate()).not.toBeInTheDocument();
});

test.each([
  { votos: [1, 3] },
  { votos: [2, 2] },
])("con las urnas abiertas no anuncia resultado ($votos)", ({ votos }) => {
  mostrarResultados(votos, { urnasCerradas: false });

  expect(screen.getByText("4 votos totales")).toBeInTheDocument();
  expect(anuncioGanador()).not.toBeInTheDocument();
  expect(tituloEmpate()).not.toBeInTheDocument();
  expect(screen.queryByText(SIN_VOTOS)).not.toBeInTheDocument();
  expect(resaltados()).toEqual([]);
});

test("con empate cuenta los votos y porcentajes de cada candidato", () => {
  mostrarResultados([2, 2, 1], { urnasCerradas: true });

  expect(screen.getByText("5 votos totales")).toBeInTheDocument();
  expect(filaDe("Ana")).toHaveTextContent("2 (40%)");
  expect(filaDe("Beto")).toHaveTextContent("2 (40%)");
  expect(filaDe("Carla")).toHaveTextContent("1 (20%)");
});

test("sin votos muestra a todos los candidatos en cero", () => {
  mostrarResultados([0, 0], { urnasCerradas: true });

  expect(screen.getByText("0 votos totales")).toBeInTheDocument();
  expect(filaDe("Ana")).toHaveTextContent("0 (0%)");
  expect(filaDe("Beto")).toHaveTextContent("0 (0%)");
});

test("con empate anuncia a los empatados y no a un único ganador", () => {
  mostrarResultados([2, 2, 1], { urnasCerradas: true });

  expect(screen.getByRole("heading", { name: "Empate entre 2 candidatos" })).toBeInTheDocument();
  expect(nombresEmpatados()).toEqual(["Ana", "Beto"]);
  expect(screen.getByText("2 votos cada uno")).toBeInTheDocument();
  expect(anuncioGanador()).not.toBeInTheDocument();
  expect(resaltados()).toEqual(["Ana", "Beto"]);
});

test("con empate a la cabeza deja fuera al que va detrás, aunque sea el primero", () => {
  mostrarResultados([1, 3, 3, 3], { urnasCerradas: true });

  expect(screen.getByRole("heading", { name: "Empate entre 3 candidatos" })).toBeInTheDocument();
  expect(nombresEmpatados()).toEqual(["Beto", "Carla", "Diego"]);
  expect(resaltados()).toEqual(["Beto", "Carla", "Diego"]);
});

test("con empate a un voto lo dice en singular", () => {
  mostrarResultados([1, 1, 1], { urnasCerradas: true });

  expect(screen.getByText("1 voto cada uno")).toBeInTheDocument();
});

test.each([
  { votos: [0] },
  { votos: [0, 0] },
  { votos: [] },
])("sin votos no anuncia ganador ni empate ($votos)", ({ votos }) => {
  mostrarResultados(votos, { urnasCerradas: true });

  expect(screen.getByText(SIN_VOTOS)).toBeInTheDocument();
  expect(anuncioGanador()).not.toBeInTheDocument();
  expect(tituloEmpate()).not.toBeInTheDocument();
  expect(resaltados()).toEqual([]);
  if (votos.length === 0) {
    expect(screen.getByText("Sin candidatos registrados.")).toBeInTheDocument();
  }
});

describe("recordatorio de salir (#24)", () => {
  const RECORDATORIO = "Si compartes este equipo, pulsa «Salir» antes de dejarlo.";
  const pulsar = (nombre) => userEvent.click(screen.getByRole("button", { name: nombre }));

  async function entrar({ cuenta = VOTANTE, eleccion, alEnviar } = {}) {
    simularWallet({
      cuenta,
      alEnviar,
      eleccion: { obtenerCandidatos: [[0, "Ana", 1]], votantesAutorizados: true, ...eleccion },
    });
    render(<App />);
    await pulsar("Conectar con MetaMask");
  }

  test("aparece al terminar de votar", async () => {
    await entrar({ alEnviar: (wallet) => (wallet.eleccion.yaVoto = true) });
    await screen.findByText(/Emite tu voto/);
    expect(screen.queryByText(RECORDATORIO)).not.toBeInTheDocument();

    await pulsar(/Ana/);
    await pulsar("Confirmar voto");
    await pulsar("Firmar y emitir");

    expect(await screen.findByText(RECORDATORIO)).toBeInTheDocument();
    expect(screen.getByText(/Tu voto fue registrado/)).toBeInTheDocument();
  });

  test("aparece a quien entra habiendo votado", async () => {
    await entrar({ eleccion: { yaVoto: true } });

    expect(await screen.findByText(RECORDATORIO)).toBeInTheDocument();
  });

  test("no aparece al administrador, aunque conste que votó", async () => {
    await entrar({ cuenta: ADMIN, eleccion: { yaVoto: true } });
    await userEvent.click(await screen.findByRole("button", { name: "Ver resultados" }));

    expect(screen.getByText("Conteo de votos")).toBeInTheDocument();
    expect(screen.queryByText(RECORDATORIO)).not.toBeInTheDocument();
  });
});
