import { joinSession } from "@microsoft/copilot-sdk/extension";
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
          return attachHandler.attach({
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
  credentialResolver: resolveOsCredential,
  connectAgentController: async (options) => {
    controllerConnection = await connectGitHubCopilotAgentController({
      ...options,
      commandHandler,
    });
    commandHandler.setRunStatusPublisher((status) => controllerConnection?.publishRunStatus(status));
    return controllerConnection;
  },
});
