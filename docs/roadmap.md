# Roadmap

## Módulos

| Módulo          | Qué abarca                                                             |
| --------------- | ---------------------------------------------------------------------- |
| **contrato**    | Reglas de la elección en `VotacionEscolar.sol` y sus pruebas           |
| **wallet**      | Conexión con MetaMask, cuenta, red y errores de conexión               |
| **admin**       | Registro de candidatos, autorización de votantes y cierre de urnas     |
| **votacion**    | Selección de candidato, confirmación y emisión del voto                |
| **resultados**  | Conteo de votos y ganador                                              |
| **despliegue**  | Publicación del contrato y de la web                                   |
| **general**     | Herramientas, documentación y flujo de trabajo                         |

## Etapas de una elección

```
Contrato desplegado → Registro de candidatos → Votación → Urnas cerradas
                      └──── Autorización de votantes ───┘
```

El primer voto bloquea el registro de candidatos. Los votantes se pueden autorizar hasta el cierre, que es irreversible.

## Fases (milestones en GitHub)

| Milestone                        | Objetivo                                                                    |
| -------------------------------- | --------------------------------------------------------------------------- |
| **Fase 0 - Base del proyecto**   | Flujo de trabajo, documentación y herramientas funcionando sin errores      |
| **Fase 1 - Votación confiable**  | Errores claros, red validada, empates bien resueltos y pruebas del frontend |
| **Fase 2 - Despliegue público**  | Contrato en Sepolia y web publicada                                         |
| **Fase 3 - Privacidad del voto** | Decidir e implementar cómo proteger el secreto del voto                     |

Los issues iniciales de cada fase están en [scripts/github-setup.json](../scripts/github-setup.json).
