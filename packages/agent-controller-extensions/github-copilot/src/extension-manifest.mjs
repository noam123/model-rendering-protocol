export const GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_PROTOCOL_VERSION = 1;
export const GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID = "mrp-github-copilot-agent-controller";
export const GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_NAME = "mrp_github_copilot_agent_controller_attach";

export const GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_DECLARATION = {
  name: GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_NAME,
  description:
    "Attach and verify the GitHub Copilot agent controller session and local pairing credential for one configured MRP app host connection. " +
    "Use only during trusted MRP setup or health verification. " +
    "This tool authenticates the local adapter connection and returns sanitized session identity; it does not launch an automation.",
  parameters: {
    type: "object",
    properties: {
      appId: {
        type: "string",
        minLength: 1,
        maxLength: 64,
        pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
        description: "Validated MRP app ID.",
      },
      hostId: {
        type: "string",
        minLength: 1,
        maxLength: 128,
        pattern: "^[a-z0-9]+(?:[._-][a-z0-9]+)*$",
        description: "Configured automation host connection ID within the app.",
      },
      agentControllerSessionId: {
        type: "string",
        format: "uuid",
        description: "Exact GitHub Copilot agent controller session ID created or selected by trusted setup.",
      },
      adapterEndpoint: {
        type: "string",
        pattern:
          "^ws://(?:127\\.0\\.0\\.1|\\[::1\\]):[0-9]{1,5}/v1/apps/[a-z0-9]+(?:-[a-z0-9]+)*/automation-hosts/[a-z0-9]+(?:[._-][a-z0-9]+)*/agent-controller$",
        description: "Stable app-and-host-scoped numeric-loopback WebSocket endpoint for the automation adapter.",
      },
      credentialRef: {
        type: "string",
        pattern: "^os-credential://mrp/[a-z0-9]+(?:-[a-z0-9]+)*/[a-z0-9]+(?:[._-][a-z0-9]+)*$",
        description:
          "Opaque operating-system credential-store reference bound to this app and host. Never a plaintext secret.",
      },
    },
    required: ["appId", "hostId", "agentControllerSessionId", "adapterEndpoint", "credentialRef"],
    additionalProperties: false,
  },
};

export const EXTENSION_MANIFEST = {
  schemaVersion: 1,
  initialization: "module",
  tools: [GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_DECLARATION],
};
