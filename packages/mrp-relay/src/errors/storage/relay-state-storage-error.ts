import type { RelayStateCommitOutcome } from "../../types/storage-types.js";

/** Reports durable relay storage failures and whether a commit may have completed. */
export class RelayStateStorageError extends Error {
  public readonly commitOutcome: RelayStateCommitOutcome;

  constructor(
    message: string,
    options: ErrorOptions & {
      commitOutcome?: RelayStateCommitOutcome;
    } = {},
  ) {
    super(message, options);
    this.name = "RelayStateStorageError";
    this.commitOutcome = options.commitOutcome ?? "not_committed";
  }
}
