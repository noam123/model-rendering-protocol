# App Manager MCP Service Responsibility

**Status:** Implemented as a separate local authoring service.  
**Global feature:** [Local Automation MCP Flow](../README.md).

`@mrp/app-manager-mcp-service` exposes local stdio tools for listing, reading, creating, and
updating app profiles. `packages/mrp-app-manager-mcp-service/src/server.ts` translates MCP
requests to `@mrp/app-manager`; `src/cli.ts` owns the local stdio process.

This service participates only in authoring-time app and scene selection. It never publishes
fragments and is never called by a scheduled automation at runtime. Keeping it separate from
`@mrp/mcp-service` prevents a remote publication server from treating its filesystem as the
user's profile store. Tests cover tool discovery, validated invocation, and error propagation.

The root `setup:copilot` command registers the active Node executable, absolute built CLI path,
and repository `cwd` while preserving optional environment such as `MRP_HOME`. Executing the
CLI through Node avoids generated-file and npm shim permission failures. Copilot spawns this
stdio-only service and owns its pipes and lifecycle; it is not an independently started
profile-management daemon.
