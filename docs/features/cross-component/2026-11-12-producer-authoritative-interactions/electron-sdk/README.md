# Electron SDK Interaction Responsibility

**Status:** Navigation is implemented; invoke and reorder controls are deferred. Unsupported
producer roundtrips fail explicitly instead of returning success-shaped scaffold results.
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/electron-sdk` renders only interactions advertised by negotiated capabilities, captures
neutral user intent, sends interaction events, and waits for producer-authoritative state.
Capabilities are defined in
`packages/renderer-sdks/electron/src/shared/capabilities.ts`; the current interactive table
placeholder is in `src/renderer/widgets/InteractiveTableWidget.tsx`, and preload scaffolding is
in `src/preload/index.ts`.

The consumer must not receive producer credentials, resolve domain destinations, or treat an
optimistic reorder/invoke result as canonical. Invoke and reorder controls require completed
schema, relay routing, and capability negotiation before activation. Future tests cover event
payloads, unsupported actions, stale results, accessibility, and authoritative rerendering.

`sendInteractionEvent` currently returns a rejected result with an explicit implementation
detail. This preserves the public API shape without claiming that a domain mutation or
producer acknowledgement occurred.
