# Consumer-Local Color Mode

**Status:** Implemented in `electron-sdk`.

**Owner boundary:** The Electron SDK owns the Appearance dialog, validated local IPC,
preferences, and rendering override. Desktop already supplies profile-isolated settings
paths; it needs no new wiring. This is MRP monorepo code, not a change to upstream Electron.
Producers retain their scene styles, and no protocol, relay, report, or automation changes.

## User-Visible Behavior and Scope

Appearance places a labeled, keyboard-accessible **Light / Dark / System / High contrast**
radio group above the existing icon controls. A successful local save applies immediately
to every scene in this app and survives relaunch on this device. System follows changes to
the device appearance through CSS media queries, without another settings write.

Without a saved color override, the scene's `style.colorScheme` still applies (defaulting
to System). The dialog explains this inherited state and leaves the override choices
unselected until the user chooses one. Explicit System is an app-wide override, not a
synonym for inheriting each scene's style. The profile's independent theme ID continues
to select its renderer theme; color mode does not replace it.

Saving a color mode preserves icon preferences. **Restore icon defaults** clears only icon
paths, preserving the saved color mode. Settings errors are visible; failed saves leave
the last accepted selection and rendered mode unchanged. Concurrent Appearance updates
are serialized while saving, without taking keyboard focus away from the radio group.

## Architecture and Safety

[`appearance-settings-utils.ts`](../../../../packages/renderer-sdks/electron/src/main/appearance-settings-utils.ts)
validates the four existing color schemes on read and supplies the same guard for IPC.
Missing preferences mean no override. Malformed files or modes produce a warning and a
user-facing load notice; valid legacy icon paths remain usable.

[`mrp-consumer-application.ts`](../../../../packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts)
accepts an unknown IPC value, rejects unsupported modes or disabled customization, and
atomically writes merged preferences before changing its in-memory settings. The narrow
[`preload`](../../../../packages/renderer-sdks/electron/src/preload/index.ts) API exposes
`setAppearanceColorScheme`; it does not accept paths or scene updates.

[`MrpRenderer`](../../../../packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx)
uses the saved setting ahead of the active scene's color scheme. It does not rewrite
scene replicas, profile JSON, or incoming frames. Native radio semantics, visible focus,
a labeled modal dialog, saving status, and explicit load/save errors support interaction.
[`styles.css`](../../../../packages/renderer-sdks/electron/src/renderer/styles.css)
owns the responsive selector, native control color scheme, and dynamic System palette.
System-light uses the same warning/error tokens as explicit Light.

## Configuration and Operations

The existing `appearance.allowIconCustomization` opt-in enables the shared Appearance
surface, including color mode. MRP Desktop already enables it. There are no new environment
variables, profile fields, capabilities, protocol fields, dependencies, or network calls.

Preferences add optional `colorScheme` to the existing appearance JSON:

```json
{ "colorScheme": "dark" }
```

Profile launches store it at `<MRP_HOME>/apps/<appId>/appearance/preferences.json`.
Legacy/custom hosts retain their configured `settingsFilePath`, or Electron's
`userData/appearance.json` default. Profiles and devices remain isolated.
Rebuild the SDK and reload Desktop to activate changed application code; selecting a mode
in an updated app needs no restart or publication.

## Validation and Deferred Work

Focused tests cover all four persisted modes with both icon paths, legacy no-override
preferences, invalid values, corrupt/unreadable files, missing files, and propagated write
failures without replacing saved settings. Isolated Electron checks exercise actual
preload/IPC validation, per-app isolation, relaunch persistence, scene inheritance and
app-wide overrides, dynamic System changes, keyboard focus, icon reset preservation,
disk/IPC failures, and narrow layout using synthetic scenes without a relay.

Deferred: cross-device synchronization, clearing the color override back to scene ownership
through a new control, custom palettes, and changing native OS window chrome. Future settings
must preserve unrelated preference keys when saving or resetting their own values.
See [SDK/app separation](../../cross-component/2026-11-12-renderer-sdk-and-desktop-app/)
and [consumer app profiles](../../cross-component/2026-11-12-consumer-app-profiles/)
for host ownership, isolation, and the independent profile theme override.
