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

## 2026-12-24

**Hecho:**

- Flujo de trabajo adaptado de los proyectos Tienda y Nexus: git flow, guía de contribución, plantillas de GitHub, roadmap, CHANGELOG y script de carga de issues.
- README reescrito con el propósito, el funcionamiento, la puesta en marcha y las limitaciones del proyecto.

**Decisiones:**

- Usar el mismo flujo de trabajo que Tienda y Nexus. Ver [0001](decisiones/0001-flujo-de-trabajo.md).

**Pendiente:**

- Publicar `develop` y cargar etiquetas, milestones, issues y tablero con `scripts/github-setup.sh --aplicar`.
- Corregir los 2 errores actuales de `npm run lint` en el frontend.
