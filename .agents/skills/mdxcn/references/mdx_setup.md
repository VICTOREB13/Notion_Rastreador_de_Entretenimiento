# Integración de @mdxcn en Stacks React / Next.js

Guía técnica para instalar y configurar componentes visuales de mdxcn en aplicaciones React, Next.js (App Router) y motores de contenido MDX.

---

## 1. Instalación vía Shadcn Registry

Los componentes de mdxcn no se distribuyen como una librería empaquetada en npm (`npm i @mdxcn` no existe). Se copian directamente en el directorio de la aplicación (`src/registry/default/` o `components/ui/`) utilizando el CLI oficial de Shadcn.

### Instalar Todos los Componentes
```bash
bunx --bun shadcn@latest add https://mdxcn.dev/r/all.json
```

### Instalar Componentes Específicos
```bash
# Timeline y eventos
bunx --bun shadcn@latest add https://mdxcn.dev/r/graph-timeline.json

# Comparación y matrices
bunx --bun shadcn@latest add https://mdxcn.dev/r/graph-compare.json

# Diffs de código
bunx --bun shadcn@latest add https://mdxcn.dev/r/graph-diff.json

# Uptime y métricas de salud
bunx --bun shadcn@latest add https://mdxcn.dev/r/graph-uptime.json
```

---

## 2. Dependencias Requeridas

Los componentes dependen únicamente de `motion` para transiciones de revelado suaves y predecibles (Shadcn CLI lo instala automáticamente al agregar componentes):

```bash
bun add motion
```

---

## 3. Configuración en Next.js (App Router)

En proyectos con `@next/mdx`, registrar los componentes en `mdx-components.tsx`:

```tsx
// mdx-components.tsx
import type { MDXComponents } from "mdx/types";
import { withMdxcn } from "@/registry/default/mdx/mdx";
import { GraphTimeline } from "@/registry/default/graph-timeline/graph-timeline";
import { GraphCompare } from "@/registry/default/graph-compare/graph-compare";
import { GraphDiff } from "@/registry/default/graph-diff/graph-diff";

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return withMdxcn({
    ...components,
    GraphTimeline,
    GraphCompare,
    GraphDiff,
  });
}
```

### Comportamiento Automático de `withMdxcn`
El envoltorio `withMdxcn` transforma automáticamente la sintaxis estándar de GitHub Markdown en componentes enmarcados sin requerir tags JSX explícitos:
- `> [!NOTE]`, `> [!WARNING]`, `> [!TIP]` → `<Callout>` enmarcado.
- `console` o `bash` con `$ ` → `<Terminal>` enmarcado.
- Citas con atribución `> ... \n> — Autor, Entidad` → `<Quote>`.
- Notas al pie `text[^1]` → `<Footnotes>`.

---

## 4. Tokens de Diseño y Variables CSS

Al instalar vía Shadcn CLI, el registro inyecta automáticamente en tu hoja de estilos los tokens `--graph-accent`, `--graph-accent-2`, `--graph-accent-3`, `--graph-frame`, `--graph-muted`, `--graph-faint` (claro/oscuro) y las utilidades `@utility graph-frame`, `graph-rule` y `graph-rule-y`.

Solo sobreescribe tokens si necesitas personalizar el acento o el fondo sobre una superficie distinta a `--background`:

```css
:root {
  --graph-accent: oklch(0.5 0.18 255);
  --graph-frame: oklch(0.205 0 0 / 0.28);
  --graph-muted: oklch(0.52 0 0);
  /* Opcional en contenedores con superficie distinta al fondo de página: */
  /* --graph-surface: var(--card); */
}

.dark {
  --graph-accent: oklch(0.7 0.12 255);
  --graph-frame: oklch(0.48 0 0);
  --graph-muted: oklch(0.6 0 0);
}
```

---

## 5. Sintaxis en Archivos MDX

Dentro de páginas `.mdx`, encapsular el contenido en Markdown estándar dentro de la etiqueta del componente:

```mdx
# Actualización del Servicio

Resumen del incidente ocurrido en el pipeline de transacciones:

<GraphTimeline title="INCIDENTE">

- 10:15: p95 superó 600ms en el cluster primario
- **10:22: activación de réplica de lectura secundaria**
- *10:45: normalización total del tráfico*

</GraphTimeline>

La migración de esquemas se completó de acuerdo a la matriz:

<GraphCompare title="SERVICIOS">

| Servicio     | Latencia | Disponibilidad |
| ------------ | -------- | -------------- |
| **Auth V2**  | **12ms** | **99.99%**     |
| Legacy Auth  | 145ms    | 99.80%         |

</GraphCompare>
```
