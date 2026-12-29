# Elecciones Web3

Sistema de votación para elecciones escolares sobre blockchain. Las reglas de la elección y el conteo están en un contrato inteligente, no en un servidor: cada wallet autorizada vota una sola vez y cualquiera puede comprobar el resultado.

**Estado:** en construcción. El contrato y la aplicación web funcionan en un entorno local; todavía no hay un despliegue público. El avance previsto está en el [roadmap](docs/roadmap.md).

> [!WARNING]
> **El voto no es secreto.** La aplicación no muestra por quién votó cada persona, pero la transacción registra públicamente la wallet y el candidato elegido. No uses el sistema en una elección que exija voto secreto.

## Qué problema aborda

En una votación tradicional hay que confiar en quien guarda y cuenta los votos. Aquí esa parte la hace un contrato con código público:

- **Un voto por wallet.** El contrato rechaza un segundo voto.
- **Conteo verificable.** Los votos se suman en la blockchain y cualquiera puede consultarlos.
- **Votos inalterables.** Ni siquiera el administrador puede cambiar o borrar un voto emitido.
- **Cierre definitivo.** Una vez cerradas las urnas, no se pueden reabrir.

Aun así, hay que confiar en el administrador para que autorice a las personas correctas. El contrato controla wallets, no identidades.

## Cómo funciona

| Rol               | Qué puede hacer                                                                 |
| ----------------- | ------------------------------------------------------------------------------- |
| **Administrador** | Registrar candidatos, autorizar votantes, cerrar las urnas y ver los resultados |
| **Votante**       | Votar una vez y ver los resultados después de votar o con las urnas cerradas    |
| **Sin autorizar** | Ver su dirección, para enviársela al administrador                              |

El administrador es la wallet que despliega el contrato y no se puede cambiar. Una elección sigue estos pasos:

1. El administrador despliega el contrato y registra los candidatos.
2. Cada votante le envía la dirección de su wallet, y el administrador la autoriza.
3. Cada votante conecta MetaMask, elige un candidato y firma la transacción.
4. El administrador cierra las urnas y el resultado queda fijo.

Con el primer voto se bloquea el registro de candidatos, pero se pueden autorizar votantes hasta el cierre. Cada contrato sirve para una sola elección: para hacer otra, se despliega uno nuevo.

## Tecnologías

- **Contrato** (`contracts/`): Solidity 0.8.27 con Hardhat 2.
- **Aplicación web** (`frontend/`): React 19, Vite 8 y ethers 6.
- **Wallet:** MetaMask.

No hay backend ni base de datos: la web se comunica con el contrato a través de MetaMask.

```
Navegador (React) → MetaMask → Red Ethereum → VotacionEscolar.sol
```

## Requisitos

- [Node.js](https://nodejs.org/): recomendamos 22.22.2 o superior de la rama 22, o 24.15 o superior de la rama 24. Con esas versiones funcionan la aplicación, las pruebas del frontend (`npm test`) y el contrato. La aplicación también arranca con 20.19 o 22.12 (Vite), pero las pruebas del frontend no funcionan por debajo de las versiones recomendadas. Probado también con 26.15.1, aunque Hardhat no la declara compatible.
- Un navegador con [MetaMask](https://metamask.io/).

## Puesta en marcha

1. **Clona el repositorio e instala las dependencias** de cada parte:

   ```bash
   git clone https://github.com/joseramos9619/ElecionesWeb3.0.git
   cd ElecionesWeb3.0
   (cd contracts && npm install)
   (cd frontend && npm install)
   ```

2. **Arranca una blockchain local** y deja esa terminal abierta. Al iniciar muestra 20 cuentas de prueba con sus claves privadas:

   ```bash
   cd contracts
   npm run node
   ```

3. **Despliega el contrato** desde otra terminal, en la raíz del repositorio:

   ```bash
   cd contracts
   npm run deploy:local
   ```

   Necesita que el nodo del paso anterior esté en marcha.

4. **Configura la elección.** Desde la raíz, crea el archivo `frontend/.env` y pon en `VITE_CONTRACT_ADDRESS` la dirección que mostró el paso anterior. `VITE_CHAIN_ID` ya viene con `31337`, la red local:

   ```bash
   cp frontend/.env.example frontend/.env
   ```

   Si ya tenías `frontend/.env` de antes, añade `VITE_CHAIN_ID`: no tiene valor por defecto.

5. **Prepara MetaMask.** Agrega una red con la URL RPC `http://127.0.0.1:8545` y el identificador de cadena `31337`. Si no la agregas, la web ofrece hacerlo al cambiar de red (ver [Problemas frecuentes](#problemas-frecuentes)). Después importa con su clave privada la cuenta `#0`, que es la administradora, y alguna otra para votar. Si la web agrega la red por ti, MetaMask abre otra ventana para dar permiso a la cuenta en esa red: acéptala.

   Estas claves son de prueba y públicas: quien las conoce controla esa cuenta en cualquier red, incluidas Sepolia y las redes reales. No les envíes fondos reales en ningún caso.

6. **Arranca la aplicación** y abre la dirección que muestre Vite. Normalmente es http://localhost:5173, pero Vite elige otro si ese puerto está ocupado:

   ```bash
   cd frontend
   npm run dev
   ```

Con la cuenta `#0` verás el panel administrativo. Registra candidatos y autoriza la dirección de otra cuenta.

Para votar con esa cuenta, sigue los pasos de [Votar en un equipo compartido](#votar-en-un-equipo-compartido).

### Con PM2 (opcional)

Con [PM2](https://pm2.keymetrics.io/) instalado, se pueden levantar el nodo y la web con un solo comando. Antes hay que instalar las dependencias de `contracts/` y `frontend/`, como en el paso 1.

```bash
pm2 start ecosystem.config.js   # desde la raíz: arranca el nodo (contracts) y la web (frontend)
```

- El contrato no se despliega solo. Con el nodo en marcha, ejecuta `npm run deploy:local` en `contracts/` y copia la dirección en `frontend/.env`.
- Las cuentas de prueba se muestran al arrancar el nodo. Para verlas, ejecuta `pm2 logs contracts --lines 200 --nostream`; si no aparecen, aumenta el número de líneas.
- Reiniciar `contracts` borra la blockchain y obliga a desplegar el contrato otra vez.
- Si el nodo falla, queda parado a propósito: PM2 no lo reinicia solo, para no perder el contrato sin avisar.

## Votar en un equipo compartido

Si varias personas votan desde el mismo equipo, cada una usa su propia cuenta y deja el equipo libre al terminar. Cada votante sigue estos pasos:

1. En MetaMask, elige tu cuenta: la que el administrador autorizó.
2. En la web, pulsa **Conectar con MetaMask**. MetaMask abre una ventana para elegir la cuenta y dar permiso a la red: confirma tu cuenta y deja marcada solo esa, aunque MetaMask permita marcar varias.
3. Al elegir un candidato, la web muestra «Votarás con la cuenta» con la dirección completa. Compárala con la de tu cuenta en MetaMask antes de firmar.
4. Pulsa **Confirmar voto** y después **Firmar y emitir**. Revisa también la cuenta en la ventana de MetaMask antes de aceptarla.
5. Al terminar, pulsa **Salir** en la cabecera y bloquea MetaMask.

Si no pulsas «Salir», la sesión queda abierta en la pestaña: quien llegue después puede ver tu papeleta y, si MetaMask sigue desbloqueado, votar con tu cuenta.

La web no puede impedir que alguien con MetaMask desbloqueado elija cualquier cuenta guardada en él. Lo más seguro es usar un perfil de navegador por votante, cada uno con su MetaMask y su contraseña.

## Comandos

| Carpeta     | Comando                  | Qué hace                                               |
| ----------- | ------------------------ | ------------------------------------------------------ |
| `contracts` | `npm test`               | Ejecuta las pruebas del contrato                       |
| `contracts` | `npm run compile`        | Compila el contrato                                    |
| `contracts` | `npm run node`           | Arranca la blockchain local                            |
| `contracts` | `npm run deploy:local`   | Despliega el contrato en el nodo local                 |
| `contracts` | `npm run deploy:sepolia` | Despliega en la red de pruebas Sepolia                 |
| `frontend`  | `npm run dev`            | Arranca la aplicación en desarrollo                    |
| `frontend`  | `npm run build`          | Genera la versión de producción en `frontend/dist`     |
| `frontend`  | `npm run lint`           | Revisa el código                                       |
| `frontend`  | `npm test`               | Ejecuta las pruebas del frontend, sin nodo ni MetaMask |
| `frontend`  | `npm run test:watch`     | Ejecuta las pruebas y las repite al guardar cambios    |

## Configuración

| Variable                | Dónde           | Para qué                                              |
| ----------------------- | --------------- | ----------------------------------------------------- |
| `VITE_CONTRACT_ADDRESS` | `frontend/.env` | Dirección del contrato que usa la web                 |
| `VITE_CHAIN_ID`         | `frontend/.env` | Red del contrato, en decimal: `31337` (local) o `11155111` (Sepolia) |
| `SEPOLIA_RPC_URL`       | Terminal        | URL del nodo RPC para desplegar en Sepolia            |
| `PRIVATE_KEY`           | Terminal        | Clave de la wallet que despliega y será administradora |

Hardhat no lee archivos `.env` en este proyecto: las dos últimas variables se exportan en la terminal antes de desplegar. Usa una wallet exclusiva para pruebas y nunca subas su clave al repositorio. Exporta la clave justo antes de desplegar y cierra esa terminal al terminar: cualquier dependencia que se ejecute en ella podría leerla.

## Estructura

```
contracts/
  contracts/VotacionEscolar.sol   reglas de la elección
  scripts/deploy.js               despliegue
  test/                           pruebas del contrato
frontend/src/
  hooks/useContrato.js            conexión con MetaMask, permisos de cuenta y red, salida, lecturas y transacciones
  constants/contrato.js           dirección y ABI del contrato
  constants/red.js                red de la elección (VITE_CHAIN_ID) y datos para agregarla a MetaMask
  views/                          pantallas: conectar, administrar, votar y resultados
  views/CuentaActiva.jsx          cuenta de la sesión y botón «Salir», en la cabecera
  App.test.jsx                    pruebas de la app
  hooks/useContrato*.test.jsx     pruebas de la conexión, la red, la cuenta, la salida y las transacciones
  views/*.test.jsx                pruebas de las pantallas
  pruebas/                        configuración de Vitest y wallet simulada, con los permisos de MetaMask
docs/                             roadmap, bitácora y decisiones técnicas
scripts/                          carga de etiquetas, milestones e issues en GitHub
```

Si cambias las funciones o los eventos del contrato, actualiza también el ABI de `constants/contrato.js`: es una copia manual. Las pruebas del frontend usan esa misma copia, así que no avisan si queda desactualizada.

## Limitaciones conocidas

- **Empates:** con las urnas cerradas, la web muestra a todos los candidatos empatados en el primer puesto, y sin votos no anuncia ganador. Ni la web ni el contrato desempatan: el contrato solo cuenta los votos. Cómo se resuelve un empate lo decide quien organiza la elección.
- **Resultados:** aunque la pantalla dice «en vivo», los votos de otras personas solo aparecen al recargar la página. Lo mismo pasa con el cierre de las urnas: se ve al recargar, al volver a conectar o si el contrato rechaza una operación.
- **Red:** la web comprueba la red antes de leer la elección y antes de cada operación. No distingue dos nodos locales con el mismo identificador (`31337`), aunque uno esté en otro equipo. Si en la red elegida no hay contrato en la dirección configurada, avisa con «No encontramos la elección en la red…»; si hay otro contrato en esa misma dirección, no lo detecta.
- **Cuentas:** «Conectar» pide a MetaMask la cuenta cada vez, pero no puede impedir que alguien con MetaMask desbloqueado elija otra cuenta guardada en él. Si cambias de cuenta en MetaMask con la web abierta y la nueva no tiene permiso para la web, la web sigue con la anterior, y las operaciones se firman con ella, hasta que pulses «Salir» o recargues la página (#24). Solo se ha probado con MetaMask 13.61.1. Ver [Votar en un equipo compartido](#votar-en-un-equipo-compartido).
- **Operaciones sin confirmar:** si una operación pudo enviarse sin que la web lo confirme, aparece un aviso para comprobarla en MetaMask antes de repetirla. El aviso solo está en memoria: recargar la página lo borra. Puede salir aunque no se enviara nada, si el nodo falla justo antes de enviar, y podría retirarse antes de tiempo (#17).
- **Costo:** cada voto es una transacción, así que cada votante necesita fondos para el gas de la red que se use.

## Problemas frecuentes

- **Aparece «Falta configurar la elección».** `VITE_CONTRACT_ADDRESS` o `VITE_CHAIN_ID` está vacía o no es válida. `VITE_CHAIN_ID` tiene que ser un número entero en decimal, como `31337`; en hexadecimal no sirve. Este aviso sale antes de abrir MetaMask. Pon en `frontend/.env` la dirección que mostró `npm run deploy:local` y la red del contrato, y reinicia Vite. Si ya tenías el archivo, añade `VITE_CHAIN_ID`.
- **Aparece «No encontramos la elección en la red…».** La dirección de `VITE_CONTRACT_ADDRESS` no tiene contrato en la red indicada por `VITE_CHAIN_ID`. Comprueba que MetaMask está en esa red. Si ya lo está, es posible que el nodo se haya reiniciado: despliega el contrato de nuevo y actualiza la dirección.
- **Aparece «MetaMask está en otra red».** Pulsa el botón «Cambiar a la red…». Si MetaMask no tiene esa red, la web intenta agregarla. Con la red local, la URL es `http://127.0.0.1:8545`, que solo funciona si el nodo corre en este mismo equipo. Sepolia viene incluida en MetaMask. Después de agregarla, MetaMask abre otra ventana para dar permiso a tu cuenta en esa red: acéptala. Si la cancelas, la web lo indica y basta con pulsar «Reintentar».
- **Aparece «Tu MetaMask no tiene la red…» o «No pudimos cambiar de red».** La web no pudo agregar la red o cambiarla. Cámbiala desde MetaMask (con los datos que dé el administrador, si hace falta) y vuelve a intentarlo.
- **Aparece «La sesión se cerró con una operación en curso».** La sesión se cerró mientras una operación podía estar enviada, así que puede haberse guardado. Antes de repetirla, mira la actividad de MetaMask. El aviso aparece también en la pantalla de conexión y desaparece al recargar la página, así que comprueba antes de recargar.
- **La sesión se cierra al cambiar de red en MetaMask, o de cuenta si la nueva ya tenía permiso o se retiró el permiso.** La web vuelve al inicio con el aviso de la red o de la cuenta. Vuelve a conectar. Con una cuenta sin permiso, en cambio, la web sigue con la anterior: pulsa «Salir» o recarga la página y conecta de nuevo.
- **Aparece «Tu wallet sigue conectada con la cuenta anterior».** La wallet conserva la cuenta anterior y no permite elegir otra desde la web. Desconecta esta web en la configuración de la wallet y vuelve a conectar.
- **Aparece «MetaMask no envió la operación porque esta cuenta no tiene permiso…».** La cuenta no tiene permiso en la red de la elección. Puede pasar si la red se agregó a MetaMask después de dar permiso a la cuenta. Pulsa «Salir», conecta de nuevo y acepta la ventana.
- **Aparece «Cerramos tu sesión, pero no pudimos confirmar que MetaMask se desconectara de esta web».** La web no pudo quitar el permiso de la cuenta. Desconecta esta web desde MetaMask antes de dejar el equipo.
- **Aparece «No pudimos leer la elección».** No se pudo leer el contrato en la red elegida. Comprueba que el nodo (`npm run node`) sigue en marcha, que MetaMask usa la red `31337` y que la dirección es la actual. Después pulsa «Reintentar».
- **«Sin acceso»** solo aparece cuando la wallet conectada no está autorizada ni ha votado. Si ves esa pantalla, comunica la dirección que muestra al administrador. Si la dirección no es la tuya, pulsa «Salir» y conecta la tuya. Los errores de conexión ya no se muestran así: aparecen en la pantalla de conexión, con «Reintentar». La cuenta administradora nunca ve «Sin acceso», porque entra siempre al panel administrativo.
- **Todo dejó de funcionar al reiniciar la blockchain local.** El nodo no guarda datos. Despliega el contrato de nuevo, actualiza `VITE_CONTRACT_ADDRESS` y reinicia Vite. Si MetaMask rechaza las transacciones, borra los datos de actividad de la cuenta en su configuración avanzada.

## Contribuir

Todo trabajo empieza con un issue y se entrega como un Pull Request hacia `develop`. El flujo completo está en [CONTRIBUTING.md](CONTRIBUTING.md).

- [Roadmap](docs/roadmap.md)
- [Bitácora de trabajo](docs/bitacora.md)
- [Decisiones técnicas](docs/decisiones/)
- [Historial de cambios](CHANGELOG.md)
