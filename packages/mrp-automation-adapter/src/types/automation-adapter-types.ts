import type {
  AutomationRunPayload,
  EventResultMessage,
  InteractionEventMessage,
} from "@mrp/core";

/**
 * Trusted app-scoped authorization that maps one fragment producer to a saved automation.
 *
 * The binding is configuration, not producer-authored scene data. An interaction is routable
 * only when its app, producer, host, and action match this record.
 */
export interface ProducerAutomationBinding {
  /** App profile that owns this lifecycle authority. */
  appId: string;

  /** Stable producer identity expected on the target fragment. */
  producerId: string;

  /** Configured automation-host instance within the owning app. */
  hostId: string;

  /** Existing saved automation identifier understood by the selected host. */
  automationId: string;

  /** Exact interaction actions this binding authorizes. */
  allowedActions: string[];
}

/** Host-neutral request to start one existing saved automation. */
export interface AutomationRunRequest {
  /** Producer whose binding authorized this request. */
  producerId: string;

  /** Saved automation selected by the trusted binding. */
  automationId: string;

  /** Original MRP interaction identifier used for host-side correlation and idempotency. */
  eventId: string;

  sceneId: string;

  fragmentId: string;

  targetVersion: number;

  /** Strict lifecycle payload validated before strategy invocation. */
  payload: AutomationRunPayload;
}

/**
 * Sanitized acknowledgement that an automation host accepted a run request.
 *
 * Acceptance does not mean the automation completed; final state arrives through a later
 * producer-authoritative fragment publication.
 */
export interface AutomationRunReceipt {
  /** Host-assigned identifier for the accepted automation run, when available. */
  runId?: string;

  /** Host execution-session identifier, when the lifecycle API exposes one. */
  executionSessionId?: string;
}

/**
 * App-and-host-instance strategy for invoking a supported automation lifecycle API.
 *
 * Implementations hide host-specific transports and must not accept arbitrary prompts,
 * commands, tool instructions, or destinations.
 */
export interface AutomationHostStrategy {
  /** App profile whose requests this strategy may execute. */
  readonly appId: string;

  /** Configured host instance served by this strategy. */
  readonly hostId: string;

  /** Starts the bound saved automation and returns a sanitized acceptance receipt. */
  runAutomation(request: AutomationRunRequest): Promise<AutomationRunReceipt>;

}

/** Relay-resolved interaction and authoritative producer identity submitted to the adapter. */
export interface RouteAutomationInteractionRequest {
  /** Validated interaction event received from the app-scoped consumer connection. */
  event: InteractionEventMessage;

  /** Producer that owns the resolved target fragment or element. */
  producerId: string;

  /** Owning fragment resolved by the relay for lifecycle and publication correlation. */
  fragmentId?: string;

  /** Owning fragment version visible when the interaction was validated. */
  targetVersion?: number;
}

/** Correlated MRP event result returned after adapter routing. */
export type AutomationInteractionResult = EventResultMessage;

/** Command input used by the GitHub Copilot `run_automation` command implementation. */
export interface GitHubCopilotAutomationRunRequest {
  /** Producer whose trusted binding selected the automation. */
  producerId: string;

  /** Existing saved GitHub Copilot automation to launch. */
  automationId: string;

  /** Original MRP interaction identifier carried through command correlation. */
  eventId: string;

  /** Scene containing the fragment whose Play control initiated the run. */
  sceneId: string;

  /** Fragment whose next authoritative publication is tracked independently. */
  fragmentId: string;

  /** Fragment version visible when the run was accepted. */
  targetVersion: number;

  /** Constrained user-initiated reason; arbitrary prompt content is not permitted. */
  reason?: "manual";
}
