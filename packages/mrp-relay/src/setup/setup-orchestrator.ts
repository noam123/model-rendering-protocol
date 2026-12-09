import type { SetupDesignProposal, SetupDesignRequest, UiUxDesignerAgent } from "../types/setup-types.js";

/** Coordinates setup validation with the selected UI/UX designer. */
export class SetupOrchestrator {
  constructor(private readonly designer: UiUxDesignerAgent) {}

  /** Validates the request and returns consumer-compatible setup proposals. */
  public async recommend(request: SetupDesignRequest): Promise<SetupDesignProposal[]> {
    if (request.components.length === 0) {
      throw new Error("setup requires at least one component");
    }
    return this.designer.propose(request);
  }
}
