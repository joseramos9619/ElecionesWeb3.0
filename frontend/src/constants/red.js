// Solo un entero decimal. Sin valor por defecto: va unido a la dirección del contrato
const valor = import.meta.env.VITE_CHAIN_ID ?? "";
export const CHAIN_ID =
  /^[1-9]\d*$/.test(valor) && Number.isSafeInteger(Number(valor)) ? Number(valor) : null;

const NOMBRES = { 31337: "Hardhat local", 11155111: "Sepolia" };

// Se usa en frases como "la red Sepolia" o "la red 137"
export const NOMBRE_RED = NOMBRES[CHAIN_ID] ?? String(CHAIN_ID);
