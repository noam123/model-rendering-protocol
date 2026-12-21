const MAX_RESPONSE_BYTES = 4 * 1024;
const DEFAULT_MONITOR_DURATION_MS = 30 * 60_000;

/** Translates validated controller commands into restricted Copilot session turns. */
export class GitHubCopilotAgentControllerCommandHandler {
  #session;
  #activeTurn;
  #turnQueue = Promise.resolve();
  #runStatusPublisher = () => {};
  #stoppedExecutionSessions = new Set();

  constructor({
    session,
    monitorDurationMs = DEFAULT_MONITOR_DURATION_MS,
    now = Date.now,
    sleep = (delay) => new Promise((resolve) => setTimeout(resolve, delay)),
  }) {
    this.#session = session;
    this.monitorDurationMs = monitorDurationMs;
    this.now = now;
    this.sleep = sleep;
  }

  setRunStatusPublisher(publisher) {
    this.#runStatusPublisher = typeof publisher === "function" ? publisher : () => {};
  }

  /** Executes one validated lifecycle command and returns a sanitized receipt result. */
  execute(command) {
    if (command.type === "stop_monitoring") {
      return this.#stopMonitoring(command);
    }
    return this.#enqueueTurn(() => this.#launchAutomation(command));
  }

  async #stopMonitoring(command) {
    this.#stoppedExecutionSessions.add(command.executionSessionId);
    return {
      status: "accepted",
      runId: command.runId,
      executionSessionId: command.executionSessionId,
    };
  }

  async #launchAutomation(command) {
    if (command.type !== "run_automation") {
      return {
        status: "rejected",
        code: "unsupported_command",
        detail: "The agent controller command is not supported.",
      };
    }

    this.#activeTurn = {
      kind: "launch",
      automationId: command.automationId,
      invocationSeen: false,
      invocationSucceeded: false,
      policyViolation: false,
    };

    try {
      const response = await this.#session.sendAndWait({
        prompt: this.#createRunAutomationPrompt(command.automationId),
      });
      if (!this.#turnSucceeded()) {
        return {
          status: "failed",
          code: "automation_host_error",
          detail: "The automation host did not complete the authorized workflow launch.",
        };
      }
      const launch = this.#parseLaunchResponse(response?.data?.content);
      if (!launch) {
        return {
          status: "failed",
          code: "agent_controller_response_invalid",
          detail: "The agent controller returned an invalid automation launch response.",
        };
      }
      this.#publishRunStatus(command, launch, "running");
      void this.#monitorRun(command, launch).catch(() => {
        this.#publishRunStatus(command, launch, "unknown");
      });
      return {
        status: "accepted",
        runId: launch.runId,
        executionSessionId: launch.executionSessionId,
      };
    } catch (error) {
      console.error("[mrp-agent-controller] automation launch turn failed", {
        name: error instanceof Error ? error.name : "UnknownError",
        message: error instanceof Error ? error.message : "Unknown automation launch failure.",
      });
      return {
        status: "failed",
        code: "automation_host_error",
        detail: "The automation host could not launch the saved automation.",
      };
    } finally {
      this.#activeTurn = undefined;
    }
  }

  async #monitorRun(command, launch) {
    try {
      await this.sleep(this.monitorDurationMs);
      if (this.#stoppedExecutionSessions.has(launch.executionSessionId)) {
        return;
      }
      this.#publishRunStatus(command, launch, "timed_out");
    } finally {
      this.#stoppedExecutionSessions.delete(launch.executionSessionId);
    }
  }

  #enqueueTurn(task) {
    const result = this.#turnQueue.then(task, task);
    this.#turnQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  /** Authorizes only the active turn's exact native tool invocation. */
  authorizeToolUse(input) {
    if (!this.#activeTurn) {
      return undefined;
    }

    const argumentKeys =
      input.toolArgs && typeof input.toolArgs === "object" && !Array.isArray(input.toolArgs)
        ? Object.keys(input.toolArgs)
        : [];
    const isLaunch =
      this.#activeTurn.kind === "launch" &&
      input.toolName === "run_workflow" &&
      argumentKeys.length === 1 &&
      argumentKeys[0] === "workflow_id" &&
      input.toolArgs.workflow_id === this.#activeTurn.automationId;
    if (this.#activeTurn.invocationSeen || !isLaunch) {
      this.#activeTurn.policyViolation = true;
      return {
        permissionDecision: "deny",
        permissionDecisionReason: "The MRP control turn permits only its exact bound lifecycle tool invocation.",
      };
    }

    this.#activeTurn.invocationSeen = true;
    return { permissionDecision: "allow" };
  }

  recordToolSuccess(input) {
    if (this.#matchesActiveTool(input)) {
      this.#activeTurn.invocationSucceeded = true;
    }
  }

  recordToolFailure(input) {
    if (this.#matchesActiveTool(input)) {
      this.#activeTurn.invocationSucceeded = false;
    }
  }

  #matchesActiveTool(input) {
    return (
      this.#activeTurn?.invocationSeen &&
      this.#activeTurn.kind === "launch" &&
      input.toolName === "run_workflow"
    );
  }

  #turnSucceeded() {
    return (
      this.#activeTurn?.invocationSeen &&
      this.#activeTurn.invocationSucceeded &&
      !this.#activeTurn.policyViolation
    );
  }

  #publishRunStatus(command, launch, executionStatus) {
    this.#runStatusPublisher({
      eventId: command.eventId,
      sceneId: command.sceneId,
      fragmentId: command.fragmentId,
      producerId: command.producerId,
      runId: launch.runId,
      executionSessionId: launch.executionSessionId,
      targetVersion: command.targetVersion,
      executionStatus,
      observedAt: new Date(this.now()).toISOString(),
    });
  }

  #createRunAutomationPrompt(automationId) {
    return [
      "Process one trusted MRP automation lifecycle command.",
      `Call the native run_workflow tool exactly once with workflow_id ${JSON.stringify(automationId)}.`,
      "Do not call any other tool and do not modify the saved workflow.",
      "After the tool returns, respond with only one JSON object and no Markdown:",
      '{"runId":"<run-id>","executionSessionId":"<execution-session-id>"}',
    ].join("\n");
  }

  #parseLaunchResponse(content) {
    const value = this.#parseBoundedJson(content);
    if (!value || Object.keys(value).some((key) => key !== "runId" && key !== "executionSessionId")) {
      return undefined;
    }
    if (
      typeof value.runId !== "string" ||
      value.runId.length < 1 ||
      value.runId.length > 256 ||
      typeof value.executionSessionId !== "string" ||
      value.executionSessionId.length < 1 ||
      value.executionSessionId.length > 256
    ) {
      return undefined;
    }
    return {
      runId: value.runId,
      executionSessionId: value.executionSessionId,
    };
  }

  #parseBoundedJson(content) {
    if (typeof content !== "string" || Buffer.byteLength(content, "utf8") > MAX_RESPONSE_BYTES) {
      return undefined;
    }
    try {
      const value = JSON.parse(content);
      return value && typeof value === "object" && !Array.isArray(value) ? value : undefined;
    } catch {
      return undefined;
    }
  }
}
