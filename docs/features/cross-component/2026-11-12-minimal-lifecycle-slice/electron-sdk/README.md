# Electron SDK Lifecycle Responsibility

**Status:** Implemented and locally accepted for hide, restore, and administrative removal.
**Global feature:** [Minimal Fragment Lifecycle Slice](../README.md).

## Responsibility and Design

`@mrp/electron-sdk` owns consumer-local hidden fragment preferences and the UI actions
**Hide for me**, **Show again**, and **Remove from scene**. The dashboard filters owned overview
elements and detail tabs using fragment descriptors in
`packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx`. Administrative deletion crosses
the narrow preload boundary in `src/preload/index.ts`; credentials stay in the main process.

Local hide is reversible presentation state and never mutates canonical relay state. Removal is
explicit, confirmed, and version-aware. Unowned elements remain visible rather than being
silently dropped.

## Validation and Deferred Scope

Renderer tests cover hidden-fragment filtering and restoration. SDK validation also rejects
invalid native icon inputs used by lifecycle-capable hosts. Lifecycle classification,
automation ownership metadata, and reconciliation UI remain deferred.

Local runtime acceptance confirmed that **Hide for me** removed only the selected fragment,
**Show again** restored it with its detail view, and confirmed **Remove from scene** removed a
different fragment without affecting the retained fragment.
