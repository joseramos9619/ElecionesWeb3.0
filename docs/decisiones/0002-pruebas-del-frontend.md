# 0002: Pruebas del frontend con una wallet simulada

- **Fecha:** 2026-12-25
- **Estado:** Aceptada

## Contexto

El frontend no tenía pruebas automáticas. La conexión con MetaMask, los errores de conexión y de transacciones y el voto dependen de la wallet y de las respuestas del contrato. Probarlos a mano exige un nodo local, la extensión y varias cuentas. Además hay dos errores conocidos (#6 y #15) que hay que documentar sin dejar la suite en rojo.

## Decisión

- Usar Vitest con jsdom y Testing Library. La configuración está en `frontend/vite.config.js` y `frontend/src/pruebas/configurar.js`.
- Simular solo `window.ethereum` (`frontend/src/pruebas/wallet.js`). ethers y el ABI copiado en `constants/contrato.js` son los reales, así que los errores son los que ethers genera de verdad. La wallet simulada no aplica las reglas del contrato: esas se prueban en `contracts/`.
- Fijar la dirección del contrato en la configuración de Vitest, para que el resultado no dependa de `frontend/.env`.
- Documentar los errores conocidos con `test.fails`. Cada una de esas pruebas tiene una sola aserción y va acompañada de una prueba normal con el mismo montaje. Al arreglar el error, la prueba falla y hay que quitar `.fails`.

## Alternativas

- **Nodo real de Hardhat.** Sería más fiel, pero cada ejecución necesitaría un nodo levantado con el contrato desplegado, y las pruebas dependerían del puerto 8545 y del estado de la cadena. Las reglas del contrato ya tienen sus pruebas en `contracts/`.
- **Simular `useContrato`.** Las pruebas no tocarían la conexión ni las transacciones, que son justo lo que se quiere cubrir.
- **`test.todo` o afirmar el comportamiento actual.** `test.todo` no ejecuta nada. Afirmar el comportamiento actual daría por correcto el error.

## Consecuencias

- `npm test` en `frontend/` no necesita nodo, MetaMask ni `.env`. Requiere Node 22.22.2 o superior de la rama 22, 24.15 o superior de la 24, o 26 o superior, que son las versiones que piden jsdom 31 y Vitest 5.
- Los fallos esperados aparecen aparte en el resultado y no ponen la suite en rojo.
- No cubren:
  - La extensión real de MetaMask.
  - Las reglas del contrato, que van en `contracts/`.
  - Que el ABI copiado coincida con el contrato: si cambia el contrato y no el ABI, siguen pasando.
  - La recarga de la página al cambiar de cuenta en MetaMask.
