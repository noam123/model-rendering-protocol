import { z } from "zod";
import {
  GitHubCopilotAgentControllerAcceptedReceiptSchema,
  GitHubCopilotAgentControllerAuthAcceptedSchema,
  GitHubCopilotAgentControllerAuthChallengeSchema,
  GitHubCopilotAgentControllerAuthResponseSchema,
  GitHubCopilotAgentControllerCommandEnvelopeSchema,
  GitHubCopilotAgentControllerFailureCodeSchema,
  GitHubCopilotAgentControllerReceiptEnvelopeSchema,
  GitHubCopilotAgentControllerRejectionCodeSchema,
  GitHubCopilotAgentControllerRunAutomationCommandSchema,
  GitHubCopilotAgentControllerStopMonitoringCommandSchema,
  GitHubCopilotAgentControllerRunStatusSchema,
} from "./github-copilot-agent-controller-schemas.js";
import type {
  AutomationRunReceipt,
  GitHubCopilotAutomationRunRequest,
} from "./automation-adapter-types.js";

export interface GitHubCopilotAgentControllerServerScope {
  appId: string;
  hostId: string;
  agentControllerSessionId: string;
}

export interface GitHubCopilotAgentControllerServerOptions {
  scope: GitHubCopilotAgentControllerServerScope;
  pairingSecret: string;
  host?: "127.0.0.1" | "::1";
  port?: number;
  challengeTtlMs?: number;
  commandTtlMs?: number;
  now?: () => number;
}

export interface GitHubCopilotAgentControllerServerHealth {
  status: "stopped" | "listening" | "authenticated" | "disconnected";
  authenticatedAt?: string;
}

export type GitHubCopilotAgentControllerRunAutomationCommand = z.infer<
  typeof GitHubCopilotAgentControllerRunAutomationCommandSchema
>;
export type GitHubCopilotAgentControllerStopMonitoringCommand = z.infer<
  typeof GitHubCopilotAgentControllerStopMonitoringCommandSchema
>;
export type GitHubCopilotAgentControllerCommand =
  | GitHubCopilotAgentControllerRunAutomationCommand
  | GitHubCopilotAgentControllerStopMonitoringCommand;
export type GitHubCopilotAgentControllerAuthChallenge = z.infer<typeof GitHubCopilotAgentControllerAuthChallengeSchema>;
export type GitHubCopilotAgentControllerAuthResponse = z.infer<typeof GitHubCopilotAgentControllerAuthResponseSchema>;
export type GitHubCopilotAgentControllerAuthAccepted = z.infer<typeof GitHubCopilotAgentControllerAuthAcceptedSchema>;
export type GitHubCopilotAgentControllerCommandEnvelope = z.infer<
  typeof GitHubCopilotAgentControllerCommandEnvelopeSchema
>;
export type GitHubCopilotAgentControllerReceiptEnvelope = z.infer<
  typeof GitHubCopilotAgentControllerReceiptEnvelopeSchema
>;
export type GitHubCopilotAgentControllerAcceptedReceipt = z.infer<
  typeof GitHubCopilotAgentControllerAcceptedReceiptSchema
>;
export type GitHubCopilotAgentControllerRunStatus = z.infer<typeof GitHubCopilotAgentControllerRunStatusSchema>;
export type GitHubCopilotAgentControllerRejectionCode = z.infer<typeof GitHubCopilotAgentControllerRejectionCodeSchema>;
export type GitHubCopilotAgentControllerFailureCode = z.infer<typeof GitHubCopilotAgentControllerFailureCodeSchema>;
export type GitHubCopilotAgentControllerCommandErrorCode =
  GitHubCopilotAgentControllerRejectionCode | GitHubCopilotAgentControllerFailureCode | "agent_controller_timeout";

export interface GitHubCopilotAgentControllerPendingCommand {
  timeout: ReturnType<typeof setTimeout>;
  resolve(receipt: GitHubCopilotAgentControllerAcceptedReceipt): void;
  reject(error: Error): void;
}

export interface AgentControllerCommandSender {
  sendCommand(command: GitHubCopilotAgentControllerCommand): Promise<GitHubCopilotAgentControllerAcceptedReceipt>;
}

export interface AgentControllerCommandDefinitions {
  run_automation: {
    input: GitHubCopilotAutomationRunRequest;
    output: AutomationRunReceipt;
  };
}

export type AgentControllerCommandName = keyof AgentControllerCommandDefinitions;

export interface AgentControllerCommand<CommandName extends AgentControllerCommandName> {
  execute(
    input: AgentControllerCommandDefinitions[CommandName]["input"],
    sender: AgentControllerCommandSender,
  ): Promise<AgentControllerCommandDefinitions[CommandName]["output"]>;
}

export type AgentControllerCommandFactory<CommandName extends AgentControllerCommandName> =
  () => AgentControllerCommand<CommandName>;

export type AgentControllerCommandFactoryMap = {
  [CommandName in AgentControllerCommandName]: AgentControllerCommandFactory<CommandName>;
};
