import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createCopilotMcpConfig, setupCopilotMcp, setupGithubCopilot } from "../../scripts/setup-copilot-mcp.mjs";

async function createFixture() {
  const root = await mkdtemp(path.join(tmpdir(), "mrp-copilot-setup-"));
  const repoRoot = path.join(root, "repo");
  const copilotHome = path.join(root, "copilot");
  const appManagerDirectory = path.join(repoRoot, "packages", "mrp-app-manager-mcp-service", "dist");
  const publicationDirectory = path.join(repoRoot, "packages", "mrp-mcp-service", "dist");
  const skillDirectory = path.join(repoRoot, ".github", "skills", "connect-automation-to-mrp");
  const extensionDirectory = path.join(repoRoot, "packages", "agent-controller-extensions", "github-copilot", "dist");
  await mkdir(appManagerDirectory, { recursive: true });
  await mkdir(publicationDirectory, { recursive: true });
  await mkdir(skillDirectory, { recursive: true });
  await mkdir(extensionDirectory, { recursive: true });
  await writeFile(path.join(appManagerDirectory, "cli.js"), "// app manager\n", { mode: 0o644 });
  await writeFile(path.join(publicationDirectory, "cli.js"), "// publication\n", { mode: 0o644 });
  await writeFile(path.join(skillDirectory, "SKILL.md"), "# Test skill\n");
  await writeFile(
    path.join(repoRoot, "packages", "agent-controller-extensions", "github-copilot", "package.json"),
    JSON.stringify({
      mrp: {
        copilotExtensionId: "mrp-github-copilot-agent-controller",
      },
    }),
  );
  await writeFile(path.join(extensionDirectory, "extension.json"), '{"name":"test"}\n');
  await writeFile(path.join(extensionDirectory, "extension.mjs"), "// extension\n");
  await writeFile(path.join(extensionDirectory, "extension.mjs.map"), "{}\n");
  return { copilotHome, repoRoot, root };
}

test("creates configuration and installs the skill without selecting an agent controller extension", async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.root, { recursive: true, force: true }));

  const result = await setupCopilotMcp(fixture);
  const config = JSON.parse(await readFile(result.configPath, "utf8"));

  assert.equal(config.mcpServers.mrp.cwd, fixture.repoRoot);
  assert.equal(config.mcpServers.mrp.command, process.execPath);
  assert.deepEqual(config.mcpServers.mrp.args, [
    path.join(fixture.repoRoot, "packages", "mrp-mcp-service", "dist", "cli.js"),
  ]);
  assert.deepEqual(config.mcpServers["mrp-app-manager"].args, [
    path.join(fixture.repoRoot, "packages", "mrp-app-manager-mcp-service", "dist", "cli.js"),
  ]);
  assert.equal(config.mcpServers.mrp.env.MRP_RELAY_URL, "http://127.0.0.1:47821");
  assert.equal(
    await readFile(path.join(fixture.copilotHome, "skills", "connect-automation-to-mrp", "SKILL.md"), "utf8"),
    "# Test skill\n",
  );
  assert.equal(result.extensionDirectory, undefined);
  await assert.rejects(() => stat(path.join(fixture.copilotHome, "extensions")), {
    code: "ENOENT",
  });
  assert.equal((await stat(result.configPath)).mode & 0o777, 0o600);
});

test("GitHub Copilot setup installs its controller extension and replaces a stale installation", async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.root, { recursive: true, force: true }));
  const installedExtensionDirectory = path.join(
    fixture.copilotHome,
    "extensions",
    "mrp-github-copilot-agent-controller",
  );
  await mkdir(installedExtensionDirectory, { recursive: true });
  await writeFile(path.join(installedExtensionDirectory, "stale.mjs"), "// stale\n");

  const result = await setupGithubCopilot(fixture);

  await assert.rejects(() => readFile(path.join(installedExtensionDirectory, "stale.mjs"), "utf8"), {
    code: "ENOENT",
  });
  assert.equal(await readFile(path.join(installedExtensionDirectory, "extension.mjs"), "utf8"), "// extension\n");
  assert.equal(result.extensionDirectory, installedExtensionDirectory);
});

test("rejects unknown internal agent controller extension selections", async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.root, { recursive: true, force: true }));

  await assert.rejects(
    () =>
      setupCopilotMcp({
        ...fixture,
        agentControllerExtension: "../other",
      }),
    /lowercase kebab-case/,
  );
  await assert.rejects(
    () =>
      setupCopilotMcp({
        ...fixture,
        agentControllerExtension: "unknown-host",
      }),
    /Unknown agent controller extension/,
  );
});

test("preserves unrelated configuration and existing MRP environment", async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.root, { recursive: true, force: true }));
  await mkdir(fixture.copilotHome, { recursive: true });
  const configPath = path.join(fixture.copilotHome, "mcp-config.json");
  await writeFile(
    configPath,
    JSON.stringify({
      feature: true,
      mcpServers: {
        other: { type: "local", command: "/other/server" },
        "mrp-app-manager": {
          type: "local",
          command: "/stale/app-manager",
          url: "https://stale.example/app-manager",
          env: { MRP_HOME: "/custom/mrp" },
        },
        mrp: {
          type: "local",
          command: "/stale/publication",
          url: "https://stale.example/publication",
          env: {
            MRP_API_KEY: "preserved-reference",
            MRP_RELAY_URL: "http://existing.example",
          },
        },
      },
    }),
    { mode: 0o640 },
  );
  await chmod(configPath, 0o640);

  await setupCopilotMcp(fixture);
  const config = JSON.parse(await readFile(configPath, "utf8"));

  assert.equal(config.feature, true);
  assert.deepEqual(config.mcpServers.other, {
    type: "local",
    command: "/other/server",
  });
  assert.equal(config.mcpServers["mrp-app-manager"].env.MRP_HOME, "/custom/mrp");
  assert.equal(config.mcpServers.mrp.env.MRP_API_KEY, "preserved-reference");
  assert.equal(config.mcpServers.mrp.env.MRP_RELAY_URL, "http://existing.example");
  assert.equal(config.mcpServers["mrp-app-manager"].url, undefined);
  assert.equal(config.mcpServers.mrp.url, undefined);
  assert.equal((await stat(configPath)).mode & 0o777, 0o640);
});

test("uses an explicit relay URL override", async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.root, { recursive: true, force: true }));
  const result = await setupCopilotMcp({
    ...fixture,
    relayUrl: "https://relay.example.test",
  });
  const config = JSON.parse(await readFile(result.configPath, "utf8"));

  assert.equal(config.mcpServers.mrp.env.MRP_RELAY_URL, "https://relay.example.test");
});

test("rejects malformed configuration without replacing it", async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.root, { recursive: true, force: true }));
  await mkdir(fixture.copilotHome, { recursive: true });
  const configPath = path.join(fixture.copilotHome, "mcp-config.json");
  const malformed = "{ not-json";
  await writeFile(configPath, malformed);

  await assert.rejects(() => setupCopilotMcp(fixture), /Cannot parse/);
  assert.equal(await readFile(configPath, "utf8"), malformed);
});

test("rejects invalid mcpServers and non-local MRP collisions", () => {
  assert.throws(
    () =>
      createCopilotMcpConfig(
        { mcpServers: [] },
        {
          appManagerCli: "/app-manager",
          nodeCommand: "/node",
          publicationCli: "/publication",
          repoRoot: "/repo",
        },
      ),
    /mcpServers must be a JSON object/,
  );
  assert.throws(
    () =>
      createCopilotMcpConfig(
        { mcpServers: { mrp: { type: "http", url: "https://example.test/mcp" } } },
        {
          appManagerCli: "/app-manager",
          nodeCommand: "/node",
          publicationCli: "/publication",
          repoRoot: "/repo",
        },
      ),
    /mcpServers.mrp is not a local server/,
  );
});

test("rejects an invalid relay URL", () => {
  assert.throws(
    () =>
      createCopilotMcpConfig(
        {},
        {
          appManagerCli: "/app-manager",
          nodeCommand: "/node",
          publicationCli: "/publication",
          relayUrl: "file:///tmp/relay",
          repoRoot: "/repo",
        },
      ),
    /must use HTTP or HTTPS/,
  );
});
