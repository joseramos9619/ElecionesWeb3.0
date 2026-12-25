import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Cada prueba empieza sin restos de la anterior: ni DOM, ni espías, ni variables de entorno, ni wallet
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  delete window.ethereum;
});
