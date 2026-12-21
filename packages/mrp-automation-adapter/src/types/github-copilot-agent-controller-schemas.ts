import { z } from "zod";
import { GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION } from "../automation-hosts/github-copilot/github-copilot-agent-controller-protocol.js";

const AppIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const HostIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/);

const GitHubCopilotAgentControllerScopeSchema = z
  .object({
    appId: AppIdSchema,
    hostId: HostIdSchema,
    agentControllerSessionId: z.string().uuid(),
  })
  .strict();

const Base64UrlSha256Schema = z
  .string()
  .length(43)
  .regex(/^[A-Za-z0-9_-]{43}$/);

// challengeId correlates one challenge/response/acceptance exchange; nonce provides cryptographic freshness.
export const GitHubCopilotAgentControllerAuthChallengeSchema = GitHubCopilotAgentControllerScopeSchema.extend({
  protocolVersion: z.literal(GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION),
  messageType: z.literal("auth_challenge"),
  challengeId: z.string().uuid(),
  nonce: Base64UrlSha256Schema,
  expiresAt: z.string().datetime(),
}).strict();

export const GitHubCopilotAgentControllerAuthResponseSchema = z
  .object({
    protocolVersion: z.literal(GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION),
    messageType: z.literal("auth_response"),
    challengeId: z.string().uuid(),
    proof: Base64UrlSha256Schema,
  })
  .strict();

export const GitHubCopilotAgentControllerAuthAcceptedSchema = GitHubCopilotAgentControllerScopeSchema.extend({
  protocolVersion: z.literal(GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION),
  messageType: z.literal("auth_accepted"),
  challengeId: z.string().uuid(),
}).strict();

export const GitHubCopilotAgentControllerRunAutomationCommandSchema = z
  .object({
    type: z.literal("run_automation"),
    eventId: z.string().min(1).max(128),
    producerId: z.string().min(1).max(256),
    automationId: z.string().min(1).max(256),
    sceneId: z.string().min(1).max(256),
    fragmentId: z.string().min(1).max(256),
    targetVersion: z.number().int().nonnegative(),
    reason: z.literal("manual").optional(),
  })
  .strict();

export const GitHubCopilotAgentControllerStopMonitoringCommandSchema = z
  .object({
    type: z.literal("stop_monitoring"),
    eventId: z.string().min(1).max(128),
    producerId: z.string().min(1).max(256),
    sceneId: z.string().min(1).max(256),
    fragmentId: z.string().min(1).max(256),
    targetVersion: z.number().int().nonnegative(),
    runId: z.string().min(1).max(256),
    executionSessionId: z.string().min(1).max(256),
  })
  .strict();

export const GitHubCopilotAgentControllerCommandEnvelopeSchema = GitHubCopilotAgentControllerScopeSchema.extend({
  protocolVersion: z.literal(GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION),
  messageType: z.literal("command"),
  commandId: z.string().uuid(),
  expiresAt: z.string().datetime(),
  command: z.discriminatedUnion("type", [
    GitHubCopilotAgentControllerRunAutomationCommandSchema,
    GitHubCopilotAgentControllerStopMonitoringCommandSchema,
  ]),
}).strict();

export const GitHubCopilotAgentControllerRejectionCodeSchema = z.enum([
  "scope_mismatch",
  "stale_command",
  "unsupported_command",
  "automation_launch_rejected",
]);

export const GitHubCopilotAgentControllerFailureCodeSchema = z.enum([
  "agent_controller_unavailable",
  "agent_controller_response_invalid",
  "automation_host_error",
]);

const GitHubCopilotAgentControllerReceiptBaseSchema = GitHubCopilotAgentControllerScopeSchema.extend({
  protocolVersion: z.literal(GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION),
  messageType: z.literal("receipt"),
  commandId: z.string().uuid(),
}).strict();

export const GitHubCopilotAgentControllerAcceptedReceiptSchema = GitHubCopilotAgentControllerReceiptBaseSchema.extend({
  status: z.literal("accepted"),
  runId: z.string().min(1).max(256).optional(),
  executionSessionId: z.string().min(1).max(256).optional(),
}).strict();

export const GitHubCopilotAgentControllerReceiptEnvelopeSchema = z.discriminatedUnion("status", [
  GitHubCopilotAgentControllerAcceptedReceiptSchema,
  GitHubCopilotAgentControllerReceiptBaseSchema.extend({
    status: z.literal("rejected"),
    code: GitHubCopilotAgentControllerRejectionCodeSchema,
    detail: z.string().min(1).max(256).optional(),
  }).strict(),
  GitHubCopilotAgentControllerReceiptBaseSchema.extend({
    status: z.literal("failed"),
    code: GitHubCopilotAgentControllerFailureCodeSchema,
    detail: z.string().min(1).max(256).optional(),
  }).strict(),
]);

export const GitHubCopilotAgentControllerRunStatusSchema = GitHubCopilotAgentControllerScopeSchema.extend({
  protocolVersion: z.literal(GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION),
  messageType: z.literal("run_status"),
  eventId: z.string().min(1).max(128),
  sceneId: z.string().min(1).max(256),
  fragmentId: z.string().min(1).max(256),
  producerId: z.string().min(1).max(256),
  runId: z.string().min(1).max(256),
  executionSessionId: z.string().min(1).max(256),
  targetVersion: z.number().int().nonnegative(),
  executionStatus: z.enum(["running", "needs_input", "completed", "failed", "unknown", "timed_out"]),
  observedAt: z.string().datetime(),
}).strict();
