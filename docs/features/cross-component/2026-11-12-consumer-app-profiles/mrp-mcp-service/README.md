# MRP MCP Service Profile Boundary

**Status:** Implemented as a negative ownership boundary.  
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/mcp-service` remains publication-only in both stdio and Streamable HTTP modes. Its server
surface in `packages/mrp-mcp-service/src/server.ts` advertises fragment publication and has no
dependency on `@mrp/app-manager`.

The selected `appId` and `sceneId` arrive as protocol publication data. The service does not
list profiles, resolve local paths, persist preferences, or accept plaintext profile secrets.
This separation allows a remote MCP publication service without confusing its filesystem for
the user's local profile store. Discovery tests ensure profile-management tools do not leak
into this service.
