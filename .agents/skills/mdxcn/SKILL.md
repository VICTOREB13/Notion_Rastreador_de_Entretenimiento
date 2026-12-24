---
name: mdxcn
description: >-
  Elevates markdown documentation and Living Docs using Fenced ASCII diagrams (ADR decisions, specs, timelines, comparison matrices) with zero runtime/JS, while also providing on-demand React MDX components via the Shadcn registry.
auto_load_skills:
  - artifact-standards
  - archify
permissions:
  browser: false
  terminal: true
  file_system: read_write
---

# Visual Markdown & Fenced ASCII Engine (mdxcn)

Capacidad metodológica para enriquecer documentación viva, especificaciones de arquitectura y pull requests mediante diagramas Fenced ASCII universales (sin JavaScript ni runtime) y componentes React MDX interactivos copiados directamente a la aplicación vía Shadcn CLI.

## Reglas de Oro y Directivas Operativas

1. **Host Selection (Fenced ASCII vs. React MDX):**
   - Al usar `mdxcn` en Markdown plano (`.md`), Living Docs (`artifacts/`), PR comments y READMEs de GitHub: pegar **exclusivamente Fenced ASCII oficial** con caja delimitadora (`+--- [ TITLE ] ---+`). Prohibido pegar JSX (en Living Docs también se permite Mermaid estándar).
   - En aplicaciones React / Next.js con soporte MDX registrado: envolver hijos markdown dentro de componentes MDX (`<GraphTimeline>`, `<GraphCompare>`, etc.) o usar el wrapper `withMdxcn` (ver `references/mdx_setup.md`).
2. **Disponibilidad de Fenced ASCII por Tipo de Gráfico:**
   - **Tienen Fenced ASCII oficial:** Timeline, Compare, Diff, Table, Sheet, Tree, Uptime, Check, Stat, KPI, Rank, Slope, Matrix, Meter, Spec, Score, Bullet, Steps, Decision, Quote, Callout, Terminal.
   - **NO tienen Fenced ASCII:** Flow, Plot, Activity, Heatmap, Calendar, Timer, Countdown, Frame. En GitHub o markdown plano, elegir un gráfico que soporte ASCII o prescindir de la figura.
3. **Criterio de Inclusión (Figure Earns It):**
   - Nunca ilustrar una nota de una sola frase o párrafos triviales.
   - Utilizar mdxcn cuando exista un flujo de petición, una ruta antes/después de refactor, un postmortem/incidente, un árbol de decisión ADR, una comparación de tecnologías o una tabla de estado.
4. **Presupuesto Estricto de Figuras (Density Budget):**
   - Máximo **2 diagramas por sección**.
   - Siempre intercalar prosa analítica entre figuras. Queda terminantemente prohibido crear galerías continuas de diagramas.
5. **Convenios Tipográficos y de Etiquetas:**
   - Títulos de figuras: 1 o 2 palabras, en MAYÚSCULAS, sin puntuación interna, enmarcados como `[ TITLE ]`.
   - Etiquetas de nodos y filas: en minúsculas y lenguaje directo (`auth middleware`, no `AuthMiddleware Service Component`).
6. **Gramática Universal de Markdown:**
   - `**bold**`: Selección activa, total, hito actual o acento.
   - `*italic*`: Próximo paso, opción descartada o contexto secundario.
   - `- label: value`: Fila de especificación o clave-valor.
   - `x — note`: Nota o causa asociada atenuada (~0.4 opacidad).
   - `a → b → c`: Secuencia o flujo de ejecución.
   - `- [x] done`: Tarea completada (`[ ]` pendiente).
   - `| table |`: Matriz comparativa o conjunto de métricas tabulares (números con `tabular-nums` alineados a la derecha).
7. **Integración con Shadcn Registry (Cero Paquetes Fantasma):**
   - Los componentes React no son un paquete npm instalable con `npm install @mdxcn`. Se instalan copiando código fuente vía Shadcn CLI:
     ```bash
     bunx --bun shadcn@latest add https://mdxcn.dev/r/all.json
     ```
   - O componentes individuales: `https://mdxcn.dev/r/<slug>.json`.
8. **Prohibiciones Terminantes (Do Not):**
   - Prohibido inventar arte ASCII casero o inconsistente; copiar las estructuras canónicas oficiales de `references/ascii_cheatsheet.md`.
   - Prohibido incrustar SVG inline o Canvas en Markdown plano (en Living Docs usar Mermaid estándar o Fenced ASCII).
   - Prohibido usar gráficos circulares (pie charts); usar Stack o Waffle.
   - Prohibido pasar `palette` a Table, Sheet, Tree o Frame. La paleta por defecto usa un único acento (`--graph-accent`).
