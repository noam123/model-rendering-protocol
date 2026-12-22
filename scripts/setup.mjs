#!/usr/bin/env node

import { stdin, stdout } from "node:process";
import readline from "node:readline/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AppProfileManager, deriveAppId } from "../packages/mrp-app-manager/dist/index.js";
import { setupCopilotMcp } from "./setup-copilot-mcp.mjs";

const DEFAULT_RELAY_URL = "http://127.0.0.1:47821";
const WINDOW_SIZES = ["small", "medium", "large"];

function requireAnswer(value, label) {
  const trimmedValue = value.trim();
  if (trimmedValue.length === 0) {
    throw new Error(`${label} is required.`);
  }
  return trimmedValue;
}

function parseSelection(value, optionCount, label) {
  const selection = Number.parseInt(value, 10);
  if (!Number.isInteger(selection) || selection < 1 || selection > optionCount) {
    throw new Error(`${label} must be a number from 1 to ${optionCount}.`);
  }
  return selection - 1;
}

export function createTerminalPrompt(options = {}) {
  const input = options.input ?? stdin;
  const output = options.output ?? stdout;
  if (!input.isTTY || !output.isTTY) {
    throw new Error(
      "Guided setup requires an interactive terminal. Use a provider setup flavor such as 'npm run setup:ghcp' for non-interactive setup.",
    );
  }

  const terminal = readline.createInterface({ input, output });
  return {
    async input(message, defaultValue) {
      const defaultLabel = defaultValue === undefined ? "" : ` [${defaultValue}]`;
      const abortController = new AbortController();
      const cancel = () => abortController.abort();
      terminal.once("SIGINT", cancel);
      try {
        const answer = await terminal.question(`${message}${defaultLabel}: `, {
          signal: abortController.signal,
        });
        return answer.trim().length === 0 && defaultValue !== undefined ? defaultValue : answer;
      } finally {
        terminal.removeListener("SIGINT", cancel);
      }
    },
    print(message) {
      output.write(`${message}\n`);
    },
    close() {
      terminal.close();
    },
  };
}

async function selectOrCreateProfile(appManager, prompt) {
  const entries = await appManager.listAppProfiles();
  const validProfiles = entries.filter((entry) => entry.status === "ready").map((entry) => entry.app);
  const invalidProfiles = entries.filter((entry) => entry.status === "invalid");

  prompt.print("");
  prompt.print("MRP app profiles:");
  validProfiles.forEach((profile, index) => {
    prompt.print(`  ${index + 1}. ${profile.displayName} (${profile.appId})`);
  });
  invalidProfiles.forEach((profile) => {
    prompt.print(`  Ignoring invalid profile '${profile.appId}': ${profile.message}`);
  });

  if (validProfiles.length === 0) {
    prompt.print("  No valid profiles found. Create the first profile.");
    return createProfile(appManager, prompt);
  }

  const createOption = validProfiles.length + 1;
  prompt.print(`  ${createOption}. Create a new profile`);
  const selection = parseSelection(await prompt.input("Select a profile"), createOption, "Profile selection");
  if (selection < validProfiles.length) {
    return appManager.getAppProfile(validProfiles[selection].appId);
  }
  return createProfile(appManager, prompt);
}

async function createProfile(appManager, prompt) {
  const displayName = requireAnswer(await prompt.input("Display name"), "Display name");
  const appId = deriveAppId(displayName);
  const purpose = (await prompt.input("Purpose (optional)")).trim();
  const relayUrl = await prompt.input("Relay URL", DEFAULT_RELAY_URL);
  const sceneId = await prompt.input("Initial scene ID", `scene.${appId}`);

  prompt.print("Initial window size:");
  WINDOW_SIZES.forEach((size, index) => prompt.print(`  ${index + 1}. ${size}`));
  const initialSize =
    WINDOW_SIZES[parseSelection(await prompt.input("Select a size", "2"), WINDOW_SIZES.length, "Window size selection")];

  return appManager.createAppProfile({
    displayName,
    ...(purpose.length === 0 ? {} : { purpose }),
    consumerTarget: "mrp-desktop",
    relayUrl,
    sceneId,
    initialSize,
  });
}

export async function runGuidedSetup(options = {}) {
  const prompt = options.prompt ?? createTerminalPrompt(options);
  try {
    const copilotSetup = await (options.setupCopilot ?? setupCopilotMcp)(options);
    prompt.print(`Configured ${copilotSetup.serverNames.join(" and ")} in ${copilotSetup.configPath}.`);
    prompt.print(`Installed connect-automation-to-mrp under ${path.join(copilotSetup.copilotHome, "skills")}.`);

    const appManager =
      options.appManager ??
      new AppProfileManager({
        mrpHome: copilotSetup.mrpHome ?? process.env.MRP_HOME,
      });
    const profile = await selectOrCreateProfile(appManager, prompt);
    const launchCommand = `npm start --workspace @mrp/desktop-app -- --app-id ${profile.appId}`;

    prompt.print("");
    prompt.print(`Selected MRP app profile: ${profile.displayName} (${profile.appId})`);
    prompt.print("Restart Copilot so it reloads the MCP configuration.");
    prompt.print("Start the relay, then load this existing profile with:");
    prompt.print(launchCommand);

    return { copilotSetup, launchCommand, profile };
  } catch (error) {
    if (error?.code === "ABORT_ERR") {
      throw new Error("Guided setup was cancelled.", { cause: error });
    }
    throw error;
  } finally {
    prompt.close?.();
  }
}

async function main() {
  await runGuidedSetup();
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : "Guided MRP setup failed";
    console.error(message);
    process.exitCode = 1;
  });
}
