import type { GitHubCopilotAgentControllerCommandErrorCode } from "../../types/github-copilot-agent-controller-types.js";

/** Reports a sanitized agent-controller command transport or launch failure. */
export class GitHubCopilotAgentControllerCommandError extends Error {
  constructor(
    public readonly code: GitHubCopilotAgentControllerCommandErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "GitHubCopilotAgentControllerCommandError";
  }
}
