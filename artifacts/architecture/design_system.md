---
tipo: design_system
proyecto: Notion_Rastreador_de_Entretenimiento
estado: activo
tags: [proyecto, design_system, entretenimiento, odd, nextjs, tailwind]
---

# 🎨 Especificación de Diseño: Notion Rastreador de Entretenimiento

> **Artefacto Vivo (SSoT Visual):** Documento maestro de interfaz, sistema de tokens, tipografía, arquitectura Bento (`< 300 LoC`), microinteracciones (`amicro` / `stack-enterprise`), microcopy **Anti-Slop / Plain Language** y presupuestos de DOM para el frontend Next.js 16.

---

## 🏛️ 1. Filosofía de Diseño y Principios Rectores

1. **Estética de Curaduría de Entretenimiento:** Fusión equilibrada entre la claridad estructurada de herramientas modernas (Linear/Raycast/Notion) y la inmersión visual de Steam y TMDB.
2. **Directiva Anti-Slop y Lenguaje Claro (Plain Language):**
   - Prohibida la retórica inflada o de marketing genérico en UI.
   - **Títulos y Encabezados:** Máximo **5 palabras** directas e informativas.
   - **Subtítulos y Descripciones:** Máximo **1 línea** concisa.
   - **Botones / CTAs:** **1 o 2 palabras** de acción física directa (*Guardar*, *Sincronizar*, *Limpiar*).
   - **Alertas y Errores:** **1 frase concreta** sin jerga opaca.
3. **Psicología Cognitiva (`design-everyday-things`):** Signifiers inequívocos para estados, affordances claros en tarjetas interactivas y feedback inmediato (`< 150ms`).
4. **Rendimiento y Límites Estrictos:** Composición GPU (`opacity`/`transform`), presupuesto de DOM **`< 800` nodos óptimo** (**`< 1400` límite fatal**) y archivos modulares **`< 300 LoC`**.

---

## 🎨 2. Sistema de Tokens: Dominio Actual vs. Preset por Defecto

### 2.1 Paleta Semántica (Oscuro y Claro)
- **Preset por Defecto (Base Zinc):**
  - *Modo Oscuro (Obsidian Zinc):* Background `#09090B`, Superficies `#111113`, Superficie secundaria `#18181B`, Bordes `rgba(255, 255, 255, 0.08)`, Texto primario `#FAFAFA`, Secundario `#A1A1AA`.
  - *Modo Claro (Crisp Zinc):* Background `#FAFAFA`, Superficies `#FFFFFF`, Bordes `#E4E4E7`, Texto primario `#09090B`, Secundario `#71717A`.
  - *Acento Primario Institucional:* `#EF4444` (Victor Engineer Red / Focus rings y `accent-color`).
- **Tokens Específicos del Dominio Actual (Videojuegos & Cine):**
  - *Acento Steam:* `#66C0F4` / Fondo `#1B2838` (plataforma PC / Steam).
  - *Acento TMDB:* `#01B4E4` / Fondo `#0D253F` (metadatos cinematográficos).
  - *Estado "Por Jugar" / Pendiente:* `#F59E0B` (Ámbar 500).
  - *Estado "Jugando" / En Curso:* `#3B82F6` (Azul 500).
  - *Estado "Jugado" / Completado:* `#10B981` (Esmeralda 500).

### 2.2 Tokens de Plataforma Web Moderna (Objetivos v2.7.0)
- **Esquema de Color Nativo:** `color-scheme: light dark` en `:root`, sincronizado con exportación `viewport: Viewport` en Next.js 16 y clases `.dark` / `.light`.
- **Scrollbars W3C:** `scrollbar-color` y `scrollbar-width: thin` con respaldo `@supports not (scrollbar-color: auto)`.
- **View Transitions de Tema:** Variables geométricas `--vt-x`, `--vt-y`, `--vt-r` vinculadas a `::view-transition-new(root)` (`@keyframes vt-expand`).

### 2.3 Tipografía y Jerarquía
- **Marca e Imagotipo:** `Satoshi` (Bold 700 / Black 900).
- **Display, Hero y Métricas:** `Outfit` (Bold 700 / SemiBold 600 con cifras tabulares `tabular-nums`).
- **Cuerpo y Controles:** `Inter` / `Geist` (Regular 400 con `line-height: 1.6` para sinopsis, Medium 500 para controles).

### 2.4 Radios, Aspect Ratios y Espaciado
- **Radios:** `rounded-full` (`9999px`) para pills/badges, `12px` para controles e inputs, `16px` (`rounded-2xl`) para tarjetas Bento.
- **Relación de Aspecto:** Videojuegos `16:9` (`460x215`), Películas póster `2:3` (`500x750`).

---

## 🧩 3. Arquitectura de Componentes & Layout (`< 300 LoC`)

1. **Navegación Header-First (`BrandHeader.tsx`):** Cabecera superior unificada con accesos directos a Telemetría & IA, Analíticas y Conmutador de Tema (sin dock flotante inferior).
2. **Barra de Comandos y Filtros (`CatalogHeader.tsx`):** Diseño en 2 niveles (Categoría + Sort + `<search>` landmark en Nivel 1; Estado indivisible + Género buscable con popover Top Layer + Rango de Fechas + Botón de reseteo en Nivel 2).
3. **Bento Cards Semánticas (`SpotlightCard`, `GameCard`, `MovieCard`):** Raíz `<article>` con patrón de botón estirado (`::after` + `:has(.card-action)`) para accesibilidad de teclado sin listeners artesanales.
4. **Modales Nativos y Popovers:** `<dialog>` nativo (`showModal()`, `overscroll-behavior: contain`) y menús con `popover="auto"` + CSS Anchor Positioning.

---

## ⚡ 4. Coreografía de Microinteracciones y Motion

1. **Respuesta Táctil:** Escala sutil `active:scale-[0.985]` en tarjetas con respeto WCAG `motion-reduce:transform-none`.
2. **Carga de Portadas:** `decoding="async"` y transición compuesta (`opacity 300ms ease, transform 700ms ease-out`) evitando colisiones de `twMerge`.
3. **Observación Pasiva de Scroll:** `ScrollToTop.tsx` posicionado en `bottom-8` mediante centinela `IntersectionObserver` y fondo fijo en capa GPU `body::before`.

---

## 📋 5. Checklist de Validación Visual y WCAG

- [ ] **Presupuesto DOM:** `< 800` nodos óptimo en vista principal (`< 1400` límite fatal).
- [ ] **Accesibilidad (WCAG 2.1 AA):** Contraste `>= 4.5:1`, navegación completa por teclado (roving `tabIndex` en controles segmentados, flechas en selects, foco nativo en `<dialog>`).
- [ ] **Microcopy Anti-Slop:** Encabezados `<= 5` palabras, CTAs `1-2` palabras, cero términos prohibidos.
- [ ] **Modularidad:** Todos los componentes UI `< 300 LoC`.

---

## 📚 Especificaciones Técnicas y Contratos Relacionados

- **Arquitectura del Sistema:** [[PRJ_Notion_Rastreador_de_Entretenimiento_architecture|Arquitectura del Sistema]]
- **Abstracciones del Sistema y Código:** [[PRJ_Notion_Rastreador_de_Entretenimiento_abstractions|Abstracciones y Data Seams]]
- **Contrato de Datos y API:** [[PRJ_Notion_Rastreador_de_Entretenimiento_api_spec|Especificación de API y Modelos SQLite]]
