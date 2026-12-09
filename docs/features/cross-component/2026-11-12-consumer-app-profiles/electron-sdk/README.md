# Electron SDK Profile Responsibility

**Status:** Implemented for resolved host options and isolated consumer state.  
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/electron-sdk` consumes profile-resolved options supplied by a host: app and scene
identity, relay connection, theme override, appearance paths, and Electron state paths. The
option boundary is exported from `packages/renderer-sdks/electron/src/index.ts` and applied by
`src/main/mrp-consumer-application.ts`.

The SDK does not parse profile manifests or read `MRP_APP_ID`. It validates received frame
identity, keeps native and renderer filesystem access separated, and gives consumer-local theme
and layout preferences explicit precedence without mutating producer scene state. It now
receives ordered scene IDs and the primary scene, then opens one app-scoped connection. Tests
cover option propagation, style precedence, appearance storage, profile-local window-size
storage, isolated layout state, and profile-ordered scene presentation.

The renderer presents the ordered scene IDs as a sticky, full-height vertical navigation rail
beside a bounded scene pane. Scene buttons scroll within the rail, and consumer appearance
settings remain anchored at its bottom-left, while the selected scene retains the full
remaining width. This is consumer presentation only: it does not add protocol navigation
state, change scene order, or specialize the renderer for the Dev Cockpit profile.

The profile's initial size is a first-launch/reset fallback. After a manual resize, the SDK
atomically stores width and height in Electron's profile-isolated `userData` directory after a
short debounce and flushes the latest size during normal shutdown. Because completed resizes
are written before shutdown, a later process crash still restores the last persisted size.
Restored dimensions are clamped to the current primary display and do not enter MRP protocol
or app-profile state.

Links rendered by generic widgets remain semantic protocol values. Electron routes valid
HTTP(S) destinations to the operating system browser and denies child-window creation; see
[External link routing](../../../components/electron-sdk/2026-12-07-external-link-routing.md).

On macOS, the SDK installs the standard native application menu. Its View menu exposes
Toggle Full Screen with the platform-standard Control-Command-F shortcut. Full-screen state
is native consumer behavior: it does not add protocol data, profile configuration, or
persisted full-screen dimensions.
