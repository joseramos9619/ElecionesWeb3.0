# 0005: Seguir en Hardhat 2 y corregir las dependencias indirectas

- **Fecha:** 2026-12-29
- **Estado:** Aceptada

## Contexto

`npm audit` daba 50 avisos en `contracts/`: 2 críticos, 20 altos, 14 moderados y 14 bajos. Todos están en herramientas de desarrollo. Con `npm audit --omit=dev` no queda ninguno, así que el contrato desplegado no se ve afectado (#20).

`npm audit fix` sin `--force` eliminó los críticos y dejó 7 altos, por `lodash`, `serialize-javascript` y `tmp`. Para arreglar esos, npm propone cambiar de versión mayor.

## Decisión

- **Seguir en Hardhat 2 (2.30.0).** La migración a Hardhat 3 se hace en #28, antes del despliegue en Sepolia (#9). El [soporte de Hardhat 2](https://hardhat.org/docs/reference/hardhat-2-end-of-life) termina con el hardfork Hegota o el 1 de junio de 2027, lo que ocurra antes.
- **Forzar versiones corregidas de las dependencias indirectas** con `overrides` en `contracts/package.json`: `lodash` ^4.18.1, `serialize-javascript` ^7.1.3 y `tmp` ^0.2.7. Se retiran al migrar a Hardhat 3.
- **Usar solo versiones publicadas hace al menos una semana.** La instalación se hizo con `--before=2026-12-22`.

## Alternativas

- **`npm audit fix --force`.** Instala `@nomicfoundation/hardhat-toolbox` 7.0.0, que según su README no funciona ni con Hardhat 2 ni con Hardhat 3.
- **Migrar ya a Hardhat 3.** En una copia pasaron las 27 pruebas, pero quedaban 13 altos por `zod`, y el cambio toca la configuración, los scripts, las pruebas y la versión mínima de Node.
- **Dejar los 7 altos.** Los avisos nuevos de esas mismas dependencias se mezclarían con los que ya existen.

## Consecuencias

- Quedan 0 críticos y 0 altos: 10 moderados y 21 bajos, todos en herramientas de desarrollo.
- El ABI y el bytecode del contrato no cambian, así que no hace falta volver a desplegar.
- Los `overrides` fuerzan versiones fuera de los rangos que piden `mocha`, `solc` e `ignition-core`. Hay que revisarlos y repetir las pruebas al actualizar Hardhat.
- Hardhat 2.30.0 declara compatibles Node 22 y 24. En Node 20 las pruebas pasan con un aviso de versión no soportada; también pasan en Node 26. En Node 18 fallan las pruebas en paralelo, y esa versión no está admitida.
- Dependabot solo analiza `main`, así que sus alertas se cierran al publicar una versión.
- Lo probado: instalación limpia, compilación desde cero, 27 pruebas en modo normal y en paralelo con Node 20, 22 y 26, y nodo y despliegue en local. No probado: Sepolia y Node 24. La cobertura se ejecutó solo en una copia anterior, con los mismos `overrides`.
