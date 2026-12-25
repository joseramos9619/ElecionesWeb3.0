import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import ResultadosView from "./ResultadosView";

const NOMBRES = ["Ana", "Beto", "Carla"];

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

test("con las urnas cerradas anuncia como ganador al más votado", () => {
  mostrarResultados([1, 3, 2], { urnasCerradas: true });

  expect(screen.getByRole("heading", { name: "Beto" })).toBeInTheDocument();
  expect(anuncioGanador()).toHaveTextContent("3 votos");
  expect(screen.getByText("6 votos totales")).toBeInTheDocument();
});

test("con las urnas abiertas muestra el conteo sin anunciar ganador", () => {
  mostrarResultados([1, 3], { urnasCerradas: false });

  expect(screen.getByText("4 votos totales")).toBeInTheDocument();
  expect(anuncioGanador()).not.toBeInTheDocument();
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

// Error conocido (#6): hoy se anuncia un ganador. Al arreglarlo, esta prueba
// se pondrá en rojo: quitar entonces `.fails`.
test.fails("con empate no anuncia un único ganador (#6)", () => {
  mostrarResultados([2, 2, 1], { urnasCerradas: true });

  expect(anuncioGanador()).not.toBeInTheDocument();
});

// Error conocido (#6): hoy se anuncia un ganador. Al arreglarlo, esta prueba
// se pondrá en rojo: quitar entonces `.fails`.
test.fails("sin votos no anuncia ganador (#6)", () => {
  mostrarResultados([0, 0], { urnasCerradas: true });

  expect(anuncioGanador()).not.toBeInTheDocument();
});
