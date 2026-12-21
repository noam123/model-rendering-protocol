#!/usr/bin/env node

import { MrpProducerClient, PublicationOutbox } from "@mrp/producer-sdk";
import { loadProducerClientOptions, loadTransportOptions } from "./config-utils.js";
import { startMrpMcpService } from "./server.js";

try {
  const transport = loadTransportOptions(process.env);
  const client = new MrpProducerClient({
    ...loadProducerClientOptions(process.env),
    publicationOutbox: new PublicationOutbox({
      ...(process.env.MRP_HOME ? { mrpHome: process.env.MRP_HOME } : {}),
    }),
  });
  await startMrpMcpService({ client }, transport);
} catch (error) {
  const message = error instanceof Error ? error.message : "MRP MCP service failed to start";
  console.error(message);
  process.exitCode = 1;
}
