export type AutomationRuntimeErrorCode =
  | "already_started"
  | "invalid_pairing_secret"
  | "start_failed"
  | "stop_failed";

/** Reports sanitized packaged automation-runtime lifecycle failures. */
export class AutomationRuntimeError extends Error {
  constructor(
    public readonly code: AutomationRuntimeErrorCode,
    message: string,
    options: ErrorOptions & {
      appId?: string;
      hostId?: string;
    } = {},
  ) {
    super(message, options);
    this.name = "AutomationRuntimeError";
    this.appId = options.appId;
    this.hostId = options.hostId;
  }

  public readonly appId: string | undefined;
  public readonly hostId: string | undefined;
}
