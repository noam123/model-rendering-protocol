# App Manager Responsibility

**Status:** Implemented for schema version 1 local profiles.  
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
round trips, isolation, locking, credentials, and invalid paths; `scripts/setup.test.mjs`
covers guided reuse and creation through the manager. Removal, migrations beyond version 1,
synchronization, and credential-store resolution remain deferred.
