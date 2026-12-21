# MRP MCP Service Responsibility

**Status:** Implemented.
**Global feature:** [Durable Pending Fragment Refresh](../README.md).

`@mrp/mcp-service` configures `MrpProducerClient` with a shared `PublicationOutbox` in
[`packages/mrp-mcp-service/src/cli.ts`](../../../../../packages/mrp-mcp-service/src/cli.ts).
`MRP_HOME` is accepted by the service environment contract in
[`config-types.ts`](../../../../../packages/mrp-mcp-service/src/types/config-types.ts).

The service still exposes only `mrp_upsert_scene_fragment`; it does not start automations,
collect source data, store credentials or transcripts, or expose refresh as an MCP operation.
The producer SDK owns validation and durable mutation. Existing MCP discovery and transport
tests remain the component boundary validation.

The service and relay must receive the same `MRP_HOME` value. Publication errors remain
visible through the existing MCP error response and never silently convert into success.
