# Desktop App Responsibility

**Status:** Implemented as the generic first-party host.  
**Global feature:** [Renderer SDK and Desktop App Separation](../README.md).

## Responsibility and Interfaces

`@mrp/desktop-app` owns the MRP Desktop product shell: neutral identity and assets, environment
and profile launch resolution, application startup defaults, and enabling reusable SDK
capabilities. `apps/desktop/src/main.ts` composes the host with
`ElectronMrpConsumerApplication`; `apps/desktop/src/profile-launch-utils.ts` resolves profile-aware
connection, appearance, theme, window, and state paths.

The app may choose defaults and product policy, but it does not own protocol rendering,
relay transport, producer data, or domain actions. It depends on `@mrp/electron-sdk` and
`@mrp/app-manager` rather than copying their implementations.

## Operations and Validation

Legacy launches use relay and scene environment variables. Profile launches use `--app-id` or
`MRP_APP_ID`, keep secrets in launch-time environment values, and isolate Electron state under
the selected profile. `apps/desktop/tests/profile-launch.test.ts` verifies option precedence and
profile resolution; package builds verify compatibility with the SDK exports.

Installable packaging, signing, auto-update, and profile-selection UI remain deferred.
