import type {
  AgentControllerCommand,
  AgentControllerCommandSender,
} from "../../types/github-copilot-agent-controller-types.js";
import type { AutomationRunReceipt, GitHubCopilotAutomationRunRequest } from "../../types/automation-adapter-types.js";

/** Translates one GitHub Copilot automation request into the restricted controller command. */
export class GitHubCopilotAutomationCommand implements AgentControllerCommand<"run_automation"> {
  /** Sends one typed automation command and returns its bounded launch identifiers. */
  public async execute(
    request: GitHubCopilotAutomationRunRequest,
    sender: AgentControllerCommandSender,
  ): Promise<AutomationRunReceipt> {
    const receipt = await sender.sendCommand({
      type: "run_automation",
      producerId: request.producerId,
      automationId: request.automationId,
      eventId: request.eventId,
      sceneId: request.sceneId,
      fragmentId: request.fragmentId,
      targetVersion: request.targetVersion,
      ...(request.reason ? { reason: request.reason } : {}),
    });
    return {
      ...(receipt.runId ? { runId: receipt.runId } : {}),
      ...(receipt.executionSessionId ? { executionSessionId: receipt.executionSessionId } : {}),
    };
  }
}
