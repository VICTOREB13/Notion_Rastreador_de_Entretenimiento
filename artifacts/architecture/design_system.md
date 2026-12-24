---
title: Sistema de Diseño y Tokens UI/UX
tipo: design_system
estado: activo
fecha: 2026-12-24
tags: [proyecto, design-system, entretenimiento, ui, ux, tailwind, accesibilidad]
---

# Sistema de Diseño y Tokens UI/UX

> **Living Doc (SSoT Visual):** Referencia vigente de tipografía variable **Allo Friendly**, tokens de color y movimiento, arquitectura de componentes (`< 300 LoC`), microinteracciones, microcopy en lenguaje claro, accesibilidad WCAG 2.2 AA y presupuesto DOM para el frontend web.

## Tokens

### 1. Paleta Semántica (Modo Oscuro y Modo Claro)

- **Base Neutral (Obsidian Zinc / Crisp Zinc):**
  - *Modo Oscuro:* Background `#09090B`, superficie primaria `#111113`, superficie secundaria `#18181B`, bordes `rgba(255, 255, 255, 0.09)`, texto primario `#FAFAFA`, texto secundario `#A1A1AA` (contraste `>= 7:1`).
  - *Modo Claro:* Background `#FAFAFA`, superficie primaria `#FFFFFF`, bordes `rgba(0, 0, 0, 0.09)`, texto primario `#09090B`, texto secundario `#52525B` (`--muted-foreground`, contraste `>= 7:1`).
  - *Acento Primario:* `#EF4444` (Crimson / focus rings y `primary`).
- **Tokens del Dominio (Videojuegos y Cine):**
  - *Acento Steam:* `#66C0F4` / fondo `#1B2838`.
  - *Acento TMDB:* `#01B4E4` / variante accesible en claro `#0284C7` (sin acentos violetas o púrpuras).
  - *Estados:* Pendiente `#F59E0B` (Ámbar), En curso `#3B82F6` / `sky-500` (Azul), Completado `#10B981` (Esmeralda).

### 2. Tipografía Variable Allo Friendly (`AlloVariableFriendly.woff2`)

- **Fuente Principal (`--font-allo`):** `apps/web/src/app/fonts/AlloVariableFriendly.woff2` (`164,728` bytes / `160.9 KB`, licencia SIL OFL 1.1 en `OFL.txt`), cargada vía `next/font/local` con `preload: true`, `display: "swap"`, `adjustFontFallback: "Arial"` y `weight: "100 900"`.
- **Ejes Variables y Carácter:** Eje óptico `opsz` (`9–32`, activado globalmente con `font-optical-sizing: auto`), eje de peso `wght` (`100–900`) y redondez fija Friendly (`50`).
- **13 Funciones OpenType:** `kern`, `liga`, `clig`, `calt`, `tnum`, `ss01`, `ss02`, `ss03`, `cv01`, `cv02`, `case`, `zero`, `frac`.
- **Utilidades Tipográficas (`globals.css`):**
  - `.tabular-figures`: `font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1, "cv01" 1, "cv02" 1, "ss02" 1;` para KPIs, horas, calificaciones y fechas.
  - `.prose-notes`: `font-feature-settings: "clig" 0; line-height: 1.6; max-width: 65ch;` para opiniones personales y sinopsis.
  - `.eyebrow-caps`: `font-feature-settings: "case" 1;` para micro-encabezados en mayúsculas.
- **Fuente Monoespaciada (`--font-jetbrains-mono`):** `JetBrains Mono` (`400`, `500`) restringida estrictamente a `<kbd>`, versión del sistema, IDs técnicos (`Steam`, `TMDB`) y nombre del modelo IA.
- **Mapeo Tailwind (`@theme inline`):** `--font-display` y `--font-sans` apuntan a `var(--font-allo)`; `--font-mono` apunta a `var(--font-jetbrains-mono)`. Sin sobrescrituras literales en `:root`.
- **Escala Mínima:** Piso de `11px` únicamente en micro-etiquetas técnicas (`<kbd>`, versión, IDs), `>= 12px` en contenido legible y `14–16px` en opiniones y sinopsis.

### 3. Curvas de Movimiento, Sombras y Plataforma Moderna

- **Tokens de Movimiento (`:root`):**
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`
  - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`
  - `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`
- **Sombras en 2 Capas (Contacto + Ambiente):** `--shadow-card`, `--shadow-card-hover` y `--shadow-floating` calibradas por tema.
- **Scroll Nativo:** Sin librerías de *scroll-jacking*; `scroll-padding-top: 2rem` en `html` y `scroll-behavior: smooth` únicamente bajo `prefers-reduced-motion: no-preference`.
- **Plataforma Moderna:** `color-scheme: light dark`, scrollbars W3C (`scrollbar-color`, `scrollbar-width: thin`), View Transitions de tema (`vt-expand`), fondo radial GPU en `body::before`, y utilidades reales `@keyframes shiny-text-shimmer`, `.surface-enter` y `.scrollbar-none`.
- **Radios y Proporciones:** `rounded-xl` unificado en botones, controles e inputs; `rounded-2xl` en tarjetas y modales; videojuegos `16:9` (`aspect-video`) y películas `2:3` (`aspect-[2/3]` en vista Películas y `object-contain` con fondo difuminado en vista Colección).

---

## Componentes

### 1. Cabecera y Navegación (`BrandHeader.tsx`, `QuickSyncButton.tsx`)

- **Un único `<h1>` por página** (`BrandHeader.tsx`) acompañado de eyebrow breve (`Biblioteca personal`) y subtítulo de una línea.
- Separación entre `statusContent` (`LiveGamingBadge` como único indicador pulsante sutil cuando está en vivo + `Live Sync` estático) y `actions` (`Sync Notion`, `ThemeToggle`, `Analíticas`, `Sistema`).
- Skip link `"Ir al catálogo"` al inicio de `page.tsx` para acceso directo por teclado.

### 2. Vitrina Limpia con los 6 Datos Protagonistas

1. **Portada limpia:** Sin insignias apiladas encima en `GameCard.tsx` ni `MovieCard.tsx`; skeleton *shimmer* mientras carga y reinicio de `imageError`/`imageLoaded` cuando cambia la URL.
2. **Opinión personal (`summary ?? userNotes ?? personalSummary`):** Priorizada en tarjetas, Hero destacado y ficha detallada con `.prose-notes`.
3. **Calificación personal (`/5`):** Formato consistente (`4.5 / 5`, `4 / 5`, `0 / 5`) con `.tabular-figures` y `aria-label="Calificación personal X de 5"`.
4. **Horas jugadas:** Formato consistente con 1 decimal (`formatHours`) y barra de progreso GPU `scaleX` frente a HLTB.
5. **Fecha de culminación (`completionDate ?? completedAt`):** Visible en juegos y películas (más `startDate` en modal) y opción de ordenamiento por fecha de culminación en `CatalogHeader.tsx`.
6. **Resumen IA (`aiEnrichment.personalizedPitch`):** Etiquetado explícitamente junto al modelo guardado (`aiEnrichment.modelUsed` cuando existe).

### 3. Controles, Gráficos y Modales Nativos

- **Tarjetas Bento (`GameCard.tsx`, `MovieCard.tsx`):** Raíz `<article>` con `.card-action::after`, sin halo radial en cada tarjeta (reservado al Hero), elevación hover de `2px` y zoom `1.03` bajo `@media (hover: hover) and (pointer: fine)` con un solo bloque de transición CSS.
- **Hero Destacado (`AiRecommendationHero.tsx`):** `SpotlightCard` como `<article>` con `.card-action` en el único `<button>` (`"Ver ficha"`), evitando botones anidados.
- **Gráfico de Ritmo (`DarkIslandSplineCard.tsx`):** Sin datos ficticios; skeleton de carga, estado vacío honesto, puntos accesibles por teclado (`tabIndex`, `onFocus`/`onBlur`) y toque, `role="tooltip"` con `translate3d`, `role="group"` y resumen `sr-only`.
- **Progreso Segmentado (`SegmentedProgressCard.tsx`):** Una sola barra `role="progressbar"` con `mask-image` segmentado y relleno `scaleX`.
- **Modales (`DialogModal.tsx`, `ItemDetailModal.tsx`, `AnalyticsModal.tsx`, `TelemetryModal.tsx`):** Basados en `<dialog>` nativo con `<h2>` en títulos de modal, entrada `220ms` / salida `150ms` vía `--ease-out`, `overscroll-behavior: contain` y `role="alert"` en banners de error.
- **Selectores (`CustomSelect.tsx`) y Segmentos (`SpringSegmentedControl.tsx`):** Popover nativo con renderizado perezoso de opciones (`{isOpen && ...}`), `transform-origin` consciente del ancla y `@starting-style` (`180ms` entrada / `140ms` salida); píldora segmentada con `220ms var(--ease-out)` sin rebote ni deformación.
- **Desacople RPC (`apps/web/src/lib/api.ts`):** Cliente `fetch()` nativo tipado con `types.ts`, soporte `all=true` para evitar truncamientos, invalidación SSE de `["game"]` y `["movie"]` en `hooks.ts`, y validación `safeExternalUrl` (`http:` / `https:`).

### 4. Directiva Anti-Slop de Microcopy (Plain Language)

- **Encabezados:** Máximo 5 palabras directas.
- **Subtítulos:** Máximo 1 línea concisa.
- **Botones / CTAs:** 1–2 palabras físicas (*Ver ficha*, *Limpiar*, *Reintentar*, *Descargar*, *Cerrar*).
- **Errores:** 1 frase clara en `role="alert"` con acción de recuperación cuando aplica.

### 5. Checklist de Validación Visual, WCAG 2.2 AA y Rendimiento

- [x] **Presupuesto DOM:** Objetivo `< 800` nodos en vista principal (`SegmentedProgressCard` reducido a 1 barra semántica, tarjetas limpias sin badges apilados ni SVGs repetidos).
- [x] **Accesibilidad WCAG 2.2 AA:** Contraste `>= 4.5:1` en claro/oscuro, `<h1>` único, jerarquía `h1 -> h2 -> h3` sin saltos, skip link, teclado en gráfico/selectores/segmentos, target size `>= 44px` en móvil y `>= 24px` en escritorio, respeto a `prefers-reduced-motion`.
- [x] **Movimiento Limpio:** Cero `transition-all`, cero `animate-bounce`, cero rotaciones decorativas en hover, máximo 1 indicador pulsante en vivo.
- [x] **Modularidad:** Todos los archivos en `apps/web/src/` por debajo de `300 LoC`.

---

## Documentos Relacionados

- [Arquitectura del Sistema](./architecture.md)
- [Especificación de API](./api_spec.md)
