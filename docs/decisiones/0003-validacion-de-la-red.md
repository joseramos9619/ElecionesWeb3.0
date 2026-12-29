# 0003: Validación de la red de MetaMask

- **Fecha:** 2026-12-27
- **Estado:** Aceptada

## Contexto

La dirección del contrato no dice en qué red está. Si MetaMask está en otra red, la web podía leer otro contrato o enviar un voto a una red que no es la de la elección. MetaMask, además, cambia de red o de cuenta en cualquier momento, y la web tiene que reaccionar sin dejar una operación a medias.

## Decisión

- **Variable obligatoria `VITE_CHAIN_ID`**, en decimal (por ejemplo, `31337` o `11155111`), sin valor por defecto. Va unida a `VITE_CONTRACT_ADDRESS`: si falta o no es un entero válido, la web avisa antes de abrir MetaMask.
- **No recargar la página** al cambiar de red o de cuenta. Si hay sesión, se cierra y la web vuelve al inicio. Recargar borraría el aviso de operaciones sin confirmar, que solo vive en memoria.
- **Comprobar antes de enviar.** Antes de cada operación se pregunta a MetaMask la red y la cuenta activas. La transacción además lleva el `chainId` de la elección, porque ethers por sí solo no impide enviarla a otra red.
- **Ante la duda, avisar.** Si una operación pudo llegar a la red sin que la web lo confirme, un aviso pide comprobarla en la actividad de MetaMask antes de repetirla. El aviso va solo en memoria: no se guarda en el navegador.

## Alternativas

- **Usar `31337` por defecto.** Si alguien olvidara la variable al publicar la web, los votantes recibirían la petición de cambiar a la red local, en su propio equipo.
- **Recargar la página al cambiar de red o de cuenta**, como aconseja MetaMask. Es lo más simple, pero borra el aviso de operaciones sin confirmar.
- **Fiarse de la red del provider de ethers.** ethers detecta que la red no coincide, pero no impide el envío: la transacción sale y el error llega después. Por eso se pregunta la red a MetaMask (`eth_chainId`) antes de enviar.
- **Guardar el aviso en `sessionStorage`.** Sobreviviría a la recarga, pero dejaría guardada en el navegador la cuenta que envió la operación, algo poco deseable en un equipo compartido.

## Consecuencias

- Quien ya tenga `frontend/.env` debe añadir `VITE_CHAIN_ID`. El archivo `frontend/.env.example` ya la incluye.
- Si la persona cambia de red con la web abierta, la sesión se cierra y tiene que volver a conectar. Si cambia de cuenta, la sesión se cierra solo si la nueva ya tenía permiso o si se retiró el permiso; si no, la web sigue con la anterior (ver [0004](0004-permiso-de-la-cuenta.md)).
- Límites conocidos:
  - Recargar la página borra el aviso de operaciones sin confirmar.
  - El aviso puede salir aunque no se enviara nada, si el nodo falla justo antes de enviar.
  - El aviso podría retirarse antes de tiempo si queda una ventana de MetaMask sin firmar y se confirma otra operación. Es un razonamiento a partir del código, no reproducido; relacionado con el #17.
  - El identificador de la red no distingue dos nodos locales con `31337`.
  - Si en MetaMask se elige una cuenta que nunca se conectó a la web, la web sigue con la anterior hasta «Salir», recargar la página o conectar de nuevo (#24). Desde el #24 se conecta pidiendo la cuenta cada vez: ver [0004](0004-permiso-de-la-cuenta.md).
- Lo probado en el #5: un nodo de Hardhat real y una wallet simulada en las pruebas. La extensión real de MetaMask se probó después, en el #24 y el #26 (ver 0004).
