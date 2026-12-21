export interface MrpServiceEnvironment {
  MRP_RELAY_URL?: string;
  MRP_API_KEY?: string;
  MRP_CONNECTOR_TIMEOUT_MS?: string;
  MRP_CONNECTOR_MAX_ATTEMPTS?: string;
  MRP_MCP_PORT?: string;
  MRP_MCP_HOST?: string;
  MRP_MCP_API_KEYS?: string;
  MRP_HOME?: string;
}

export interface MrpServiceTransportOptions {
  httpPort: number | undefined;
  httpHost: string;
  apiKeys: string[];
}
