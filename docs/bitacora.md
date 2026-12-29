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

## 2026-12-29 (#15, resultados con las urnas cerradas)

**Hecho:**

- #6 mergeado en el PR #31.
- #15 en `bugfix/15-resultados-urnas-cerradas`, en dos pasos. `049c972` muestra los resultados a quien no votó con las urnas cerradas. `293818e` vuelve a leer la elección cuando el contrato rechaza una operación.
- Pruebas: frontend con 200 pruebas, todas pasan, y ya no queda ninguna `test.fails`. Contratos con 27 pruebas.
- Rechazo comprobado contra un contrato real en un nodo local (con ethers, sin la web).
- Pantalla del aviso vista en un navegador con datos de prueba. No se probó con MetaMask real.
- Revisión de seguridad sin hallazgos críticos ni altos. Un hallazgo medio, corregido: tras «Ya emitiste tu voto» parecía darse por bueno el segundo intento.
- Creado #32.

**Decisiones:**

- Volver a leer la elección solo cuando es seguro que la operación no se guardó. Ante la duda no se relee y se mantiene el aviso, porque la operación puede seguir pendiente (#17).

**Pendiente:**

- Abrir el PR de #15.
- #8 y #17. Incluye: si el nodo no responde al releer, los botones quedan bloqueados, aunque «Salir» funciona.
- #32.
- Que «Sin acceso» muestre también los errores.
- Corregir el comentario del contrato que dice que nadie puede ver por quién votó quién (con #11).
- Alertas de Dependabot.
- Desempate en el colegio.
- #23 antes de #10.

---

## 2026-12-29 (#6, empates y elecciones sin votos)

**Hecho:**

- 0.2.0 publicada (tag `v0.2.0`).
- #6 en `bugfix/6-empates`: con las urnas cerradas, un empate se muestra con todos los candidatos empatados, y sin votos no se anuncia ganador. Con un solo voto, los textos van en singular.
- Pruebas: frontend con 189 pruebas, 188 pasan y 1 fallo esperado (#15). Contratos con 27 pruebas.
- Pantalla de resultados revisada en un navegador con datos de prueba, en escritorio y a 320 px. No se probó con MetaMask ni con una elección real.

**Decisiones:**

- La web muestra el empate, pero no lo resuelve. Una regla de desempate automática iría en el contrato y exigiría otro despliegue.

**Pendiente:**

- Abrir el PR de #6.
- Decidir cómo se resuelve un empate en el colegio.
- Comprobar que se cierran las alertas de Dependabot tras la 0.2.0.
- #15 y #8.
- #23 antes de #10.

---

## 2026-12-29 (versión 0.2.0)

**Hecho:**

- #20 mergeado en el PR #30.
- Versión `0.2.0` preparada en `release/0.2.0`: CHANGELOG y versión de `contracts` y `frontend`. El contrato no cambia desde la `0.1.0`.

**Decisiones:**

- Publicar antes de terminar la Fase 1, para que los arreglos de seguridad lleguen a `main`. La fase sigue abierta con #6, #8, #15, #16, #17 y #23.

**Pendiente:**

- Comprobar que se cierran las alertas de Dependabot tras publicar en `main`.
- Seguir con #6, #15 y #8.
- #23 antes de #10.

---

## 2026-12-29 (#20, dependencias de los contratos)

**Hecho:**

- #27 mergeado, con los #24 y #26 cerrados.
- #20 en `feature/20-dependencias-contracts`, en dos pasos. `d4361ea` actualiza las dependencias con avisos. `79b5a20` añade `overrides` para `lodash`, `serialize-javascript` y `tmp`. `npm audit` pasa de 50 avisos (2 críticos y 20 altos) a 31, ninguno crítico ni alto. Con `--omit=dev` no queda ninguno.
- Pruebas: instalación limpia, compilación desde cero, 27 pruebas en Node 20, 22 y 26 (normal y en paralelo), nodo y despliegue en local. No probado: Sepolia y Node 24.
- Revisión de seguridad sin hallazgos críticos, altos ni medios: los 583 paquetes instalados tienen firma válida del registro de npm. El README aconseja ahora exportar `PRIVATE_KEY` solo al desplegar.
- Creados #28 (migrar a Hardhat 3) y #29 (dejar de guardar en git los archivos que genera Hardhat).

**Decisiones:**

- Seguir en Hardhat 2 y corregir las dependencias indirectas con `overrides`, sin `npm audit fix --force`. Ver [0005](decisiones/0005-hardhat-2-y-dependencias.md).

**Pendiente:**

- Abrir el PR de #20 hacia `develop`.
- Publicar la 0.2.0 en `main`, que cerrará las alertas de Dependabot ya resueltas.
- #6, #15 y #8.
- #23 antes de #10.

---

## 2026-12-29 (#24 y #26, cambio de cuenta y permiso de la red)

**Hecho:**

- #24 y #26 en `bugfix/24-cambio-de-cuenta`. «Conectar» retira el permiso anterior y pide la cuenta y la red juntas, así que MetaMask pregunta cada vez. Botón «Salir» en la cabecera, que retira el permiso de la cuenta. Antes de firmar el voto se ve la dirección completa, y tras votar, un recordatorio de «Salir». Si MetaMask rechaza el envío por falta de permiso, un mensaje lo explica.
- Probado con MetaMask 13.61.1 real y un nodo local, con un perfil temporal: aviso de otra red, cancelar, agregar la red, votar tras agregarla, entrar y votar con la cuenta elegida, salir desde la papeleta (también con la firma abierta y desde otra red), mensaje de falta de permiso y una pantalla de 320 px. Esto cierra también lo pendiente del #5 en cuanto a la red: aviso, cambio, alta y cancelación.
- No probado: móvil, varias cuentas marcadas a la vez en MetaMask y otras wallets. Los textos del último commit de seguridad («no pudimos confirmar que MetaMask se desconectara» y «Tu wallet sigue conectada con la cuenta anterior») solo se comprobaron con la wallet simulada. En Sepolia se comprobó a mano el permiso, sin enviar nada.
- Pruebas: 183, de las que 180 pasan y 3 son fallos esperados (#6 y #15). Contratos: 27. Revisión de seguridad sin hallazgos críticos ni altos.
- Documentación: README, CHANGELOG, [0004](decisiones/0004-permiso-de-la-cuenta.md) y [0003](decisiones/0003-validacion-de-la-red.md), que se actualizó.

**Decisiones:**

- El permiso de la cuenta se retira y se vuelve a pedir en cada conexión, sin recargar la página. Ver [0004](decisiones/0004-permiso-de-la-cuenta.md). Con ella se resuelve el límite de cuentas que quedó en la [0003](decisiones/0003-validacion-de-la-red.md).

**Pendiente:**

- Abrir el PR de #24 y #26 hacia `develop`.
- #20 y las alertas de Dependabot. Las del frontend ya están resueltas en `develop` y se cierran al publicar en `main`.
- #8: el texto «en tiempo real» de la pantalla de resultados no es cierto.
- Probar en el móvil, con varias cuentas marcadas a la vez en MetaMask y con otras wallets.

---

## 2026-12-27 (#5, red de MetaMask)

**Hecho:**

- #19 mergeado en el PR #22. Creados el #23 (`npm ci` falla con npm 10) y el #24 (cambiar de cuenta en MetaMask sin conectarla a la web puede dejar la cuenta anterior).
- #5 en la rama `feature/5-validar-red`: la variable `VITE_CHAIN_ID` es obligatoria y no tiene valor por defecto. En otra red, la web avisa y ofrece cambiarla; con la red local, ofrece agregarla si MetaMask no la tiene. Al cambiar de red o de cuenta estando conectado, la sesión se cierra en lugar de recargar la página. Antes de cada operación se comprueban la red y la cuenta, y la transacción lleva su `chainId`. Si una operación pudo enviarse sin confirmarse, un aviso pide comprobarla en MetaMask antes de repetirla.
- Pruebas: 126, de las que 123 pasan y 3 son fallos esperados (#6 y #15). Revisión de seguridad sin hallazgos críticos ni altos; los de la rama, corregidos.
- Comprobado con un nodo de Hardhat real y una wallet simulada. No probado con la extensión real de MetaMask.
- README y CHANGELOG actualizados.

**Decisiones:**

- Red validada, sin recargar y con avisos en memoria. Ver [0003](decisiones/0003-validacion-de-la-red.md).
- La 0002 deja de mencionar la recarga al cambiar de cuenta, que ya no existe.

**Pendiente:**

- Probar con la extensión real de MetaMask.
- Abrir el PR del #5 hacia `develop`.
- Seguir con el #24.

---

## 2026-12-25 (#19, dependencias del frontend)

**Hecho:**

- #7 mergeado en el PR #21.
- #19 en la rama `feature/19-dependencias-frontend`: solo cambia `frontend/package-lock.json`. `npm audit` pasa de 15 avisos (2 críticos, 7 altos y 6 moderados) a 0. Versiones: vite 8.0.16 → 8.4.4, ethers 6.16.0 → 6.18.0, eslint 10.4.1 → 10.17.0, cross-spawn 7.0.6 → 7.1.2 y ws 8.17.1 → 8.23.1.
- Comprobado: las 27 pruebas pasan y los 3 fallos esperados siguen igual, además de lint, build, `npm run dev` y `npm run preview`. Con un nodo Hardhat real y ethers 6.18.0, la web muestra los mismos mensajes que con 6.16.0. No probado con la extensión real de MetaMask.
- Encontrado: `npm ci` en `frontend/` falla con npm 10 desde el #7 (falta `@noble/hashes@2.5.1` en el lock, por jsdom). Con npm 11 y con `npm install` funciona. Sin issue todavía.

**Decisiones:**

- Usar solo versiones publicadas al menos una semana antes (`npm audit fix --before=2026-12-18`), para reducir el riesgo de instalar una versión manipulada que aún no tiene aviso. Excepción: ethers 6.18.0 (publicada el 19 de diciembre), porque la 6.17.0 arrastra un aviso alto por `ws`.

**Pendiente:**

- Probar con la extensión real de MetaMask.
- Abrir el PR del #19 hacia `develop`.
- Decidir el fallo de `npm ci` con npm 10 antes del #10.
- Seguir con el #5.

---

## 2026-12-25 (#7, pruebas del frontend)

**Hecho:**

- #4 mergeado en el PR #18.
- #7 en la rama `feature/7-pruebas-frontend`: Vitest con jsdom y Testing Library en `frontend/`. Son 30 pruebas: 27 pasan y 3 son fallos esperados (`test.fails`) de los errores #6 (empate y sin votos) y #15 (papeleta con las urnas cerradas). No necesitan nodo, MetaMask ni `.env`. Probado con Node 26.15.1.
- Protegidas `main` y `develop` contra borrados y push forzados. Activados el escaneo de secretos y las alertas de Dependabot.
- Creados el #19 (dependencias del frontend con avisos de seguridad) y el #20 (dependencias de `contracts`), en la Fase 1.

**Decisiones:**

- Las pruebas del frontend simulan solo la wallet y usan ethers real. Ver [0002](decisiones/0002-pruebas-del-frontend.md).
- Las ramas protegidas no exigen PR, porque `git flow release finish` sube `main` y `develop` directamente.

**Pendiente:**

- Abrir el PR del #7 hacia `develop`.
- Seguir con el #19: actualiza ethers, y ahora las pruebas del #7 comprueban la conexión y las transacciones.
- Después, el #5.

---

## 2026-12-24 (#4, errores de conexión)

**Hecho:**

- Publicada la versión `0.1.0` (tag `v0.1.0`). Creados los issues #15 (resultados para votantes con las urnas cerradas), #16 (conservar lo escrito cuando una transacción falla o se cancela) y #17 («Procesando» que no termina si la transacción se acelera, se reemplaza o se corta la conexión).
- #4 en la rama `bugfix/4-errores-conexion`: la app no abre ninguna pantalla hasta leer el contrato; el botón muestra el paso en curso o «Reintentar» con el error; «Sin acceso» solo sale para wallets sin autorizar; mensajes claros en español para cancelación, configuración, red sin contrato, nodo caído y transacciones; `VITE_CONTRACT_ADDRESS` se valida antes de abrir MetaMask; si la operación se guardó pero falla la recarga, se avisa de no repetirla; los errores se registran en la consola sin la wallet ni el candidato elegido.
- README y CHANGELOG actualizados con el cambio.

**Decisiones:**

- La cuenta se asigna solo tras leer el contrato. Así «Sin acceso» no tapa los errores de conexión.
- Los mensajes de transacción nunca afirman que algo no se guardó si no es seguro. Tras un fallo que puede haber llegado a la cadena, piden comprobarlo antes de repetir.
- El #7 va después del #4 y antes del #5.

**Pendiente:**

- Comprobar con MetaMask real si la primera conexión recarga la página por `accountsChanged`.
- Abrir el PR del #4.
- Seguir con el #7.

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
