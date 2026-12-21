export const GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION = 1 as const;

export function createGitHubCopilotAgentControllerPath(appId: string, hostId: string): string {
  return `/v1/apps/${encodeURIComponent(appId)}/automation-hosts/${encodeURIComponent(hostId)}/agent-controller`;
}
