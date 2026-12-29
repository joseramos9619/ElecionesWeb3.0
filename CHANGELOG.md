# Historial de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [versionado semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Corregido

- Con las urnas cerradas, un empate se muestra como empate, con todos los candidatos empatados. Antes se anunciaba como ganador al primer candidato registrado. Sin votos, la pantalla de resultados ya no anuncia ganador (#6).
- Con un solo voto, los textos van en singular («1 voto») (#6).
- Con las urnas cerradas, quien estaba autorizado y no votó ve los resultados y un aviso de que la elección terminó, en lugar de la papeleta (#15).
- Si el contrato rechaza una operación, la web vuelve a leer la elección: si las urnas se cerraron con la papeleta abierta, pasa a los resultados con el motivo. Si ya constaba un voto anterior, dice que el último intento no se guardó (#15).

## [0.2.0] - 2026-12-29

La conexión con MetaMask es más segura y sus errores se entienden: la web comprueba la red y pide la cuenta en cada conexión. Se corrigen los avisos de seguridad críticos y altos de las dependencias. El contrato no cambia, así que no hay que volver a desplegarlo. Todavía no hay despliegue público y el voto no es secreto.

### Agregado

- Pruebas automáticas del frontend (`npm test` en `frontend/`), que no necesitan nodo ni MetaMask. Cubren qué pantalla ve cada rol, los resultados, la conexión y sus errores, y el voto (#7).
- La web comprueba que MetaMask esté en la red de la elección: avisa, ofrece cambiarla (y agregar la red local si falta) y no envía operaciones fuera de ella. Si una operación pudo enviarse sin confirmarse, avisa que hay que comprobarla en MetaMask antes de repetirla (#5).
- Botón «Salir» en la cabecera: retira el permiso de la cuenta en MetaMask y deja el equipo libre para la siguiente persona (#24).
- Antes de firmar el voto se muestra la dirección completa de la cuenta, y tras votar un recordatorio de pulsar «Salir» (#24).

### Cambiado

- Nueva variable obligatoria `VITE_CHAIN_ID` en `frontend/.env`, con la red de la elección en decimal (por ejemplo, `31337` en local). Quien ya tenga `frontend/.env` debe añadirla (#5).
- Si cambias de red en MetaMask estando conectado a la web, la sesión se cierra y la web vuelve al inicio, en lugar de recargar la página (#5). Lo mismo pasa al cambiar de cuenta, pero solo si la nueva ya tenía permiso o se retiró el permiso; con una cuenta sin permiso, la web sigue con la anterior (#24).
- «Conectar» pide la cuenta y la red en cada conexión, así que MetaMask abre una ventana más (#24, #26).
- Para `contracts/` se recomienda Node 22 o 24: Hardhat 2.30.0 declara compatibles esas versiones (#20).

### Corregido

- La web ya no muestra «Sin acceso» cuando falla la conexión. Mientras conecta, el botón indica el paso («Esperando a MetaMask...» o «Cargando la elección...»), y si falla muestra el motivo con «Reintentar» (#4).
- Los errores de conexión y de transacciones tienen mensajes claros en español: cancelar en MetaMask, una solicitud pendiente en MetaMask, una elección sin configurar, una red sin contrato y un fallo al conectar o al enviar la operación (#4).
- Si la operación se guardó pero no se pudieron actualizar los datos, la web lo indica y pide no repetirla (#4).
- Al elegir en MetaMask una cuenta que nunca se conectó a la web, la web seguía con la cuenta anterior y se podía votar con ella sin darse cuenta. «Conectar» ahora pide la cuenta cada vez (#24).
- Tras agregar la red desde la web, la cuenta no podía votar: MetaMask rechazaba el envío sin abrir ninguna ventana. La web ahora pide también el permiso de la cuenta en esa red (#26).
- Si MetaMask rechaza el envío por falta de permiso, el mensaje dice que no se envió y qué hacer, en lugar de «No pudimos confirmar la operación» (#26).

### Seguridad

- Dependencias del frontend actualizadas: `npm audit` pasa de 15 avisos (2 críticos, 7 altos y 6 moderados) a ninguno. No hay cambios en el uso de la web (#19).
- Dependencias de `contracts/` actualizadas: `npm audit` pasa de 50 avisos (2 críticos y 20 altos) a 31, ninguno crítico ni alto. Son herramientas de desarrollo y el contrato no cambia (#20).

## [0.1.0] - 2026-12-24

Primera versión. Se puede hacer una elección completa en un entorno local: registrar candidatos, autorizar votantes, votar con MetaMask y cerrar las urnas. Todavía no hay despliegue público y el voto no es secreto.

### Agregado

- Contrato `VotacionEscolar`: registro de candidatos, autorización de votantes, un voto por wallet autorizada y cierre definitivo de las urnas.
- Aplicación web con conexión a MetaMask, panel administrativo, pantalla de votación y resultados.
- Flujo de trabajo con git flow, plantillas de issues y pull requests, roadmap, bitácora y registro de decisiones.

### Corregido

- `npm run deploy:local` despliega en el nodo de `npm run node`, en lugar de una red temporal que desaparecía al terminar (#3).
- La app `contracts` de PM2 levanta el nodo local en vez de ejecutar las pruebas, y no se reinicia sola (#3).
