export class AgentControllerConnectionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "AgentControllerConnectionError";
    this.code = code;
  }
}
