# MRP MCP Service Responsibility

**Status:** Implemented for stdio and Streamable HTTP publication.  
**Global feature:** [Local Automation MCP Flow](../README.md).

`@mrp/mcp-service` exposes the protocol publication tool
`mrp_upsert_scene_fragment`, validates tool inputs, resolves runtime configuration, and
delegates authenticated publication to `@mrp/producer-sdk`. Tool registration and request
handling live in `packages/mrp-mcp-service/src/server.ts`; transport startup and configuration
live in `src/cli.ts` and `src/config.ts`.

The service is publication-only. It never reads local app profiles, queries domain systems, or
replaces the automation's normal output. Failure responses must preserve actionable
authentication, validation, timeout, and relay context without leaking credentials. Server and
configuration tests cover discovery, invocation, transport modes, and invalid settings.

For local Copilot integration, the root `setup:copilot` command writes the active Node
executable, absolute built CLI path, repository `cwd`, and relay environment into the host
configuration. Executing the CLI through Node avoids generated-file and npm shim permission
failures. Copilot spawns the stdio service and owns its pipes and lifecycle. An independently
started process is useful only for development/debugging because it is not attached to the
host's MCP client. Independently hosted Streamable HTTP mode remains supported when
`MRP_MCP_PORT` is configured.
