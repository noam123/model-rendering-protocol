import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerAppManagerTools } from "./server-utils.js";
import type { MrpAppManagerMcpServiceOptions } from "./types/server-types.js";

/** Creates the local MCP service for managed MRP app profiles. */
export function createMrpAppManagerMcpService(options: MrpAppManagerMcpServiceOptions): McpServer {
  const server = new McpServer({
    name: "mrp-app-manager-mcp-service",
    version: "0.1.0",
  });

  registerAppManagerTools(server, options.appManager);
  return server;
}

/** Starts the app-manager MCP service on stdio. */
export async function startMrpAppManagerMcpService(options: MrpAppManagerMcpServiceOptions): Promise<void> {
  const server = createMrpAppManagerMcpService(options);
  await server.connect(new StdioServerTransport());
}
