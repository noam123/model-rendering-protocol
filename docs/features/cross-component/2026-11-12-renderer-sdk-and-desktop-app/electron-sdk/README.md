# Electron SDK Responsibility

**Status:** Implemented.  
**Global feature:** [Renderer SDK and Desktop App Separation](../README.md).

## Responsibility and Interfaces

`@mrp/electron-sdk` is the reusable Electron consumer library. It owns relay connectivity,
window and tray lifecycle, renderer startup, capability advertisement, primitive rendering,
appearance-setting mechanics, presentation overrides, and optional overview layout
customization. Its public construction boundary is exported from
`packages/renderer-sdks/electron/src/index.ts`; host lifecycle behavior is implemented by
`packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts`.

The SDK accepts application identity, connection settings, icons, appearance policy, and
layout policy from a host. It does not read environment variables, select an app profile,
provide product branding, or execute producer-domain commands.

The current package contains both Electron host integration and React presentation. The
accepted multi-platform direction will move browser-portable presentation behind shared
renderer models and framework bindings while this package retains Electron lifecycle,
preload/IPC, native resources, and host policy. Shared protocol and replica behavior remains
in `@mrp/core`; no separate consumer-core package is planned.

## Architecture and Safety

Main-process code owns native resources and filesystem access. The renderer receives only
narrow preload capabilities from `src/preload/index.ts`. Theme and presentation overrides
remain consumer-local, while scene content stays producer-authoritative. Custom products can
disable appearance or layout customization without forking renderer internals.

## Validation and Follow-Up

Build and type checks cover the exported library boundary. Tests under `src/main/` and
`src/renderer/` cover appearance persistence, presentation precedence, rendering, and grid
layout. Distribution, signing, web/mobile SDKs, and custom-product scaffolding remain outside
this component. See the
[multi-platform consumer architecture](../../../../architecture/2026-12-15-multi-platform-consumer-architecture.md)
for the planned extraction boundary.
