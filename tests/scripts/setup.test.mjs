import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { AppProfileManager } from "../../packages/mrp-app-manager/dist/index.js";
import { createTerminalPrompt, runGuidedSetup } from "../../scripts/setup.mjs";

function createPrompt(answers) {
  const messages = [];
  let answerIndex = 0;
  return {
    async input(_message, defaultValue) {
      const answer = answers[answerIndex];
      answerIndex += 1;
      if (answer instanceof Error) {
        throw answer;
      }
      return answer === "" && defaultValue !== undefined ? defaultValue : answer;
    },
    print(message) {
      messages.push(message);
    },
    close() {},
    messages,
  };
}

function createCopilotResult(mrpHome) {
  return {
    configPath: "/copilot/mcp-config.json",
    copilotHome: "/copilot",
    mrpHome,
    relayUrl: "http://127.0.0.1:47821",
    serverNames: ["mrp-app-manager", "mrp"],
  };
}

test("reuses an existing valid profile", async (context) => {
  const mrpHome = await mkdtemp(path.join(tmpdir(), "mrp-guided-setup-"));
  context.after(() => rm(mrpHome, { recursive: true, force: true }));
  const appManager = new AppProfileManager({ mrpHome });
  const existing = await appManager.createAppProfile({
    displayName: "Existing Cockpit",
    initialSize: "medium",
  });
  const prompt = createPrompt(["1"]);

  const result = await runGuidedSetup({
    appManager,
    prompt,
    setupCopilot: async () => createCopilotResult(mrpHome),
  });

  assert.equal(result.profile.appId, existing.appId);
  assert.equal(result.launchCommand, "npm start --workspace @mrp/desktop-app -- --app-id existing-cockpit");
  assert.match(prompt.messages.join("\n"), /Existing Cockpit \(existing-cockpit\)/);
});

test("creates a profile with derived defaults through AppProfileManager", async (context) => {
  const mrpHome = await mkdtemp(path.join(tmpdir(), "mrp-guided-setup-"));
  context.after(() => rm(mrpHome, { recursive: true, force: true }));
  const appManager = new AppProfileManager({ mrpHome });
  const prompt = createPrompt(["Operations Cockpit", "Shows current operational work", "", "", ""]);

  const result = await runGuidedSetup({
    appManager,
    prompt,
    setupCopilot: async () => createCopilotResult(mrpHome),
  });
  const persisted = JSON.parse(await readFile(path.join(mrpHome, "apps", "operations-cockpit", "app.json"), "utf8"));

  assert.equal(result.profile.appId, "operations-cockpit");
  assert.equal(persisted.purpose, "Shows current operational work");
  assert.equal(persisted.connection.relayUrl, "http://127.0.0.1:47821");
  assert.equal(persisted.scenes.primarySceneId, "scene.operations-cockpit");
  assert.equal(persisted.window.initialSize, "medium");
});

test("rejects invalid and cancelled input without creating a profile", async (context) => {
  const mrpHome = await mkdtemp(path.join(tmpdir(), "mrp-guided-setup-"));
  context.after(() => rm(mrpHome, { recursive: true, force: true }));
  const appManager = new AppProfileManager({ mrpHome });

  await assert.rejects(
    () =>
      runGuidedSetup({
        appManager,
        prompt: createPrompt(["", "", "http://127.0.0.1:47821", "scene.invalid", "2"]),
        setupCopilot: async () => createCopilotResult(mrpHome),
      }),
    /Display name is required/,
  );
  await assert.rejects(
    () =>
      runGuidedSetup({
        appManager,
        prompt: createPrompt([Object.assign(new Error("cancelled"), { code: "ABORT_ERR" })]),
        setupCopilot: async () => createCopilotResult(mrpHome),
      }),
    /Guided setup was cancelled/,
  );

  assert.deepEqual(await appManager.listAppProfiles(), []);
});

test("fails explicitly when interactive input is unavailable", () => {
  assert.throws(
    () =>
      createTerminalPrompt({
        input: { isTTY: false },
        output: { isTTY: false },
      }),
    /requires an interactive terminal.*setup:copilot/,
  );
});
