import type { MrpProducerErrorCode } from "../../types/producer-types.js";

/** Reports deterministic producer publication failures and retry guidance. */
export class MrpProducerError extends Error {
  constructor(
    message: string,
    public readonly code: MrpProducerErrorCode,
    public readonly retryable: boolean,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "MrpProducerError";
  }
}
