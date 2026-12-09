import type { AppManagerErrorCode } from "../../types/app-manager-error-types.js";

/** Reports app-profile validation, locking, and storage failures. */
export class AppManagerError extends Error {
  constructor(
    message: string,
    public readonly code: AppManagerErrorCode,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "AppManagerError";
  }
}
