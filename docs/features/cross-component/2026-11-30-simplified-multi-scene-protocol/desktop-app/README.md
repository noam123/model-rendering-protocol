# desktop-app Ownership

**Status:** Implemented.

`@mrp/desktop-app` resolves the selected app profile and passes `appId`, `primarySceneId`, and
the ordered `sceneIds` list to the Electron SDK. Legacy environment-only launch remains a
single-scene app-scoped subscription.

The launcher preserves profile-isolated Electron state, native initial window sizing,
appearance resources, and launch-time secret injection. It does not determine scene labels or
content and does not persist relay state.

Tests verify that multi-scene profile order and primary-scene selection survive launch option
resolution. See the [global record](../) and
[Consumer App Profiles](../../2026-11-12-consumer-app-profiles/).
