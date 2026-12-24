---
title: Sistema de Diseño y Tokens UI/UX
tipo: design_system
estado: activo
fecha: 2026-12-24
tags: [proyecto, design-system, entretenimiento, ui, ux, tailwind, accesibilidad]
---

# Sistema de Diseño y Tokens UI/UX

> **Living Doc (SSoT Visual):** Referencia vigente de tokens, tipografía, arquitectura de componentes (`< 300 LoC`), microinteracciones, microcopy en lenguaje claro, accesibilidad WCAG y presupuesto DOM para el frontend web en Next.js.

## Tokens

### 1. Paleta Semántica (Modo Oscuro y Modo Claro)

- **Base Neutral (Obsidian Zinc / Crisp Zinc):**
  - *Modo Oscuro:* Background `#09090B`, superficie primaria `#111113`, superficie secundaria `#18181B`, bordes `rgba(255, 255, 255, 0.08)`, texto primario `#FAFAFA`, texto secundario `#A1A1AA`.
  - *Modo Claro:* Background `#FAFAFA`, superficie primaria `#FFFFFF`, bordes `#E4E4E7`, texto primario `#09090B`, texto secundario `#71717A`.
  - *Acento Primario Institucional:* `#EF4444` (Crimson / focus rings y `accent-color`).
- **Tokens del Dominio (Videojuegos y Cine):**
  - *Acento Steam:* `#66C0F4` / fondo `#1B2838`.
  - *Acento TMDB:* `#01B4E4` / fondo `#0D253F`.
  - *Estado "Por Jugar" / Pendiente:* `#F59E0B` (Ámbar).
  - *Estado "Jugando" / En Curso:* `#3B82F6` (Azul).
  - *Estado "Jugado" / Completado:* `#10B981` (Esmeralda).

### 2. Plataforma Web Moderna

- **Esquema de Color Nativo:** `color-scheme: light dark` en `:root`, sincronizado con la exportación `viewport: Viewport` en `layout.tsx`, `meta[name="color-scheme"]`, `themeColor` adaptativo (`#fafafa` / `#09090b`) y clases `.dark` / `.light`.
- **Scrollbars Estándar W3C:** `scrollbar-color` y `scrollbar-width: thin` (contraste `>= 3:1` usando `--scrollbar-thumb` y `--scrollbar-track`) con respaldo `@supports not (scrollbar-color: auto)`.
- **View Transitions de Tema:** Variables geométricas `--vt-x`, `--vt-y` y `--vt-r` vinculadas a `::view-transition-old(root)`, `.vt-active::view-transition-new(root)` y `@keyframes vt-expand`, respetando `@media (prefers-reduced-motion: reduce)`. La clase `.vt-active` se retira al completar `transition.finished`.

### 3. Tipografía, Radios y Relaciones de Aspecto

- **Marca e Imagotipo:** `Satoshi` (Bold / Black).
- **Display, Hero y Métricas:** `Outfit` (SemiBold / Bold con `tabular-nums`).
- **Cuerpo y Controles:** `Inter` / `Geist` (Regular con `line-height: 1.6` en sinopsis; Medium en controles).
- **Radios:** `rounded-full` (`9999px`) para píldoras/badges, `12px` para controles e inputs, `16px` (`rounded-2xl`) para tarjetas Bento.
- **Aspect Ratios:** Videojuegos `16:9` (`460x215`); pósters de películas `2:3` (`500x750`).

---

## Componentes

### 1. Cabecera Dual de 2 Filas (`BrandHeader.tsx`)

- Disposición responsiva `flex-col lg:flex-row lg:items-center` con columna izquierda `min-w-0 flex-1` y `whitespace-nowrap` en eyebrow (`Personal Engineering Suite` y `Obsidian & Crimson`) para evitar compresión vertical del `<h1>` en escritorio.
- Separación explícita entre:
  - `statusContent?: React.ReactNode`: indicadores de estado en vivo (`LiveGamingBadge` y badge SSE `Live Sync`).
  - `actions`: comandos directos (`Sync Notion`, `ThemeToggle`, `Analíticas`, `Telemetría & IA`).
- Navegación *Header-First* sin dock inferior flotante, despejando el área completa del catálogo.

### 2. Insignia en Vivo con Contraste Dual (`LiveGamingBadge.tsx`)

- Variantes calibradas para ambos modos de color:
  - Contenedor: `bg-emerald-50/90 dark:bg-emerald-950/60`.
  - Etiqueta y acentos: `text-emerald-700 dark:text-emerald-400`, `text-emerald-900 dark:text-emerald-200`, `text-emerald-950 dark:text-emerald-100`.
  - Fondo de contador/sesión: `bg-emerald-100/80 dark:bg-emerald-900/40`.

### 3. Barra de Filtros de 2 Niveles (`CatalogHeader.tsx`)

- **Nivel 1:** `SpringSegmentedControl` de categorías a la izquierda; selector de ordenamiento y landmark `<search role="search">` (`type="search"`, `inputMode="search"`, `enterKeyHint="search"`, insignia `<kbd>Ctrl+K</kbd>`) a la derecha.
- **Nivel 2:** Contenedor con `max-w-full overflow-x-auto` para `SpringSegmentedControl` de estado indivisible (`Todos`, `En Curso`, `Pendientes`, `Completados`), selector buscable de géneros con conteo (`CustomSelect`), filtro de rangos de fechas (`DATE_RANGE_OPTIONS`: `ALL`, `2026`, `2025`, `2024`, `2020-2023`, `2010-2019`, `CLASSIC`) y botón reactivo `Limpiar filtros` con badge numérico.
- Breakpoints alineados a `lg:flex-row` para mantener simetría entre tablet y escritorio.

### 4. Bento Cards Semánticas (`SpotlightCard`, `GameCard`, `MovieCard`)

- Raíz `<article>` con patrón de botón estirado (`<button type="button" className="card-action">` + `.card-action::after` + `:has(.card-action)`) para interacción accesible por teclado y mouse sin listeners redundantes.
- Efectos de iluminación mediante variables CSS nativas (`--mouse-x`, `--mouse-y`) para evitar re-renders innecesarios.
- Microinteracción táctil `active:scale-[0.985]` con respeto `motion-reduce:transform-none` y carga de portadas con `decoding="async"` y cross-fade compuesto (`opacity`/`transform`).

### 5. Modales, Popovers y Controles Segmentados Nativos

- **`DialogModal.tsx` e `ItemDetailModal.tsx`:** Implementados sobre `<dialog>` nativo en Top Layer (`showModal()`, `useId()`, `closedby`, `overscroll-behavior: contain`, `dialog::backdrop`, animación `@starting-style` + `allow-discrete`) con respaldo de puntero para cierre *light-dismiss* fuera de `getBoundingClientRect()`.
- **`CustomSelect.tsx`:** Lista de opciones en Top Layer vía `popover="auto"` y CSS Anchor Positioning (`anchorName`, `positionAnchor`, `position-area: block-end span-inline-end`, `position-try-fallbacks: flip-block, flip-inline`) con respaldo `@supports`. Navegación completa con `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape` y `aria-activedescendant`.
- **`SpringSegmentedControl.tsx`:** *Roving tabindex* (`tabIndex={0 | -1}`), navegación `ArrowLeft`/`ArrowRight`/`Home`/`End` consciente de RTL y píldora posicionada con CSS Anchor Positioning (`@supports (left: anchor(left))`) con respaldo `offsetLeft`.

### 6. Observación de Scroll y Fondo GPU

- **`ScrollToTop.tsx`:** Posicionado en `bottom-8` y activado por centinela `IntersectionObserver` (`300px`), restaurando el foco a `<main>` al ocultarse.
- **Fondo Fijo GPU:** Renderizado en `body::before` (`position: fixed; inset: 0; pointer-events: none; z-index: -1`) evitando `background-attachment: fixed`.

### 7. Directiva Anti-Slop de Microcopy (Plain Language)

- Prohibida la retórica inflada o de marketing genérico en UI.
- **Títulos y encabezados:** Máximo **5 palabras** directas e informativas.
- **Subtítulos y descripciones:** Máximo **1 línea** concisa.
- **Botones / CTAs:** **1 o 2 palabras** de acción física directa (*Guardar*, *Sincronizar*, *Limpiar*).
- **Mensajes de error y alertas:** **1 frase concreta** sin jerga opaca.

### 8. Checklist de Validación Visual, WCAG y Rendimiento

- [x] **Presupuesto DOM:** `< 800` nodos óptimo en vista principal (`< 1400` límite fatal; medidos `443` nodos en shell estático y `1,006` nodos con 12 tarjetas + Hero).
- [x] **Accesibilidad WCAG 2.1 AA:** Contraste `>= 4.5:1` en modo claro y oscuro, foco nativo en `<dialog>`, *roving tabindex* en controles segmentados, teclado completo en selectores y `<article>` con `.card-action::after`.
- [x] **Microcopy Anti-Slop:** Encabezados `<= 5` palabras, CTAs `1-2` palabras, sin términos prohibidos.
- [x] **Modularidad:** Componentes UI `< 300 LoC`.

---

## Documentos Relacionados

- [Arquitectura del Sistema](./architecture.md)
- [Especificación de API](./api_spec.md)
