# 0001: Flujo de trabajo compartido con Tienda y Nexus

- **Fecha:** 2026-12-24
- **Estado:** Aceptada

## Contexto

El proyecto no tenía un flujo definido: los cambios iban directo a `main`, sin issues ni registro de versiones o decisiones. Tienda y Nexus ya comparten una forma de trabajar.

## Decisión

Adoptar ese flujo, descrito en [CONTRIBUTING.md](../../CONTRIBUTING.md): git flow con git-flow-next, un issue por trabajo, PR hacia `develop` y una versión por milestone.

Donde los dos proyectos difieren:

- **De Tienda:** etiquetas `tipo:*`, `modulo:*` y `prioridad:*`, plantillas de GitHub, bitácora, CHANGELOG, roadmap y la carpeta `docs/decisiones/`.
- **De Nexus:** la descripción de los commits en infinitivo y las referencias `Refs #N`.

El script de carga de issues se reescribió en Bash, porque el de Tienda necesita PowerShell.

## Consecuencias

- `main` queda reservada para versiones publicadas; el trabajo diario se integra en `develop`.
- Cada clon necesita `git flow config sync` antes de usar git flow.
- Los commits anteriores conservan su formato (`:sparkles:` en texto y sin módulo).
