import { joinSession } from "@microsoft/copilot-sdk/extension";
import { AppProfileManager } from "@mrp/app-manager";
import { resolveOsCredential } from "@mrp/credential-store";
import { connectGitHubCopilotAgentController } from "./agent-controller-connection.mjs";
import { GitHubCopilotAgentControllerAttachHandler } from "./github-copilot-agent-controller-attach-handler.mjs";
import { GitHubCopilotAgentControllerCommandHandler } from "./github-copilot-agent-controller-command-handler.mjs";
import { GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_DECLARATION } from "./extension-manifest.mjs";

let joinedSession;
let attachHandler;
let commandHandler;
let controllerConnection;

joinedSession = await joinSession({
  hooks: {
    handlers: {
      onPreToolUse: async (input) => commandHandler?.authorizeToolUse(input),
      onPostToolUse: async (input) => {
        commandHandler?.recordToolSuccess(input);
      },
      onPostToolUseFailure: async (input) => {
        commandHandler?.recordToolFailure(input);
      },
    },
  },
  tools: {
    definitions: [
      {
        ...GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_DECLARATION,
        handler: async (args, invocation) => {
          return attachHandler.requestAttachHandler({
            args,
            invocationSessionId: invocation.sessionId,
            joinedSessionId: joinedSession?.sessionId,
          });
        },
      },
    ],
  },
});

commandHandler = new GitHubCopilotAgentControllerCommandHandler({ session: joinedSession });
attachHandler = new GitHubCopilotAgentControllerAttachHandler({
  profileManager: new AppProfileManager(),
  credentialResolver: resolveOsCredential,
  connectAgentController: async (options) => {
    if (
      controllerConnection?.endpoint === options.endpoint &&
      controllerConnection.scope.appId === options.scope.appId &&
      controllerConnection.scope.hostId === options.scope.hostId &&
      controllerConnection.scope.agentControllerSessionId === options.scope.agentControllerSessionId &&
      controllerConnection.getHealth().status !== "failed" &&
      controllerConnection.getHealth().status !== "stopped"
    ) {
      return controllerConnection;
    }

    const previousConnection = controllerConnection;
    controllerConnection = await connectGitHubCopilotAgentController({
      ...options,
      commandHandler,
    });
    previousConnection?.stop();
    commandHandler.setRunStatusPublisher((status) => controllerConnection?.publishRunStatus(status));
    return controllerConnection;
  },
});

// Copilot may recycle this extension process while retaining the controller session.
// Re-establish only the host connection already approved in the validated app profile.
try {
  await attachHandler.startUpAttachHandler(joinedSession?.sessionId);
} catch (error) {
  console.error("Failed to attach the configured MRP agent controller host.", error);
}
