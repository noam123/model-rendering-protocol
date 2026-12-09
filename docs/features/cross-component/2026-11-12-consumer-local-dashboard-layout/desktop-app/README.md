# Desktop App Layout Responsibility

**Status:** Implemented; manual runtime acceptance remains pending.  
**Global feature:** [Consumer-Local Dashboard Layout](../README.md).

## Responsibility and Integration

MRP Desktop enables the reusable Electron SDK layout capability and supplies profile-isolated
runtime state. The host configuration is composed in `apps/desktop/src/main.ts`, while
`apps/desktop/src/profile-launch-utils.ts` resolves the profile-specific Electron `userData` path
under `~/.mrp/apps/<appId>/state/electron`.

The app does not implement grid algorithms or persist layout in the profile manifest. Its
responsibility is policy and isolation: enable customization for the official app and ensure
two profiles cannot share browser storage accidentally.

## Validation and Deferred Scope

Desktop build and profile-launch tests verify SDK option compatibility and isolated state
resolution. Manual acceptance must run multiple profiles, move and resize cards, relaunch, and
confirm each profile restores only its own layout. A profile-management UI for clearing layout
preferences and cross-device synchronization remain deferred.
