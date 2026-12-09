# MRP Core App-Scoping Responsibility

**Status:** Implemented for protocol-visible app identity.  
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/core` defines app identity in scene, frame, receipt, and client contracts under
`packages/mrp-core/src/types/` and validates authoritative state in `src/state/scene-state.ts`.
Its responsibility is protocol scoping, not local profile preferences.

App identity and scene identity must travel together so identical scene and fragment IDs in
different apps remain isolated. Theme, window bounds, local appearance paths, credentials, and
consumer-local layout do not enter core protocol state. Core state and transport tests cover
identity validation and frame application. Tenant identity above `appId` remains deferred.
