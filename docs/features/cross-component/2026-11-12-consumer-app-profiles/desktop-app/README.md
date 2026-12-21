# Desktop App Profile Responsibility

**Status:** Implemented for profile-selected launch.
**Global feature:** [Consumer App Profiles](../README.md).

MRP Desktop accepts `--app-id` or `MRP_APP_ID`, resolves the selected profile before Electron
startup, and passes app, scene, relay, window, theme, appearance, and state options to the
Electron SDK. Resolution and precedence are implemented in `apps/desktop/src/profile-launch-utils.ts`;
startup composition is in `apps/desktop/src/main.ts`.

Secrets remain environment inputs and are never copied into `app.json`. Each profile receives
its own `state/electron` user-data directory, which isolates managed appearance, layout, and
persisted native window-size state. Tests in `profile-launch.test.ts` cover argument precedence,
required credentials, profile resolution, and isolated paths. Profile selection UI, packaging,
and credential-store integration remain deferred.

The planned schema version 2 `automation` section does not become renderer configuration.
Desktop continues to consume only the profile fields required to launch the consumer. The
app-manager/relay composition root resolves controller and binding configuration for the
automation adapter, while agent controller credentials remain opaque references.
