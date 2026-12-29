# 0004: Permiso de la cuenta en MetaMask

- **Fecha:** 2026-12-29
- **Estado:** Aceptada

## Contexto

MetaMask da permiso a una web por cuenta y, además, red por red. Si la persona elige en MetaMask una cuenta que nunca se conectó a la web, MetaMask no avisa a la web (no hay evento `accountsChanged`) y `eth_accounts` sigue devolviendo la cuenta anterior. La web seguía con esa cuenta y se podía votar con ella sin darse cuenta (#24). En un equipo compartido, esa cuenta puede ser de otra persona.

Además, al agregar la red desde la web, MetaMask deja la cuenta sin permiso en esa red. El envío se rechaza con el código 4100 y no se abre ninguna ventana. La papeleta aparece, pero el voto no puede enviarse (#26).

## Decisión

- **Retirar y volver a pedir el permiso en cada conexión.** «Conectar» llama a `wallet_revokePermissions` para `eth_accounts` y después a `wallet_requestPermissions` con `eth_accounts` y `endowment:permitted-chains` para la red de la elección. MetaMask abre su ventana cada vez y la persona elige la cuenta.
- **Pedir la cuenta y la red en la misma solicitud.** Así la cuenta queda con permiso en la red. «Conectar» no agrega la red: eso solo lo hace «Cambiar a la red…», y después vuelve a pedir el permiso de la cuenta en ella.
- **No usar `eth_requestAccounts` si la wallet conserva una cuenta.** Si la solicitud con la red falla y la wallet aún tiene una cuenta, se pide solo el permiso de la cuenta, porque `eth_requestAccounts` no abriría ventana. Solo si no queda ninguna cuenta se usa `eth_requestAccounts`.
- **«Salir»** retira el permiso de la cuenta y deja la web sin sesión. Si la wallet no confirma que lo retiró, la web lo dice y pide desconectar la web desde MetaMask.
- **Dirección completa antes de firmar.** La papeleta muestra la dirección completa de la cuenta que va a votar. Tras votar, un recordatorio pide pulsar «Salir» si el equipo es compartido.
- La comprobación de [0003](0003-validacion-de-la-red.md) sigue vigente: antes de enviar se comprueba que la cuenta activa es la de la sesión.

## Alternativas

- **Solo `wallet_requestPermissions`.** Según el código de MetaMask, propone la cuenta que ya tenía permiso, así que no evita el caso de #24.
- **Solo `eth_requestAccounts`.** No abre ventana si ya hay una cuenta conectada. Además, en la prueba con MetaMask real no dio permiso en Sepolia, y el envío se rechazaba con el código 4100.
- **`wallet_getPermissions` para decidir si hace falta pedir la red.** Listaba la red aunque faltaba el permiso, así que no detectaba el problema de #26.
- **Un botón «Cambiar de cuenta» aparte.** «Conectar» seguiría usando la cuenta anterior sin preguntar, con el mismo problema.

## Consecuencias

- Cada conexión abre una ventana más de MetaMask, también al recargar la página.
- Conectar en una pestaña cierra la sesión de las demás pestañas de la web, porque la retirada del permiso emite `accountsChanged` a todas.
- Las wallets que no admiten estos métodos pueden no reconectar o, si no siguen el estándar, entrar sin preguntar.
- Si nadie pulsa «Salir», la sesión sigue abierta en la pestaña: quien llegue después puede ver la papeleta y, si MetaMask sigue desbloqueado, votar con esa cuenta.
- «Saliendo...» se queda en el botón mientras la wallet no responde. La web no tiene tiempo límite para esa espera.
- Límites conocidos:
  - Con una cuenta sin permiso, la web sigue con la anterior hasta que se pulse «Salir», se recargue la página o se conecte de nuevo.
  - No se ha probado con wallets distintas de MetaMask, ni en el móvil.
- Lo probado: MetaMask 13.61.1 real con un nodo local y un perfil temporal, según la [bitácora del 2026-12-29](../bitacora.md). En Sepolia se comprobó a mano el permiso, sin enviar nada. Los avisos «no pudimos confirmar que MetaMask se desconectara» y «Tu wallet sigue conectada con la cuenta anterior» se comprobaron solo con la wallet simulada.
