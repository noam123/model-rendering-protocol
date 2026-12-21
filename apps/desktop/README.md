---
title: "@mrp/desktop-app"
description: "First-party MRP Desktop launcher with profile-isolated Electron state."
---

# @mrp/desktop-app

## Purpose

The generic first-party desktop app turns an MRP app profile into a running consumer.
It supplies branding, bundled icons, launch configuration, and Electron lifecycle wiring;
reusable transport and rendering stay in `@mrp/electron-sdk`
([src/main.ts:13](./src/main.ts#L13)).
It is a private workspace app, not the renderer SDK
([package.json:2](./package.json#L2)).

## High-Level Design

```mermaid
flowchart LR
  args["Launch arguments and environment"] --> config["Profile launch resolver"]
  manager["AppProfileManager"] --> config
  config --> host["Desktop main"]
  host --> sdk["ElectronMrpConsumerApplication"]
  sdk --> relay["MRP relay"]
  sdk --> ui["Dashboard window and tray"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

| Component                             | Responsibility                                                                                                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.ts`                             | Resolves configuration, sets Electron identity and `userData`, supplies icons, and wires lifecycle callbacks ([src/main.ts:13](./src/main.ts#L13)).                                           |
| `resolveDesktopLaunchConfiguration`   | Maps a profile or legacy environment configuration to SDK options ([src/profile-launch-utils.ts](./src/profile-launch-utils.ts)).                                                             |
| `resolveRequestedAppId`               | Gives `--app-id` precedence over `MRP_APP_ID` and rejects invalid argument forms ([src/profile-launch-utils.ts](./src/profile-launch-utils.ts)).                                              |
| `prepareProfileUserDataDirectory`     | Creates private user data and rejects a symlinked/non-directory target ([src/profile-launch-utils.ts](./src/profile-launch-utils.ts)).                                                        |
| `AppProfileManager.resolveAppProfile` | Resolves the managed manifest, state, and appearance roots ([../../packages/mrp-app-manager/src/app-profile-manager.ts:150](../../packages/mrp-app-manager/src/app-profile-manager.ts#L150)). |

## Launch Flow and State

```mermaid
flowchart LR
  select["Select app ID"] --> resolve["Resolve profile and secret inputs"]
  resolve --> isolate["Set profile-specific Electron userData"]
  isolate --> create["Construct SDK with managed appearance"]
  create --> ready["Electron ready: start consumer"]
  ready --> connect["Connect once to the profile app and ordered scenes"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

Profile launches use `$MRP_HOME/apps/<app-id>/state/electron` for mutable Electron data and
the profile's `appearance/` directory for icon preferences/resources. Profile relay, scene,
window, and theme settings take precedence over their legacy environment equivalents
([src/profile-launch-utils.ts](./src/profile-launch-utils.ts)).
The host enables SDK scene layout customization
([src/main.ts:28](./src/main.ts#L28)).
On macOS, the SDK-provided native View menu includes Toggle Full Screen and the standard
Control-Command-F shortcut.

## Running and Configuration

After installing dependencies and building the monorepo, launch from the root:

```bash
npm start --workspace @mrp/desktop-app -- --app-id <app-id>
```

The profile must already exist; create it through the
[local app-manager tools](../../packages/mrp-app-manager-mcp-service/README.md).
The start script builds this app, not all its workspace dependencies
([package.json:10](./package.json#L10)).

| Input                            | Meaning                                                                    |
| -------------------------------- | -------------------------------------------------------------------------- |
| `--app-id` / `MRP_APP_ID`        | Select a profile; argument wins.                                           |
| `MRP_HOME`                       | Override the default `~/.mrp` profile root.                                |
| `MRP_API_KEY`                    | Relay consumer credential supplied only at launch.                         |
| `MRP_ADMIN_API_KEY`              | Optional separate credential for confirmed fragment removal.               |
| `MRP_SHOW_ON_LAUNCH`             | Default `true`.                                                            |
| `MRP_DISABLE_AUTO_HIDE`          | Default `true`.                                                            |
| `MRP_RELAY_URL` + `MRP_SCENE_ID` | Legacy connection when no profile is selected; both are required together. |
| `MRP_WIDGET_SIZE`                | Legacy `small`, `medium`, or `large` initial size, default `medium`.       |

The resolver reads these inputs in [src/profile-launch-utils.ts](./src/profile-launch-utils.ts).
Legacy connections use app ID `mrp-desktop`. Without a profile or connection environment,
the app starts without a relay connection. A profile containing `credentialRef` still
requires explicit `MRP_API_KEY`: OS credential-store resolution is not implemented.

## Development and Boundaries

```bash
npm run build --workspace @mrp/desktop-app
npm run test --workspace @mrp/desktop-app
npm run typecheck --workspace @mrp/desktop-app
```

Run from the root after building the app-manager and Electron SDK. Existing tests verify
profile/environment precedence, isolated options, secret injection, and user-data path
checks ([tests/profile-launch.test.ts:13](./tests/profile-launch.test.ts#L13)).
Rendering and relay recovery are delegated to the SDK
([../../packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts:540](../../packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts#L540)).

The app does not collect ADO/Teams/GitHub data, run prioritization, or implement the planned
`state/widgets/...` personal task store. Product-specific applications should consume the
SDK rather than add their domain behavior to this generic launcher.

[Attention Scheduler](../../docs/architecture/2026-11-23-attention-context-scheduler.md) is
planned as an optional first-party monorepo module with its own domain store and deterministic
presenter, not task logic in this launcher. Its durable scheduling overrides are not the
historical private-overlay task files. Profile/configuration JSON and display state remain unchanged.

## Related Documentation

- [Electron SDK](../../packages/renderer-sdks/electron/README.md)
- [Consumer app profiles](../../docs/features/cross-component/2026-11-12-consumer-app-profiles/)
- [Local quick start](../../docs/setup/2026-11-12-quick-start.md)
- [Personal task queue plan](../../docs/features/cross-component/2026-11-12-personal-task-queue/)
