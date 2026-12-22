import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  createGitHubCopilotAgentControllerBootstrap,
  parseGitHubCopilotAgentControllerBootstrap,
} from "../src/agent-controller-bootstrap.mjs";
import { AgentControllerConnectionError } from "../src/errors/agent-controller-connection-error.mjs";
import { GitHubCopilotAgentControllerAttachHandler } from "../src/github-copilot-agent-controller-attach-handler.mjs";
import {
  GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_DECLARATION,
  GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_NAME,
  GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID,
  GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_PROTOCOL_VERSION,
  EXTENSION_MANIFEST,
} from "../src/extension-manifest.mjs";
import { CredentialStoreError } from "@mrp/credential-store";

const agentControllerSessionId = "875f7e6d-5efa-4a3f-8dcc-03af0a81518d";
const args = {
  appId: "dev-cockpit",
  hostId: "copilot-primary",
  agentControllerSessionId,
  adapterEndpoint:
    "ws://127.0.0.1:47821/v1/apps/dev-cockpit/automation-hosts/copilot-primary/agent-controller",
  credentialRef: "os-credential://mrp/dev-cockpit/copilot-primary",
};

const resolveCredential = async () => "A".repeat(43);
const connectController = async () => ({ status: "authenticated" });
const rejectUnexpectedCredentialResolution = async () => {
  assert.fail("Credential resolution must not run before request and session validation.");
};
const rejectUnexpectedProfileRead = async () => {
  assert.fail("App profiles must not be read during explicit attachment.");
};
const explicitAttachProfileManager = {
  listAppProfiles: rejectUnexpectedProfileRead,
  getAppProfile: rejectUnexpectedProfileRead,
};
const attachHandler = new GitHubCopilotAgentControllerAttachHandler({
  profileManager: explicitAttachProfileManager,
  credentialResolver: resolveCredential,
  connectAgentController: connectController,
});
const attachHandlerWithoutCredentialResolution = new GitHubCopilotAgentControllerAttachHandler({
  profileManager: explicitAttachProfileManager,
  credentialResolver: rejectUnexpectedCredentialResolution,
  connectAgentController: connectController,
});

test("returns a sanitized attachment receipt when identities match and the credential resolves", async () => {
  const result = await attachHandler.requestAttachHandler({
    args,
    invocationSessionId: agentControllerSessionId,
    joinedSessionId: agentControllerSessionId,
  });

  assert.equal(result.resultType, "success");
  const receipt = JSON.parse(result.textResultForLlm);
  assert.deepEqual(receipt, {
    status: "attached",
    protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_PROTOCOL_VERSION,
    extensionId: GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID,
    tool: GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_NAME,
    appId: "dev-cockpit",
    hostId: "copilot-primary",
    agentControllerSessionId,
  });
  assert.equal("adapterEndpoint" in receipt, false);
  assert.equal("credentialRef" in receipt, false);
});

test("attaches the one configured host during extension process startup", async () => {
  let observedConnection;
  const profile = configuredProfile();
  const handler = new GitHubCopilotAgentControllerAttachHandler({
    profileManager: {
      listAppProfiles: async () => [{ status: "ready", app: { appId: profile.appId } }],
      getAppProfile: async () => profile,
    },
    credentialResolver: resolveCredential,
    connectAgentController: async (connection) => {
      observedConnection = connection;
      return { status: "authenticated" };
    },
  });

  const result = await handler.startUpAttachHandler(agentControllerSessionId);

  assert.equal(result.resultType, "success");
  assert.deepEqual(observedConnection, {
    endpoint: args.adapterEndpoint,
    scope: {
      appId: args.appId,
      hostId: args.hostId,
      agentControllerSessionId,
    },
    pairingSecret: "A".repeat(43),
  });
});

test("keeps ordinary sessions inactive when no configured host matches", async () => {
  const handler = new GitHubCopilotAgentControllerAttachHandler({
    profileManager: {
      listAppProfiles: async () => [{ status: "ready", app: { appId: "another-app" } }],
      getAppProfile: async () =>
        configuredProfile({
          appId: "another-app",
          configuredAgentControllerSessionId: "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
        }),
    },
    credentialResolver: rejectUnexpectedCredentialResolution,
    connectAgentController: connectController,
  });

  assert.deepEqual(await handler.startUpAttachHandler(agentControllerSessionId), {
    status: "not_configured",
  });
});

test("refuses ambiguous configured hosts without resolving credentials", async () => {
  const profiles = [
    configuredProfile({ appId: "first-app" }),
    configuredProfile({ appId: "second-app" }),
  ];
  const handler = new GitHubCopilotAgentControllerAttachHandler({
    profileManager: {
      listAppProfiles: async () =>
        profiles.map((profile) => ({
          status: "ready",
          app: { appId: profile.appId },
        })),
      getAppProfile: async (appId) => profiles.find((profile) => profile.appId === appId),
    },
    credentialResolver: rejectUnexpectedCredentialResolution,
    connectAgentController: connectController,
  });

  assert.deepEqual(await handler.startUpAttachHandler(agentControllerSessionId), {
    status: "ambiguous_configuration",
  });
});

test("rejects a requested agent controller session mismatch", async () => {
  const result = await attachHandlerWithoutCredentialResolution.requestAttachHandler({
    args: {
      ...args,
      agentControllerSessionId: "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
    },
    invocationSessionId: agentControllerSessionId,
    joinedSessionId: agentControllerSessionId,
  });

  assert.equal(result.resultType, "rejected");
  assert.match(result.textResultForLlm, /agent_controller_session_mismatch/);
});

test("fails when the tool invocation and joined session differ", async () => {
  const result = await attachHandlerWithoutCredentialResolution.requestAttachHandler({
    args,
    invocationSessionId: "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
    joinedSessionId: agentControllerSessionId,
  });

  assert.equal(result.resultType, "failure");
  assert.match(result.textResultForLlm, /agent_controller_session_unavailable/);
});

test("rejects malformed attach arguments defensively", async () => {
  const result = await attachHandlerWithoutCredentialResolution.requestAttachHandler({
    args: { appId: "dev-cockpit" },
    invocationSessionId: agentControllerSessionId,
    joinedSessionId: agentControllerSessionId,
  });

  assert.equal(result.resultType, "rejected");
  assert.match(result.textResultForLlm, /invalid_attach_request/);
});

test("fails with sanitized codes when the OS credential cannot be resolved", async () => {
  for (const [credentialCode, receiptCode] of [
    ["credential_not_found", "agent_controller_credential_not_found"],
    ["credential_store_unavailable", "agent_controller_credential_store_unavailable"],
    ["credential_value_invalid", "agent_controller_credential_invalid"],
  ]) {
    const attachHandlerWithCredentialFailure = new GitHubCopilotAgentControllerAttachHandler({
      profileManager: explicitAttachProfileManager,
      credentialResolver: async () => {
        throw new CredentialStoreError(credentialCode, "Sanitized credential failure.");
      },
      connectAgentController: connectController,
    });
    const result = await attachHandlerWithCredentialFailure.requestAttachHandler({
      args,
      invocationSessionId: agentControllerSessionId,
      joinedSessionId: agentControllerSessionId,
    });

    assert.equal(result.resultType, "failure");
    assert.deepEqual(JSON.parse(result.textResultForLlm), {
      status: "failed",
      code: receiptCode,
    });
    assert.doesNotMatch(result.textResultForLlm, /pairing-secret|credentialRef|adapterEndpoint/);
  }
});

test("rejects resolved secrets that do not match the pairing-secret contract", async () => {
  const attachHandlerWithInvalidCredential = new GitHubCopilotAgentControllerAttachHandler({
    profileManager: explicitAttachProfileManager,
    credentialResolver: async () => "weak-secret",
    connectAgentController: connectController,
  });
  const result = await attachHandlerWithInvalidCredential.requestAttachHandler({
    args,
    invocationSessionId: agentControllerSessionId,
    joinedSessionId: agentControllerSessionId,
  });

  assert.equal(result.resultType, "failure");
  assert.deepEqual(JSON.parse(result.textResultForLlm), {
    status: "failed",
    code: "agent_controller_credential_invalid",
  });
  assert.doesNotMatch(result.textResultForLlm, /weak-secret/);
});

test("fails with a sanitized code when authenticated pairing cannot be established", async () => {
  const attachHandlerWithConnectionFailure = new GitHubCopilotAgentControllerAttachHandler({
    profileManager: explicitAttachProfileManager,
    credentialResolver: resolveCredential,
    connectAgentController: async () => {
      throw new AgentControllerConnectionError("authentication_failed", "Sanitized connection failure.");
    },
  });
  const result = await attachHandlerWithConnectionFailure.requestAttachHandler({
    args,
    invocationSessionId: agentControllerSessionId,
    joinedSessionId: agentControllerSessionId,
  });

  assert.equal(result.resultType, "failure");
  assert.deepEqual(JSON.parse(result.textResultForLlm), {
    status: "failed",
    code: "agent_controller_connection_failed",
  });
  assert.doesNotMatch(result.textResultForLlm, /pairingSecret|credentialRef|adapterEndpoint/);
});

test("accepts only the dedicated numeric loopback adapter endpoint", () => {
  assert.equal(parseGitHubCopilotAgentControllerBootstrap(args).success, true);
  assert.equal(
    parseGitHubCopilotAgentControllerBootstrap({
      ...args,
      adapterEndpoint:
        "ws://[::1]:47821/v1/apps/dev-cockpit/automation-hosts/copilot-primary/agent-controller",
    }).success,
    true,
  );
  for (const adapterEndpoint of [
    "ws://127.0.0.1:47822/agent-controller",
    "ws://localhost:47822/agent-controller",
    "ws://192.168.1.10:47822/agent-controller",
    "wss://127.0.0.1:47822/agent-controller",
    "ws://user:password@127.0.0.1:47822/agent-controller",
    "ws://127.0.0.1:47822/another-path",
    "ws://127.0.0.1:47821/v1/apps/another-app/automation-hosts/copilot-primary/agent-controller",
    "ws://127.0.0.1:47821/v1/apps/dev-cockpit/automation-hosts/another-host/agent-controller",
    "ws://127.0.0.1:47822/agent-controller?token=secret",
  ]) {
    const result = parseGitHubCopilotAgentControllerBootstrap({
      ...args,
      adapterEndpoint,
    });
    assert.equal(result.success, false);
    assert.equal(result.code, "invalid_adapter_endpoint");
  }
});

test("derives the configured adapter endpoint from the validated relay origin", () => {
  assert.deepEqual(
    createGitHubCopilotAgentControllerBootstrap({
      appId: args.appId,
      hostId: args.hostId,
      relayUrl: "http://127.0.0.1:47821",
      agentControllerSessionId,
      credentialRef: args.credentialRef,
    }),
    args,
  );
});

test("binds the OS credential reference to the requested app and host", () => {
  assert.equal(parseGitHubCopilotAgentControllerBootstrap(args).success, true);
  for (const credentialRef of [
    "os-credential://mrp/another-app/copilot-primary",
    "os-credential://mrp/dev-cockpit/another-host",
    "os-credential://user:secret@mrp/dev-cockpit/copilot-primary",
    "os-credential://mrp/dev-cockpit/copilot-primary?secret=value",
    "plaintext-secret",
  ]) {
    const result = parseGitHubCopilotAgentControllerBootstrap({
      ...args,
      credentialRef,
    });
    assert.equal(result.success, false);
    assert.equal(result.code, "invalid_credential_ref");
  }
});

test("rejects undeclared fields and malformed controller session IDs", () => {
  for (const invalidArgs of [
    { ...args, secret: "must-not-be-accepted" },
    { ...args, agentControllerSessionId: "" },
    { ...args, agentControllerSessionId: "not-a-uuid" },
  ]) {
    const result = parseGitHubCopilotAgentControllerBootstrap(invalidArgs);
    assert.equal(result.success, false);
    assert.equal(result.code, "invalid_attach_request");
  }
});

function configuredProfile({
  appId = args.appId,
  configuredAgentControllerSessionId = agentControllerSessionId,
} = {}) {
  return {
    appId,
    connection: {
      relayUrl: "http://127.0.0.1:47821",
    },
    automation: {
      hosts: [
        {
          hostId: args.hostId,
          type: "github-copilot-app",
          agentController: {
            agentControllerSessionId: configuredAgentControllerSessionId,
            extensionId: GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID,
            credentialRef: `os-credential://mrp/${appId}/${args.hostId}`,
          },
        },
      ],
    },
  };
}

test("builds discovery metadata from the live tool declaration", async () => {
  assert.deepEqual(EXTENSION_MANIFEST.tools, [GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_DECLARATION]);

  const builtManifest = JSON.parse(await readFile(new URL("../dist/extension.json", import.meta.url), "utf8"));
  assert.deepEqual(builtManifest, EXTENSION_MANIFEST);

  const builtExtension = await readFile(new URL("../dist/extension.mjs", import.meta.url), "utf8");
  assert.match(builtExtension, /createRequire\(import\.meta\.url\)/);
  assert.match(builtExtension, /@microsoft\/copilot-sdk\/extension/);
  assert.match(builtExtension, /sendAndWait/);
  assert.match(builtExtension, /run_workflow/);
});
