# Flujo de trabajo

Cómo trabajamos en este repositorio: ramas, commits, issues, pull requests y documentación.

Para preparar el entorno y levantar la aplicación, ver [Puesta en marcha](README.md#puesta-en-marcha) en el README.

## Resumen del ciclo

```
Issue → git flow feature start → commits pequeños → Pull Request a develop → merge → issue cerrado
Milestone terminado → git flow release → main + tag de versión
```

1. **Todo trabajo empieza con un issue.** Si no existe, se crea antes de programar.
2. El issue se mueve a **In Progress** en el tablero.
3. Se crea la rama con git flow desde `develop`, con el número del issue.
4. Se hacen commits pequeños, uno por cambio lógico, con el formato de abajo.
5. Se abre un Pull Request hacia `develop` que cierra el issue (`Closes #N`).
6. Después del merge, se comprueba que el issue quedó cerrado y en **Done**, y se borra la rama.
7. Se anota lo relevante en la [bitácora](docs/bitacora.md) y en el [CHANGELOG](CHANGELOG.md).

> GitHub solo cierra issues automáticamente con `Closes #N` cuando el PR va a la rama por defecto. Mientras esa rama sea `main`, los issues se cierran a mano después del merge a `develop`.

## Preparar git flow (una vez por clon)

Usamos [git-flow-next](https://github.com/gittower/git-flow-next). En macOS se instala con `brew install git-flow-next`; en Windows, con `winget install GitTower.GitFlowNext`; en Linux, descargando el binario de sus [releases](https://github.com/gittower/git-flow-next/releases).

La configuración está en [.gitflow](.gitflow), pero la herramienta la ignora hasta que se carga en el clon. También hacen falta copias locales de `main` y `develop`:

```bash
git flow config sync
git branch --track develop origin/develop   # si no existe en local
git branch --track main origin/main         # si no existe en local
```

## Ramas

| Rama                    | Sale de   | Se une a           | Uso                                                                  |
| ----------------------- | --------- | ------------------ | -------------------------------------------------------------------- |
| `main`                  | —         | —                  | Solo versiones publicadas, cada una con su tag                       |
| `develop`               | `main`    | —                  | Integración de todo lo terminado. Siempre debe compilar              |
| `feature/N-descripcion` | `develop` | `develop`          | Un issue de funcionalidad, tarea o documentación                     |
| `bugfix/N-descripcion`  | `develop` | `develop`          | Un error encontrado en `develop` que todavía no se ha publicado      |
| `release/x.y.z`         | `develop` | `main` y `develop` | Preparar una versión al cerrar un milestone                          |
| `hotfix/x.y.z`          | `main`    | `main` y `develop` | Un error urgente en la versión publicada                             |

`N` es el número del issue. Nunca se hacen commits directamente en `main` ni en `develop`.

### Trabajar un issue

```bash
git switch develop
git pull --ff-only
git flow feature start 7-validar-red     # crea feature/7-validar-red
# ... commits ...
git push -u origin feature/7-validar-red
```

Si `develop` avanzó mientras tanto: `git flow feature update`.

### Publicar una versión (al cerrar un milestone)

```bash
git flow release start 0.1.0
# CHANGELOG.md: [Sin publicar] → [0.1.0] - fecha
(cd contracts && npm version 0.1.0 --no-git-tag-version)
(cd frontend && npm version 0.1.0 --no-git-tag-version)
# commit: chore(release): 🔧 preparar versión 0.1.0
git flow release finish 0.1.0            # une a main y develop y crea el tag v0.1.0
git push origin main develop --tags
```

Los errores urgentes siguen los mismos pasos con `git flow hotfix start/finish`.

Un contrato desplegado no se puede modificar. Si una versión cambia el contrato, hay que desplegarlo de nuevo y actualizar `VITE_CONTRACT_ADDRESS`; los datos de la elección anterior no se trasladan.

## Commits

Usamos [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/) con un icono de [gitmoji](https://gitmoji.dev/) después del tipo. El tipo va en inglés; la descripción, en español, en minúscula, en infinitivo y sin punto final.

```
tipo(modulo): icono descripción corta

Detalle opcional: qué cambia y por qué.

Refs #7
```

El commit usa `Refs #N`; el `Closes #N` va en el Pull Request.

| Icono | Tipo       | Uso                                           |
| ----- | ---------- | --------------------------------------------- |
| ✨    | `feat`     | Funcionalidad nueva                           |
| 🐛    | `fix`      | Corrección de un error                        |
| 📝    | `docs`     | Documentación                                 |
| 💄    | `style`    | Estilos o interfaz, sin cambiar la lógica     |
| ♻️    | `refactor` | Reorganizar código sin cambiar comportamiento |
| ✅    | `test`     | Pruebas                                       |
| 🔧    | `chore`    | Configuración, dependencias, herramientas     |

Ejemplos:

```
feat(admin): ✨ autorizar varias wallets a la vez
fix(wallet): 🐛 avisar cuando MetaMask está en otra red
test(contrato): ✅ probar el cierre de urnas sin votos
```

## Issues

Se crean desde las plantillas de GitHub (**Funcionalidad**, **Error** o **Tarea**). Cada issue lleva:

- **Tipo:** `tipo:funcionalidad`, `tipo:error`, `tipo:tarea` o `tipo:docs`.
- **Módulo:** `modulo:contrato`, `modulo:wallet`, `modulo:admin`, `modulo:votacion`, `modulo:resultados`, `modulo:despliegue` o `modulo:general`.
- **Prioridad:** `prioridad:alta`, `prioridad:media` o `prioridad:baja`.
- **Milestone:** la fase a la que pertenece, según el [roadmap](docs/roadmap.md).
- **Criterios de aceptación:** una lista de casillas que dice cuándo está terminado.

Las etiquetas, los milestones, los issues iniciales y el tablero están definidos en [scripts/github-setup.json](scripts/github-setup.json) y se cargan con [scripts/github-setup.sh](scripts/github-setup.sh). El script no duplica lo que ya existe. Requiere `jq` y `gh` con el permiso `project` (`gh auth refresh -s project`):

```bash
bash scripts/github-setup.sh            # muestra lo que haría, sin cambiar nada
bash scripts/github-setup.sh --aplicar  # lo crea en GitHub
```

## Tablero (GitHub Projects)

| Columna         | Significa                                          |
| --------------- | -------------------------------------------------- |
| **Todo**        | Issues definidos, listos para tomar                |
| **In Progress** | Alguien está trabajando en él y tiene rama abierta |
| **Done**        | Mergeado a `develop`                               |

No conviene tener más de 2 issues en **In Progress** al mismo tiempo.

## Pull Requests

- Los PR de `feature/*` y `bugfix/*` van hacia **`develop`**, nunca hacia `main`.
- El título tiene el mismo formato que un commit.
- La descripción usa la plantilla e incluye `Closes #N`.
- Antes de pedir el merge, esto debe pasar, y hay que probar a mano lo que cambió:

  ```bash
  (cd contracts && npm test)
  (cd frontend && npm test && npm run lint && npm run build)
  ```

- Se usa **Create a merge commit** (no squash), para conservar los commits de cada paso.
- Después del merge se borra la rama en GitHub y en local:

  ```bash
  git switch develop
  git pull --ff-only
  git branch -d feature/N-descripcion   # -d solo borra si ya está mergeada
  git fetch --prune
  ```

### Errores conocidos en las pruebas

Una prueba que documenta un error conocido se escribe con `test.fails`: pasa mientras el error siga y falla cuando se arregla. Al arreglar el error, hay que quitar `.fails`. Como `test.fails` acepta cualquier fallo, cada una tiene una sola aserción y va acompañada de una prueba normal con el mismo montaje, que comprueba que el montaje funciona. El nombre de la prueba lleva el número del issue (por ejemplo, `(#6)`).

## Documentación

| Archivo                              | Qué se anota                                                |
| ------------------------------------ | ----------------------------------------------------------- |
| [docs/bitacora.md](docs/bitacora.md) | Lo trabajado en cada sesión y lo que quedó pendiente        |
| [docs/decisiones/](docs/decisiones/) | Una nota por decisión técnica importante (`NNNN-titulo.md`) |
| [docs/roadmap.md](docs/roadmap.md)   | Módulos y fases del proyecto                                |
| [CHANGELOG.md](CHANGELOG.md)         | Cambios visibles por versión                                |

## Versiones

Usamos [versionado semántico](https://semver.org/lang/es/): `0.x.y` mientras el proyecto está en construcción y `1.0.0` con la primera versión estable. Cada milestone terminado se publica con `git flow release`.
