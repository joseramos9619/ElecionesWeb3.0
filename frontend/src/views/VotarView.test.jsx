import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import VotarView from "./VotarView";

// Muestra la vista a un votante que todavía no ha votado
function mostrarVotacion() {
  const candidatos = [{ id: 0, nombre: "Ana", votos: 0 }];
  const estado = { cuenta: "0x" + "a".repeat(40), candidatos, urnasCerradas: false, yaVoto: false };
  render(<VotarView estado={estado} />);
}

test("con las urnas abiertas se puede elegir candidato", async () => {
  mostrarVotacion();

  await userEvent.click(screen.getByRole("button", { name: /Ana/ }));

  expect(screen.getByRole("button", { name: "Confirmar voto" })).toBeInTheDocument();
});
