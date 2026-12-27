# Historial de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [versionado semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Agregado

- Pruebas automáticas del frontend (`npm test` en `frontend/`), que no necesitan nodo ni MetaMask. Cubren qué pantalla ve cada rol, los resultados, la conexión y sus errores, y el voto (#7).
- La web comprueba que MetaMask esté en la red de la elección: avisa, ofrece cambiarla (y agregar la red local si falta) y no envía operaciones fuera de ella. Si una operación pudo enviarse sin confirmarse, avisa que hay que comprobarla en MetaMask antes de repetirla (#5).

### Cambiado

- Nueva variable obligatoria `VITE_CHAIN_ID` en `frontend/.env`, con la red de la elección en decimal (por ejemplo, `31337` en local). Quien ya tenga `frontend/.env` debe añadirla (#5).
- Si cambias de red o de cuenta en MetaMask estando conectado a la web, la sesión se cierra y la web vuelve al inicio, en lugar de recargar la página (#5).

### Corregido

- La web ya no muestra «Sin acceso» cuando falla la conexión. Mientras conecta, el botón indica el paso («Esperando a MetaMask...» o «Cargando la elección...»), y si falla muestra el motivo con «Reintentar» (#4).
- Los errores de conexión y de transacciones tienen mensajes claros en español: cancelar en MetaMask, una solicitud pendiente en MetaMask, una elección sin configurar, una red sin contrato y un fallo al conectar o al enviar la operación (#4).
- Si la operación se guardó pero no se pudieron actualizar los datos, la web lo indica y pide no repetirla (#4).

### Seguridad

- Dependencias del frontend actualizadas: `npm audit` pasa de 15 avisos (2 críticos, 7 altos y 6 moderados) a ninguno. No hay cambios en el uso de la web (#19).

## [0.1.0] - 2026-12-24

Primera versión. Se puede hacer una elección completa en un entorno local: registrar candidatos, autorizar votantes, votar con MetaMask y cerrar las urnas. Todavía no hay despliegue público y el voto no es secreto.

### Agregado

- Contrato `VotacionEscolar`: registro de candidatos, autorización de votantes, un voto por wallet autorizada y cierre definitivo de las urnas.
- Aplicación web con conexión a MetaMask, panel administrativo, pantalla de votación y resultados.
- Flujo de trabajo con git flow, plantillas de issues y pull requests, roadmap, bitácora y registro de decisiones.

### Corregido

- `npm run deploy:local` despliega en el nodo de `npm run node`, en lugar de una red temporal que desaparecía al terminar (#3).
- La app `contracts` de PM2 levanta el nodo local en vez de ejecutar las pruebas, y no se reinicia sola (#3).
