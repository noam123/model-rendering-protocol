# mrp-producer-sdk Ownership

**Status:** Implemented.

`@mrp/producer-sdk` validates and publishes the breaking v0.2 fragment contract to one
`(appId, sceneId, fragmentId)` resource. It exports the canonical scene, style, element, and
fragment schemas from `@mrp/core`.

The SDK preserves bounded retries and sanitized error classification. It does not discover
profiles, select scenes, collect domain data, or provide v0.1 compatibility.

Tests verify v0.2 request serialization, authentication, retry behavior, and sanitized
non-retryable failures. See the [global record](../).
