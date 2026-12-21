# App Manager Responsibility

**Status:** Implemented for schema version 1 local profiles; schema version 2 automation
controller and binding configuration is accepted design and remains unimplemented.
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/app-manager` owns profile schema validation, filesystem-safe ID derivation, local list,
read, create, update, and launch resolution. The manifest contract is defined in
`packages/mrp-app-manager/src/types/profile-types.ts`; locking, atomic persistence, path validation, and
managed directory handling live in `src/app-profile-manager.ts`.

The root `npm run setup` flow imports the built manager instead of writing manifests itself.
It uses the manager to list valid profiles, derive a safe app ID, validate minimal creation
input, and persist the selected profile under the same managed namespace.

Profiles are runtime configuration under `$MRP_HOME/apps/<appId>`, not source repositories.
The manager rejects traversal, symlinked managed paths, malformed manifests, plaintext secrets,
and invalid scene subscriptions. Concurrent updates are serialized and valid profiles remain
discoverable when another entry is malformed. Tests in `app-profile-manager.test.ts` cover
round trips, isolation, locking, credentials, and invalid paths; `tests/scripts/setup.test.mjs`
covers guided reuse and creation through the manager. Removal, migrations beyond version 1,
synchronization, and credential-store resolution remain deferred.

Schema version 2 will extend the same atomic `app.json` manifest with:

- one app-scoped controller host, current session ID, extension ID, and opaque credential
  reference;
- zero or more bindings keyed by the profile's `appId` and a stable `producerId`;
- the saved automation ID and explicit action allow-list for each binding; and
- atomic agent-controller-session rotation after replacement health validation.

The manager will reject duplicate producer bindings, unknown hosts, empty action lists,
plaintext credentials, and transient runtime data such as ports, process IDs, connection
state, or run IDs. Relay snapshots remain outside profile management and cannot be promoted
into trusted binding configuration.
