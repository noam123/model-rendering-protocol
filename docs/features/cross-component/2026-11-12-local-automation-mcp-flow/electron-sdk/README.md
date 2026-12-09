# Electron SDK Consumption Responsibility

**Status:** Implemented for generic scene consumption.  
**Global feature:** [Local Automation MCP Flow](../README.md).

`@mrp/electron-sdk` connects to the app-scoped relay WebSocket, validates app and scene
identity, applies authoritative frames, renders generic primitives, and advertises supported
consumer capabilities. Connection lifecycle is owned by
`packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts` and
`src/main/node-websocket-adapter.ts`; rendering is owned by `src/renderer/mrp-renderer.tsx`.

The SDK never calls automation source systems or treats local optimistic state as canonical.
Reconnect must request or receive a keyframe before normal rendering resumes. Tests cover frame
handling, reconnect behavior, primitive rendering, capability contracts, and consumer-local
fallbacks.
