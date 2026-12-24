# Historial de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [versionado semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Agregado

- Contrato `VotacionEscolar`: registro de candidatos, autorización de votantes, un voto por wallet autorizada y cierre definitivo de las urnas.
- Aplicación web con conexión a MetaMask, panel administrativo, pantalla de votación y resultados.
- Flujo de trabajo con git flow, plantillas de issues y pull requests, roadmap, bitácora y registro de decisiones.

### Corregido

- `npm run deploy:local` despliega en el nodo de `npm run node`, en lugar de una red temporal que desaparecía al terminar (#3).
- La app `contracts` de PM2 levanta el nodo local en vez de ejecutar las pruebas, y no se reinicia sola (#3).
