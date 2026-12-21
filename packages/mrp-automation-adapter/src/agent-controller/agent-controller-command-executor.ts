import type {
  AgentControllerCommandDefinitions,
  AgentControllerCommandFactoryMap,
  AgentControllerCommandName,
  AgentControllerCommandSender,
} from "../types/github-copilot-agent-controller-types.js";

/** Resolves registered command factories and executes commands through the active controller server. */
export class AgentControllerCommandExecutor {
  constructor(
    private readonly sender: AgentControllerCommandSender,
    private readonly commandFactories: AgentControllerCommandFactoryMap,
  ) {}

  /** Creates and executes one registered command without retaining command-specific state. */
  public execute<CommandName extends AgentControllerCommandName>(
    commandName: CommandName,
    input: AgentControllerCommandDefinitions[CommandName]["input"],
  ): Promise<AgentControllerCommandDefinitions[CommandName]["output"]> {
    const command = this.commandFactories[commandName]();
    return command.execute(input, this.sender);
  }
}
