# External Link Routing

**Status:** Implemented.  
**Owner:** `electron-sdk`.

## Behavior and Boundary

Generic link values rendered by MRP widgets open in the operating system browser rather than
an Electron child window. The Electron main process accepts only normalized `http:` and
`https:` URLs, invokes `shell.openExternal`, and denies the original window-open request.
Top-level renderer navigation to an accepted external URL is prevented and routed through the
same browser path.

The behavior is renderer infrastructure, not an ADO, Teams, ECS, Flight Control, Pull Request,
or Dev Cockpit rule. Producers continue to publish typed link values; the Electron consumer
owns safe presentation and host integration.

## Implementation and Safety

- `packages/renderer-sdks/electron/src/main/external-link-utils.ts` validates and normalizes
  external destinations.
- `packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts` installs the
  `setWindowOpenHandler` and navigation interception during window creation.
- Unsupported schemes such as `file:`, `javascript:`, and `data:` are rejected.
- Malformed URLs are rejected without opening a child window or navigating the MRP surface.
- Failed operating-system browser launches are reported through the existing Electron logger;
  they do not become success-shaped renderer navigation.

## Configuration and Operations

No protocol field, profile setting, credential, or producer change is required. This behavior
applies to all Electron SDK hosts.

## Validation

`packages/renderer-sdks/electron/tests/main/external-link.test.ts` covers accepted HTTP(S)
destinations, normalization, malformed input, and rejected schemes. Electron SDK type checking,
tests, and build validate the integration.

## Deferred Scope

- Custom scheme allowlists and profile-specific browser policy.
- In-app browsing or authenticated embedded web surfaces.
- Protocol actions that perform side effects; those remain governed by
  [producer-authoritative interactions](../../cross-component/2026-11-12-producer-authoritative-interactions/).
