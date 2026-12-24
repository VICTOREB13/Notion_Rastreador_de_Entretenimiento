---
name: release-pipeline
description: >-
  Execute the deterministic 6-step release pipeline: verify CI + Walk PASS, inspect git log, bump semantic
  version, let W3 update Living Docs (overview/architecture), tag release, and publish with gh release create.
auto_load_skills:
  - artifact-standards
permissions:
  browser: false
  terminal: true
  file_system: read_write
---

# Deterministic Release Pipeline (release-pipeline)

Capacidad de empaquetado, actualización orgánica de Living Docs y publicación oficial vía GitHub Releases.

## Pipeline Determinista de 6 Pasos

1. **Verificación Pre-Build:** Confirmar `bun run check:all` en verde, `bun run score:skills >= 90` y Walk en vivo `PASS` en los PRs del Milestone.
2. **Inspección Diferencial (`git log`):** Auditar commits y PRs mergeados desde el último tag para inventariar cambios.
3. **Bump de Versión Sincronizado:** Actualizar versión semántica en manifiestos del proyecto (`package.json`, `pubspec.yaml`, etc.).
4. **Actualización Orgánica de Living Docs y Changelog (`W3 Release Scribe`):** Actualizar `artifacts/CHANGELOG.md` (`## [X.Y.Z] - YYYY-MM-DD`) junto con `artifacts/project_overview.md` y `artifacts/architecture/architecture.md` si cambió el alcance o arquitectura durante el Milestone. Al saltar de versión mayor (`1 -> 2`), archivar la serie previa en `artifacts/CHANGELOG_v<N>.md` es opcional/recomendado.
5. **Tag Anotado y Artefactos de Distribución:** Si existen binarios empaquetados, generar `dist/RELEASE_NOTES.md` con hashes SHA-256. Crear commit `chore(release): vX.Y.Z` y tag `git tag -a vX.Y.Z -m "Release vX.Y.Z"`.
6. **Publicación Oficial vía GitHub Releases (`gh`):**
   - Sin binarios extra: `gh release create vX.Y.Z --generate-notes --title "Release vX.Y.Z"`
   - Con binarios empaquetados: `gh release create vX.Y.Z dist/* --generate-notes --notes-file dist/RELEASE_NOTES.md --title "Release vX.Y.Z"`
