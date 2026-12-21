# Automation Adapter App-Profile Responsibility

**Status:** Authenticated per-host loopback server and in-memory connection health implemented;
app-profile version 2 runtime startup is planned and current bindings are injected directly.
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/automation-adapter` consumes trusted, resolved automation configuration for one or more
MRP apps. It does not scan `$MRP_HOME`, parse `app.json` directly, or treat relay snapshots as
configuration. `@mrp/app-manager` validates and resolves version 2 profiles, and the relay
launcher passes sanitized controller and binding records into the adapter runtime.

Each binding is scoped by `(appId, producerId)` and contains a `hostId`, saved automation ID,
and explicit action allow-list. The referenced host connection selects a discriminated
host-specific strategy configuration. A Copilot connection contains its current controller
session, extension identity, and opaque credential reference; another host may contain only
the fields required by its direct lifecycle API or bridge. The adapter rejects missing,
duplicate, cross-app, dangling-host, or unsupported bindings before invoking a host strategy.

The adapter never persists transient WebSocket ports, extension process IDs, connection
state, host run IDs, or plaintext credentials. It may keep bounded in-memory connection and
deduplication state, while durable event-result persistence remains a separate adapter/relay
design concern.

The implemented GitHub Copilot server receives resolved scope and secret configuration from
its trusted caller, generates short-lived random challenges, verifies HMAC proof with
constant-time comparison, permits one active authenticated socket, and reports
`listening`, `authenticated`, `disconnected`, or `stopped` health. It does not read
`app.json` or resolve credentials itself.

Validation must cover two apps reusing the same `producerId`, multiple hosts in one app,
multiple instances of one host type, profile reload, host rotation, duplicate host IDs,
dangling binding host references, duplicate bindings, malformed allow-lists, missing
credential resolution, and rejection when producer-authored snapshot declarations lack a
matching trusted binding.

See
[Automation Adapter and Managed Configuration](../../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md).
