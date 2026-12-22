#!/usr/bin/env node

import { constants } from "node:fs";
import { access, chmod, cp, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_RELAY_URL = "http://127.0.0.1:47821";
const AGENT_CONTROLLER_EXTENSION_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MCP_SERVER_NAMES = ["mrp-app-manager", "mrp"];

function assertRecord(value, label) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object`);
  }
}

function assertSafeExistingServer(server, name) {
  if (server === undefined) {
    return;
  }
  assertRecord(server, `mcpServers.${name}`);
  if (server.type !== undefined && server.type !== "local") {
    throw new Error(
      `mcpServers.${name} is not a local server; remove or rename it before installing the local MRP server`,
    );
  }
}

function validateRelayUrl(value) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("MRP_RELAY_URL must be a non-empty HTTP(S) URL");
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("MRP_RELAY_URL must be a valid HTTP(S) URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("MRP_RELAY_URL must use HTTP or HTTPS");
  }
  return value;
}

function validateAgentControllerExtensionName(value) {
  if (typeof value !== "string" || !AGENT_CONTROLLER_EXTENSION_NAME_PATTERN.test(value)) {
    throw new Error("Agent controller extension names must use lowercase kebab-case");
  }
  return value;
}

export function createCopilotMcpConfig(currentConfig, options) {
  assertRecord(currentConfig, "Copilot MCP configuration");
  const currentServers = currentConfig.mcpServers ?? {};
  assertRecord(currentServers, "mcpServers");

  const currentAppManager = currentServers["mrp-app-manager"];
  const currentPublication = currentServers.mrp;
  assertSafeExistingServer(currentAppManager, "mrp-app-manager");
  assertSafeExistingServer(currentPublication, "mrp");

  const currentAppManagerEnv = currentAppManager?.env === undefined ? {} : currentAppManager.env;
  const currentPublicationEnv = currentPublication?.env === undefined ? {} : currentPublication.env;
  assertRecord(currentAppManagerEnv, "mcpServers.mrp-app-manager.env");
  assertRecord(currentPublicationEnv, "mcpServers.mrp.env");

  const relayUrl = validateRelayUrl(options.relayUrl ?? currentPublicationEnv.MRP_RELAY_URL ?? DEFAULT_RELAY_URL);
  const appManagerEnvironment = Object.keys(currentAppManagerEnv).length === 0 ? {} : { env: currentAppManagerEnv };

  return {
    ...currentConfig,
    mcpServers: {
      ...currentServers,
      "mrp-app-manager": {
        type: "local",
        command: options.nodeCommand,
        args: [options.appManagerCli],
        cwd: options.repoRoot,
        ...appManagerEnvironment,
        tools: ["*"],
      },
      mrp: {
        type: "local",
        command: options.nodeCommand,
        args: [options.publicationCli],
        cwd: options.repoRoot,
        env: {
          ...currentPublicationEnv,
          MRP_RELAY_URL: relayUrl,
        },
        tools: ["*"],
      },
    },
  };
}

async function readCopilotConfig(configPath) {
  try {
    const content = await readFile(configPath, "utf8");
    return {
      config: content.trim().length === 0 ? {} : JSON.parse(content),
      mode: (await stat(configPath)).mode & 0o777,
    };
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { config: {}, mode: 0o600 };
    }
    if (error instanceof SyntaxError) {
      throw new Error(`Cannot parse ${configPath}: ${error.message}`);
    }
    throw error;
  }
}

async function writeJsonAtomically(configPath, config, mode) {
  const directory = path.dirname(configPath);
  const temporaryPath = path.join(directory, `.${path.basename(configPath)}.${process.pid}.${Date.now()}.tmp`);
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporaryPath, `${JSON.stringify(config, null, 2)}\n`, {
      encoding: "utf8",
      mode,
    });
    await chmod(temporaryPath, mode);
    await rename(temporaryPath, configPath);
  } finally {
    await rm(temporaryPath, { force: true });
  }
}

async function replaceDirectory(source, destination) {
  const parent = path.dirname(destination);
  const suffix = `${process.pid}.${Date.now()}`;
  const temporaryPath = path.join(parent, `.${path.basename(destination)}.${suffix}.tmp`);
  const backupPath = path.join(parent, `.${path.basename(destination)}.${suffix}.backup`);
  await mkdir(parent, { recursive: true });
  await rm(temporaryPath, { recursive: true, force: true });
  await cp(source, temporaryPath, { recursive: true });

  let hasBackup = false;
  try {
    try {
      await rename(destination, backupPath);
      hasBackup = true;
    } catch (error) {
      if (error?.code !== "ENOENT") {
        throw error;
      }
    }
    await rename(temporaryPath, destination);
  } catch (error) {
    await rm(temporaryPath, { recursive: true, force: true });
    if (hasBackup) {
      await rename(backupPath, destination);
    }
    throw error;
  }
  if (hasBackup) {
    await rm(backupPath, { recursive: true, force: true });
  }
}

async function resolveAgentControllerExtension(repoRoot, extensionName) {
  if (extensionName === undefined) {
    return undefined;
  }

  validateAgentControllerExtensionName(extensionName);
  const packageDirectory = path.join(repoRoot, "packages", "agent-controller-extensions", extensionName);
  let packageConfig;
  try {
    packageConfig = JSON.parse(await readFile(path.join(packageDirectory, "package.json"), "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`Unknown agent controller extension: ${extensionName}`);
    }
    if (error instanceof SyntaxError) {
      throw new Error(`Cannot parse agent controller extension package metadata: ${extensionName}`);
    }
    throw error;
  }

  const extensionId = packageConfig?.mrp?.copilotExtensionId;
  validateAgentControllerExtensionName(extensionId);
  return {
    extensionId,
    source: path.join(packageDirectory, "dist"),
  };
}

export async function setupCopilotMcp(options = {}) {
  const repoRoot = path.resolve(options.repoRoot ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const copilotHome = path.resolve(options.copilotHome ?? process.env.COPILOT_HOME ?? path.join(homedir(), ".copilot"));
  const platform = options.platform ?? process.platform;
  const nodeCommand = path.resolve(options.nodeCommand ?? process.execPath);
  const appManagerCli = path.join(repoRoot, "packages", "mrp-app-manager-mcp-service", "dist", "cli.js");
  const publicationCli = path.join(repoRoot, "packages", "mrp-mcp-service", "dist", "cli.js");
  const skillSource = path.join(repoRoot, ".github", "skills", "connect-automation-to-mrp");
  const agentControllerExtension = await resolveAgentControllerExtension(repoRoot, options.agentControllerExtension);

  await access(nodeCommand, platform === "win32" ? constants.R_OK : constants.X_OK);
  const requiredPaths = [appManagerCli, publicationCli, skillSource];
  if (agentControllerExtension !== undefined) {
    requiredPaths.push(agentControllerExtension.source);
  }
  for (const requiredPath of requiredPaths) {
    await access(requiredPath, constants.R_OK);
  }

  const configPath = path.join(copilotHome, "mcp-config.json");
  const { config: currentConfig, mode } = await readCopilotConfig(configPath);
  const nextConfig = createCopilotMcpConfig(currentConfig, {
    appManagerCli,
    nodeCommand,
    publicationCli,
    relayUrl: options.relayUrl ?? process.env.MRP_RELAY_URL,
    repoRoot,
  });

  await writeJsonAtomically(configPath, nextConfig, mode);
  await replaceDirectory(skillSource, path.join(copilotHome, "skills", "connect-automation-to-mrp"));
  const extensionDirectory =
    agentControllerExtension === undefined
      ? undefined
      : path.join(copilotHome, "extensions", agentControllerExtension.extensionId);
  if (agentControllerExtension !== undefined) {
    await replaceDirectory(agentControllerExtension.source, extensionDirectory);
  }

  return {
    configPath,
    copilotHome,
    extensionDirectory,
    mrpHome: nextConfig.mcpServers["mrp-app-manager"].env?.MRP_HOME,
    relayUrl: nextConfig.mcpServers.mrp.env.MRP_RELAY_URL,
    serverNames: MCP_SERVER_NAMES,
  };
}

export function setupGithubCopilot(options = {}) {
  return setupCopilotMcp({
    ...options,
    agentControllerExtension: "github-copilot",
  });
}

async function main() {
  if (process.argv.length > 2) {
    throw new Error("setup:ghcp does not accept provider-selection arguments");
  }
  const result = await setupGithubCopilot();
  console.log(`Configured ${result.serverNames.join(" and ")} in ${result.configPath}.`);
  console.log(`Installed connect-automation-to-mrp under ${path.join(result.copilotHome, "skills")}.`);
  if (result.extensionDirectory !== undefined) {
    console.log(`Installed the selected agent controller extension under ${result.extensionDirectory}.`);
  }
  console.log(`Publication relay: ${result.relayUrl}`);
  console.log("Restart Copilot, then verify both MCP tool catalogs from a fresh session.");
  console.log("Start the relay and MRP Desktop separately; Copilot spawns both stdio MCP services.");
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : "Copilot MCP setup failed";
    console.error(message);
    process.exitCode = 1;
  });
}
