---
name: testing
description: Cómo escribir y correr tests en Xiimalab (vitest para lib/, pytest para services/). Usar al crear o modificar tests o al añadir lógica pura nueva.
---

# Skill: Testing en Xiimalab

## Dónde va cada test
| Código | Framework | Ubicación | Ejemplo existente |
| --- | --- | --- | --- |
| Lógica TS en `lib/` | vitest | junto al archivo: `lib/<modulo>/<archivo>.test.ts` | `lib/bounties/parse.test.ts`, `lib/snapshot/rows.test.ts` |
| Parser del scraper | pytest | `services/scraper/tests/` | `tests/test_parser.py` |
| API FastAPI | pytest | `services/api/test_*.py` | `test_phase3_scoring.py` |

vitest solo incluye `lib/**/*.test.ts` (ver `vitest.config.ts`). Un test fuera de `lib/` no se ejecuta.
Por eso la lógica testeable (scoring, matching, parsers) debe vivir en `lib/`, no dentro de componentes.

## Comandos
- Todo el frontend: `npm test`
- Un archivo: `npx vitest run lib/connector/match.test.ts`
- Scraper: `cd services/scraper && pytest tests/ -v`
- Un test: `pytest tests/test_parser.py::TestMatchScore::test_high_ai_blockchain_score -v`
- Tipos tras cambios TS: `npx tsc --noEmit`

## Principios
- Un test = un comportamiento. Nombre: `debería <resultado> cuando <condición>`.
- Arrange → Act → Assert.
- Sin red, sin navegador, sin base de datos real: datos de ejemplo en el propio test.
- Cubre los bordes que más fallan aquí: listas vacías, premios "No verificado", deadlines vencidos, fechas en UTC, IDs `MD5(title.lower())[:12]`, scores con piso 5 y tope 100.

## Qué evitar
- Mocks de todo el módulo; mejor extraer la función pura.
- Tests que dependen del orden o de la fecha actual (fija la fecha con `vi.setSystemTime`).
- Afirmaciones vagas (`toBeTruthy`) donde se puede comprobar el valor exacto.
