# App Manager MCP Service Profile Responsibility

**Status:** Implemented for local stdio authoring.  
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/app-manager-mcp-service` is the model-facing boundary for local profile management. It
exposes `mrp_list_apps`, `mrp_get_app`, `mrp_create_app`, and `mrp_update_app` from
`packages/mrp-app-manager-mcp-service/src/server.ts` and delegates all validation and
persistence to `@mrp/app-manager`.

The service returns sanitized summaries and does not expose direct filesystem operations.
It is stdio-only so profile state remains on the user's machine. Errors from malformed input,
conflicts, and invalid storage are surfaced rather than converted to empty success results.
Server tests cover discovery, invocation, and manager error propagation.

`npm run setup` registers this service exactly as `setup:copilot` does, then performs guided
profile selection locally through the same `AppProfileManager` contract. The setup script does
not invoke MCP or duplicate manifest persistence. After Copilot restarts, the registered
service remains the model-facing profile boundary.
