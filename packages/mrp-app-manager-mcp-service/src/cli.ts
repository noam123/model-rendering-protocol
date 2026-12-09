#!/usr/bin/env node

import { AppProfileManager } from "@mrp/app-manager";
import { startMrpAppManagerMcpService } from "./server.js";

try {
  const appManager = new AppProfileManager({
    ...(process.env.MRP_HOME ? { mrpHome: process.env.MRP_HOME } : {}),
  });
  await startMrpAppManagerMcpService({ appManager });
} catch (error) {
  const message = error instanceof Error ? error.message : "MRP app manager MCP service failed to start";
  console.error(message);
  process.exitCode = 1;
}
