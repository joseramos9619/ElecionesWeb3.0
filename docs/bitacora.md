# Bitácora de trabajo

Registro de lo trabajado en cada sesión. Lo más reciente va arriba.

Formato de cada entrada:

```
## AAAA-MM-DD
**Hecho:** qué se terminó (con número de issue o PR)
**Decisiones:** qué se decidió y dónde quedó anotado
**Pendiente:** qué sigue
```

---

## 2026-12-24 (versión 0.1.0)

**Hecho:**

- #3 mergeado en el PR #14. Con él termina la Fase 0.
- Versión `0.1.0` preparada en `release/0.1.0`: CHANGELOG y versión de `contracts` y `frontend`, que antes tenían `1.0.0` y `0.0.0`.

**Pendiente:**

- Probar el recorrido completo con MetaMask en un navegador.
- Empezar la Fase 1 con el #4 (errores de conexión que se muestran como «Sin acceso»).

## 2026-12-24 (#3, despliegue local)

**Hecho:**

- #2 mergeado en el PR #13.
- #3 en la rama `bugfix/3-despliegue-local`: `npm run deploy:local` despliega en el nodo de `npm run node`, en lugar de una red en memoria que desaparecía. En PM2, la app `contracts` levanta el nodo en vez de ejecutar las pruebas.
- README y CHANGELOG actualizados: puesta en marcha con `deploy:local`, sección de PM2 y arreglos en `[Sin publicar]`.

**Decisiones:**

- La app `contracts` de PM2 tiene `autorestart: false`: un reinicio automático borraría la blockchain y el contrato desplegado sin avisar.
- El despliegue sigue siendo manual, porque hay que copiar la dirección del contrato en `frontend/.env`.

**Pendiente:**

- Abrir el PR del #3.
- Seguir con el #4 al empezar la Fase 1.

## 2026-12-24 (#2, errores de lint)

**Hecho:**

- #1 mergeado (PR #12), con `develop`, los issues y el tablero publicados en GitHub.
- #2 en la rama `feature/2-errores-lint`: `npm run lint` termina sin errores ni avisos, sin cambios de comportamiento.

**Pendiente:**

- Abrir el PR del #2 y seguir con el #3 (despliegue local).

## 2026-12-24 (#1, flujo de trabajo)

**Hecho:**

- Flujo de trabajo adaptado de los proyectos Tienda y Nexus: git flow, guía de contribución, plantillas de GitHub, roadmap, CHANGELOG y script de carga de issues.
- README reescrito con el propósito, el funcionamiento, la puesta en marcha y las limitaciones del proyecto.

**Decisiones:**

- Usar el mismo flujo de trabajo que Tienda y Nexus. Ver [0001](decisiones/0001-flujo-de-trabajo.md).

**Pendiente:**

- Corregir los errores de lint del frontend (#2).
