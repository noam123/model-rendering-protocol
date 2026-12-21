# App Manager MCP Service Profile Responsibility

**Status:** Implemented for schema version 2 local stdio app, host-connection, and binding
authoring. Host-specific provisioning and repair remain planned.
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/app-manager-mcp-service` is the model-facing boundary for local profile management. It
exposes `mrp_list_apps`, `mrp_get_app`, `mrp_create_app`, `mrp_update_app`,
`mrp_upsert_automation_host`, and `mrp_upsert_automation_binding` from
`packages/mrp-app-manager-mcp-service/src/server-utils.ts` and delegates all validation and
persistence to `@mrp/app-manager`.

The service returns sanitized summaries and does not expose direct filesystem operations.
It is stdio-only so profile state remains on the user's machine. Errors from malformed input,
conflicts, and invalid storage are surfaced rather than converted to empty success results.
Server tests cover discovery, invocation, and manager error propagation.

`npm run setup` registers this service exactly as `setup:copilot` does, then performs guided
profile selection locally through the same `AppProfileManager` contract. The setup script does
not invoke MCP or duplicate manifest persistence. After Copilot restarts, the registered
service remains the model-facing profile boundary.

For schema version 2, this service remains the only model-facing local boundary for host and
binding persistence. Its typed operations create or replace validated host connections and
producer bindings through `@mrp/app-manager`; they do not provision or repair a host, connect
an extension, or launch an automation. The service does not accept arbitrary filesystem
paths, raw controller prompts, plaintext credentials, or relay snapshot content. Setup agents
must show and confirm any automation-definition mutation separately from these profile
changes.
