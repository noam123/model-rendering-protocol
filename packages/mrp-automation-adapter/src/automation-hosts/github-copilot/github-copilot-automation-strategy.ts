import type {
  AutomationHostStrategy,
  AutomationRunRequest,
  AutomationRunReceipt,
} from "../../types/automation-adapter-types.js";
import { AgentControllerCommandExecutor } from "../../agent-controller/agent-controller-command-executor.js";

/** Adapts the GitHub Copilot command executor to the automation-host strategy contract. */
export class GitHubCopilotAutomationStrategy implements AutomationHostStrategy {
  constructor(
    public readonly appId: string,
    public readonly hostId: string,
    private readonly commandExecutor: AgentControllerCommandExecutor,
  ) {}

  /** Routes one generic automation request through the GitHub Copilot command executor. */
  public runAutomation(request: AutomationRunRequest): Promise<AutomationRunReceipt> {
    return this.commandExecutor.execute("run_automation", {
      producerId: request.producerId,
      automationId: request.automationId,
      eventId: request.eventId,
      sceneId: request.sceneId,
      fragmentId: request.fragmentId,
      targetVersion: request.targetVersion,
      ...(request.payload.reason ? { reason: request.payload.reason } : {}),
    });
  }
}
