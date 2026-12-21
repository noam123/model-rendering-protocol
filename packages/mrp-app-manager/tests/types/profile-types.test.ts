import assert from "node:assert/strict";
import test from "node:test";
import { AppProfileManifestSchema, AppProfileSchema } from "../../src/types/profile-types.js";

const timestamp = "2026-12-17T09:00:00.000Z";
const sessionId = "875f7e6d-5efa-4a3f-8dcc-03af0a81518d";

const versionTwoProfile = {
  schemaVersion: 2,
  appId: "dev-cockpit",
  displayName: "Developer Cockpit",
  consumerTarget: "mrp-desktop",
  connection: {
    relayUrl: "http://127.0.0.1:47821",
  },
  scenes: {
    primarySceneId: "scene.automation-cockpit",
    sceneIds: ["scene.automation-cockpit"],
  },
  window: {
    initialSize: "medium",
  },
  appearance: {},
  automation: {
    hosts: [
      {
        hostId: "copilot-primary",
        type: "github-copilot-app",
        agentController: {
          agentControllerSessionId: sessionId,
          extensionId: "mrp-github-copilot-agent-controller",
          credentialRef: "os-credential://mrp/dev-cockpit/copilot-primary",
        },
      },
    ],
    bindings: [
      {
        producerId: "workflow.my-work-items-summary",
        hostId: "copilot-primary",
        automationId: "d5440903-ee5c-4554-ac57-c075bec0cdff",
        allowedActions: ["mrp.automation.run"],
      },
    ],
  },
  createdAt: timestamp,
  updatedAt: timestamp,
} as const;

test("validates schema version 2 hosts and automation bindings", () => {
  const parsed = AppProfileSchema.parse(versionTwoProfile);

  assert.equal(parsed.automation?.hosts[0]?.agentController.agentControllerSessionId, sessionId);
  assert.deepEqual(parsed.automation?.bindings, versionTwoProfile.automation.bindings);
});

test("normalizes legacy GitHub Copilot host and extension identifiers", () => {
  const parsed = AppProfileSchema.parse({
    ...versionTwoProfile,
    automation: {
      ...versionTwoProfile.automation,
      hosts: [
        {
          hostId: "copilot-primary",
          type: "copilot-app",
          controller: {
            sessionId,
            extensionId: "mrp-controller-extension",
            credentialRef: "os-credential://mrp/dev-cockpit/copilot-primary",
          },
        },
      ],
    },
  });

  assert.equal(parsed.automation?.hosts[0]?.type, "github-copilot-app");
  assert.equal(parsed.automation?.hosts[0]?.agentController.extensionId, "mrp-github-copilot-agent-controller");
});

test("migrates a schema version 1 manifest to the current in-memory model", () => {
  const legacyProfile = {
    schemaVersion: 1,
    appId: "dev-cockpit",
    displayName: "Developer Cockpit",
    consumerTarget: "mrp-desktop",
    connection: {
      relayUrl: "http://127.0.0.1:47821",
    },
    scenes: {
      primarySceneId: "scene.automation-cockpit",
      sceneIds: ["scene.automation-cockpit"],
    },
    window: {
      initialSize: "medium",
    },
    appearance: {},
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  assert.equal(AppProfileSchema.safeParse(legacyProfile).success, false);

  const migrated = AppProfileManifestSchema.parse(legacyProfile);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.automation, undefined);
});

test("rejects duplicate producer bindings", () => {
  const duplicateBinding = {
    ...versionTwoProfile,
    automation: {
      ...versionTwoProfile.automation,
      bindings: [
        versionTwoProfile.automation.bindings[0],
        {
          ...versionTwoProfile.automation.bindings[0],
          automationId: "another-workflow",
        },
      ],
    },
  };

  assert.equal(AppProfileSchema.safeParse(duplicateBinding).success, false);
});

test("rejects duplicate host identifiers", () => {
  const duplicateHost = {
    ...versionTwoProfile,
    automation: {
      ...versionTwoProfile.automation,
      hosts: [
        versionTwoProfile.automation.hosts[0],
        {
          ...versionTwoProfile.automation.hosts[0],
          agentController: {
            ...versionTwoProfile.automation.hosts[0].agentController,
            agentControllerSessionId: "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
          },
        },
      ],
    },
  };

  assert.equal(AppProfileSchema.safeParse(duplicateHost).success, false);
});

test("rejects bindings that reference an unknown host", () => {
  const unknownHost = {
    ...versionTwoProfile,
    automation: {
      ...versionTwoProfile.automation,
      bindings: [
        {
          ...versionTwoProfile.automation.bindings[0],
          hostId: "missing-host",
        },
      ],
    },
  };

  assert.equal(AppProfileSchema.safeParse(unknownHost).success, false);
});

test("rejects duplicate allowed actions", () => {
  const duplicateAction = {
    ...versionTwoProfile,
    automation: {
      ...versionTwoProfile.automation,
      bindings: [
        {
          ...versionTwoProfile.automation.bindings[0],
          allowedActions: ["mrp.automation.run", "mrp.automation.run"],
        },
      ],
    },
  };

  assert.equal(AppProfileSchema.safeParse(duplicateAction).success, false);
});

test("rejects malformed Copilot agent controller identity, credentials, and transient fields", () => {
  assert.equal(
    AppProfileSchema.safeParse({
      ...versionTwoProfile,
      automation: {
        ...versionTwoProfile.automation,
        hosts: [
          {
            ...versionTwoProfile.automation.hosts[0],
            agentController: {
              ...versionTwoProfile.automation.hosts[0].agentController,
              agentControllerSessionId: "not-a-session-id",
            },
          },
        ],
      },
    }).success,
    false,
  );

  assert.equal(
    AppProfileSchema.safeParse({
      ...versionTwoProfile,
      automation: {
        ...versionTwoProfile.automation,
        hosts: [
          {
            ...versionTwoProfile.automation.hosts[0],
            agentController: {
              ...versionTwoProfile.automation.hosts[0].agentController,
              credentialRef: "plaintext-secret",
            },
          },
        ],
      },
    }).success,
    false,
  );

  assert.equal(
    AppProfileSchema.safeParse({
      ...versionTwoProfile,
      automation: {
        ...versionTwoProfile.automation,
        hosts: [
          {
            ...versionTwoProfile.automation.hosts[0],
            agentController: {
              ...versionTwoProfile.automation.hosts[0].agentController,
              port: 47821,
            },
          },
        ],
      },
    }).success,
    false,
  );
});
