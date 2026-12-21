# Renderer SDK and Desktop App Separation

> Component records: [`electron-sdk`](./electron-sdk/) and
> [`desktop-app`](./desktop-app/).

**Status:** Implemented.

**Owner boundary:** MRP owns reusable renderer SDKs and generic first-party container apps.
Consumer products own their branding, packaging, domain fixtures, and custom behavior in
separate repositories.

## User-Visible and Protocol Behavior

`@mrp/desktop-app` provides an out-of-box Electron consumer named **MRP Desktop**. It launches
visibly by default, connects to the configured relay and scene, and renders the same
authoritative MRP protocol state as any other Electron SDK consumer. No protocol message,
primitive, layout, presentation, or interaction contract changes.

`@mrp/electron-sdk` is now a reusable library rather than an executable product. Consumers
instantiate `ElectronMrpConsumerApplication` and provide application identity, relay
connection, optional Dock and tray resources, and window defaults.

MRP Desktop exposes an application-owned gear control beside the scene tabs for appearance
settings. Users can choose separate Dock and menu-bar PNG files, apply them without
restarting, restore the neutral defaults, and retain the choice across launches. Selected
resources are copied into the active appearance directory instead of depending on the original
path. Profile launches use the profile's managed `appearance` namespace; legacy launches use
Electron's application user-data directory. Menu-bar artwork is normalized to a 16-point height
so a large source PNG cannot occupy the full menu bar. Packaged defaults use adaptive macOS
template rendering, while user-selected images retain their original colors and transparency.
These settings are consumer-local and never enter an MRP scene, relay, producer prompt, or
protocol message.

The same dialog offers Light, Dark, System, and High contrast as a persisted, app-local
color mode above the icon controls. It overrides each scene's color mode only after a
successful local save; without a saved choice, scene behavior is unchanged. System follows
the OS, and restoring icon defaults preserves color mode. The independent profile theme ID
still applies. See [Consumer-Local Color Mode](../../components/electron-sdk/2026-12-21-local-color-mode.md)
for the SDK-owned implementation and failure behavior.

MRP Desktop also enables the SDK's consumer-local overview grid. Each producer fragment is one
movable and resizable card on the aggregate overview. The reusable SDK owns the responsive
12/6/1-column behavior, collision handling, reset, and local preference persistence. Detail
views continue to use producer-authored layout. Grid edits are local presentation preferences
and never become protocol interactions or relay mutations.

When MRP Desktop launches with an app profile, its managed appearance directory moves to that
profile's `appearance` namespace and Electron `userData` moves to `state/electron`. The
profile's optional theme ID overrides the scene theme for that consumer without replacing the
producer's other presentation intent.

Dock activation always restores, raises, and focuses the existing consumer window. A tray
click hides the window only when it is already visible and focused; otherwise it restores
and focuses it. This prevents an occluded or minimized window from being mistaken for a
visible interactive surface.

## Implemented Scope

- Moved the Electron renderer from `packages/client-sdks/electron` to
  `packages/renderer-sdks/electron`.
- Added a public library entry point for the Electron application, option types,
  capabilities, theme registry, and dashboard contracts.
- Removed the executable bootstrap, hard-coded Developer Dashboard identity, custom helmet
  resources, and domain-specific demo scene from the SDK.
- Added `apps/desktop` as a generic first-party host with neutral MRP icon sources and
  generated PNG resources.
- Added opt-in persistent appearance settings, native image selection, managed resource
  copies, and live Dock and menu-bar icon updates.
- Added profile-aware Desktop launch, profile-managed appearance resources, isolated Electron
  user data, and consumer-local theme override support.
- Added opt-in fragment-card overview customization to the SDK and enabled it in MRP Desktop.
- Added `apps/*` and `packages/renderer-sdks/*` to workspace discovery and updated build and
  Docker workspace paths.

## Deferred Scope

- Installable distribution, code signing, auto-update, and release packaging for MRP Desktop.
- Consumer app CLI administration, credential-store resolution, synchronization, and
  migrations beyond schema version 1.
- Extraction of browser-portable presentation into shared renderer models and React and
  Angular bindings.
- Browser, MCP Apps, Copilot canvas, mobile, and other native host adapters or official
  container apps.
- Scaffolding and packaging for external consumer products such as Developer Cockpit.

## Architecture and Safety Constraints

Renderer SDKs own reusable rendering, interaction capture, relay connectivity, and
platform-lifecycle primitives. Official apps may own generic identity, assets, startup
defaults, and distribution. Neither layer may collect producer-domain data, embed
consumer-specific fixtures, or execute producer-authoritative domain mutations.

Custom icons and product identity are application inputs. They are never SDK defaults. A
tailor-made consumer must live in its own repository and depend on `@mrp/electron-sdk`;
generic MRP Desktop assets are first-party product resources and remain under `apps/desktop`.
The SDK's appearance capability is opt-in so a custom product may disable user overrides and
enforce its packaged identity.

Overview layout customization is independently opt-in through
`layoutCustomization: { enabled: true }`. Producer semantic layout remains the default beneath
the consumer override, and narrow responsive rendering must not overwrite the saved canonical
placement. See [Consumer-Local Dashboard Layout](../2026-11-12-consumer-local-dashboard-layout/).

A custom consumer does not reimplement settings persistence or native file selection. It can
enable the shared capability when constructing the SDK application:

```ts
new ElectronMrpConsumerApplication({
  icons: packagedProductIcons,
  appearance: { allowIconCustomization: true },
});
```

Its packaged icons remain that product's defaults; the shared settings surface only manages
per-user overrides.

## Configuration and Operations

MRP Desktop reads `MRP_RELAY_URL` and `MRP_SCENE_ID` together. Optional
`MRP_API_KEY`, `MRP_ADMIN_API_KEY`, `MRP_SHOW_ON_LAUNCH`, `MRP_DISABLE_AUTO_HIDE`, and
`MRP_WIDGET_SIZE` values configure connection, management, and window behavior. The SDK
itself reads no environment variables.

Alternatively, MRP Desktop accepts `--app-id <app-id>` or `MRP_APP_ID`. Profile launch resolves
connection, scene, window, theme, appearance, and isolated state paths before Electron becomes
ready. Secret values remain environment inputs.

MRP Desktop enables icon customization through its gear control. Only PNG files are accepted.
User-selected menu-bar images retain their colors and transparency. Preferences and managed
copies are stored under the selected profile's `appearance` directory, or under Electron's
application user-data directory for a legacy environment-only launch.

Run the generic host with:

```bash
MRP_RELAY_URL=http://127.0.0.1:47821 \
MRP_SCENE_ID=scene.automation-cockpit \
npm start --workspace @mrp/desktop-app
```

## Validation Coverage

- `@mrp/electron-sdk` builds and type-checks as a library.
- `@mrp/desktop-app` builds and type-checks against the exported SDK API.
- Existing Electron renderer tests remain in the SDK package.
- Appearance preference serialization covers valid and malformed persisted settings.
- Grid coverage includes producer defaults, saved/new/removed fragment reconciliation,
  collision resolution, responsive conversion, breakpoints, and malformed preference parsing.
- A live MRP Desktop process can restore and focus its window from both application
  activation and tray interaction while retaining its relay connection.
- Two simultaneous profile-selected Desktop processes remain active with distinct
  profile-local Electron user-data directories.
- Workspace and lockfile resolution point `@mrp/electron-sdk` to its renderer-SDK location
  and `@mrp/desktop-app` to its app workspace.

## Follow-Up

- Add packaged distribution and profile selection UI for the official app. Keep the profile
  model aligned with [Consumer App Profiles](../2026-11-12-consumer-app-profiles/).
- Scaffold external custom consumers without copying SDK internals.
- Keep lifecycle behavior aligned with
  [Minimal Fragment Lifecycle Slice](../2026-11-12-minimal-lifecycle-slice/).
- Keep framework bindings and host adapters aligned with the
  [multi-platform consumer architecture](../../../architecture/2026-12-15-multi-platform-consumer-architecture.md).
- Keep package responsibilities aligned with
  [MCP and MRP](../../../architecture/2026-11-12-mcp-and-mrp.md) and interaction ownership aligned with
  [Producer-Authoritative Interactions](../2026-11-12-producer-authoritative-interactions/).
