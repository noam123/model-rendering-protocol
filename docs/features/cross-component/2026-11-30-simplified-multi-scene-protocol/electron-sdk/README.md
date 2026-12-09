# electron-sdk Ownership

**Status:** Implemented.

`@mrp/electron-sdk` opens one app-scoped relay connection, subscribes to every configured
scene, maintains one `SceneState` per scene, and sends the ordered scene cache to the renderer.

The renderer starts on `primarySceneId`, shows tabs in profile `sceneIds` order, uses
`scene.label` for tab text, and switches locally. Inactive scenes continue receiving frames.
Fragment hide, restore, customizable-grid state, and removal remain keyed by app and scene.

The SDK applies consumer theme overrides to scene style without reintroducing scene viewport
or size fields. It rejects or refreshes failures per scene and ignores frames for unconfigured
scenes.

Tests cover scene-tab order, fragment visibility, responsive card placement, KPI slots,
capabilities, style override behavior, and the browser/preload build. Dynamic subscriptions
and deep-link navigation remain deferred. See the [global record](../).
