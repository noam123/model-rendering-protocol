import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  closeHttpServer,
  isAuthorized,
  isLoopbackHost,
  registerPublicationTool,
  waitForShutdownSignal,
} from "./server-utils.js";
import type { MrpServiceTransportOptions } from "./types/config-types.js";
import type { MrpMcpHttpServiceOptions, MrpMcpServiceOptions, RunningMrpMcpHttpService } from "./types/server-types.js";

/** Creates an MCP server exposing the additive MRP publication tool. */
export function createMrpMcpService(options: MrpMcpServiceOptions): McpServer {
  const server = new McpServer({
    name: "mrp-mcp-service",
    version: "0.1.0",
  });

  registerPublicationTool(server, options.client);
  return server;
}

/** Starts the service over stdio or Streamable HTTP and waits for shutdown. */
export async function startMrpMcpService(
  options: MrpMcpServiceOptions,
  transport: MrpServiceTransportOptions,
): Promise<void> {
  if (transport.httpPort !== undefined) {
    const service = await startMrpMcpHttpService(
      { client: options.client },
      {
        port: transport.httpPort,
        host: transport.httpHost,
        apiKeys: transport.apiKeys,
      },
    );
    console.error(`mrp-mcp-service listening on http://${service.host}:${service.port}/mcp`);
    await waitForShutdownSignal();
    await service.close();
  } else {
    const server = createMrpMcpService(options);
    await server.connect(new StdioServerTransport());
  }
}

/** Starts a Streamable HTTP MCP service with optional bearer authentication. */
export async function startMrpMcpHttpService(
  options: MrpMcpServiceOptions,
  httpOptions: MrpMcpHttpServiceOptions,
): Promise<RunningMrpMcpHttpService> {
  const host = httpOptions.host ?? "127.0.0.1";
  const apiKeys = httpOptions.apiKeys ?? [];
  if (!isLoopbackHost(host) && apiKeys.length === 0) {
    throw new Error("MRP_MCP_API_KEYS is required when MRP MCP HTTP binds beyond loopback");
  }

  const httpServer = createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/mcp") {
      if (apiKeys.length > 0 && !isAuthorized(req.headers.authorization, apiKeys)) {
        res.writeHead(401, {
          "Content-Type": "application/json",
          "WWW-Authenticate": "Bearer",
        });
        res.end(JSON.stringify({ error: "unauthorized" }));
        return;
      }
      const server = createMrpMcpService({ client: options.client });
      const mcpTransport = new StreamableHTTPServerTransport();
      try {
        // MCP SDK transport declarations conflict under exactOptionalPropertyTypes.
        await server.connect(mcpTransport as unknown as Transport);
        await mcpTransport.handleRequest(req, res);
      } catch (error) {
        if (!res.headersSent) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "mcp_request_failed" }));
        } else {
          res.destroy(error instanceof Error ? error : undefined);
        }
      } finally {
        await server.close();
      }
    } else if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.listen(httpOptions.port, host, resolve);
    httpServer.once("error", reject);
  });

  const address = httpServer.address() as AddressInfo;
  return {
    host,
    port: address.port,
    close: () => closeHttpServer(httpServer),
  };
}
