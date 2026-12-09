# mrp-mcp-service Ownership

**Status:** Implemented.

`@mrp/mcp-service` exposes `mrp_upsert_scene_fragment` with the v0.2 schema inherited from the
producer SDK. It remains publication-only and never reads local app profiles or domain sources.

The service accepts one explicit app, scene, shell, and fragment per call and returns the
relay delivery receipt. Existing stdio and Streamable HTTP authentication boundaries remain
unchanged.

Native MCP tests verify tool discovery, schema exposure, invocation, and receipt forwarding.
Real automation prompts are not rewritten or run by this migration. See the
[global record](../).
