import {
  ACTION_AUTOMATION_RUN,
  AutomationRunPayloadSchema,
  type EventResultMessage,
  type InteractionEventMessage,
} from "@mrp/core";
import type {
  AutomationHostStrategy,
  ProducerAutomationBinding,
  RouteAutomationInteractionRequest,
} from "./types/automation-adapter-types.js";

function rejected(eventId: string, reasonCode: EventResultMessage["reasonCode"], detail: string): EventResultMessage {
  return {
    messageType: "event_result",
    eventId,
    status: "rejected",
    ...(reasonCode ? { reasonCode } : {}),
    detail,
  };
}

function scopedKey(appId: string, resourceId: string): string {
  return JSON.stringify([appId, resourceId]);
}

/** Routes validated producer interactions to configured automation-host strategies. */
export class AutomationAdapter {
  private readonly producerAutomationBindings = new Map<string, ProducerAutomationBinding>();
  private readonly automationHostStrategies = new Map<string, AutomationHostStrategy>();
  private readonly automationResults = new Map<
    string,
    {
      signature: string;
      result: Promise<EventResultMessage>;
    }
  >();

  constructor(
    producerAutomationBindings: ProducerAutomationBinding[],
    automationHostStrategies: AutomationHostStrategy[],
  ) {
    for (const binding of producerAutomationBindings) {
      const key = scopedKey(binding.appId, binding.producerId);
      if (this.producerAutomationBindings.has(key)) {
        throw new Error(`duplicate automation binding for app '${binding.appId}' and producer '${binding.producerId}'`);
      }
      this.producerAutomationBindings.set(key, binding);
    }
    for (const strategy of automationHostStrategies) {
      const key = scopedKey(strategy.appId, strategy.hostId);
      if (this.automationHostStrategies.has(key)) {
        throw new Error(`duplicate automation strategy for app '${strategy.appId}' and host '${strategy.hostId}'`);
      }
      this.automationHostStrategies.set(key, strategy);
    }
  }

  /** Atomically replaces every binding owned by one app while preserving other app runtimes. */
  public setBindingsForApp(appId: string, bindings: ProducerAutomationBinding[]): void {
    const replacements = new Map<string, ProducerAutomationBinding>();
    for (const binding of bindings) {
      if (binding.appId !== appId) {
        throw new Error(`automation binding for app '${binding.appId}' cannot replace bindings for '${appId}'`);
      }
      const key = scopedKey(binding.appId, binding.producerId);
      if (replacements.has(key)) {
        throw new Error(`duplicate automation binding for app '${binding.appId}' and producer '${binding.producerId}'`);
      }
      replacements.set(key, binding);
    }

    for (const [key, binding] of this.producerAutomationBindings) {
      if (binding.appId === appId) {
        this.producerAutomationBindings.delete(key);
      }
    }
    for (const [key, binding] of replacements) {
      this.producerAutomationBindings.set(key, binding);
    }
  }

  public hasBinding(appId: string, producerId: string): boolean {
    return this.producerAutomationBindings.has(scopedKey(appId, producerId));
  }

  public getResult(event: InteractionEventMessage): Promise<EventResultMessage> | undefined {
    const existing = this.automationResults.get(scopedKey(event.appId, event.eventId));
    if (!existing) {
      return undefined;
    }
    if (existing.signature !== this.signature(event)) {
      return Promise.resolve(
        rejected(event.eventId, "action_conflict", "The event ID was already used for another interaction."),
      );
    }
    return existing.result;
  }

  public route(request: RouteAutomationInteractionRequest): Promise<EventResultMessage> {
    const existing = this.getResult(request.event);
    if (existing) {
      return existing;
    }
    const result = this.routeOnce(request);
    this.automationResults.set(scopedKey(request.event.appId, request.event.eventId), {
      signature: this.signature(request.event),
      result,
    });
    return result;
  }

  private signature(event: InteractionEventMessage): string {
    return JSON.stringify({
      appId: event.appId,
      sceneId: event.sceneId,
      fragmentId: event.fragmentId,
      elementId: event.elementId,
      action: event.action,
      baseSequence: event.baseSequence,
      payload: event.payload,
    });
  }

  private async routeOnce(request: RouteAutomationInteractionRequest): Promise<EventResultMessage> {
    const { event, producerId } = request;
    const fragmentId = request.fragmentId ?? event.fragmentId;
    if (!fragmentId) {
      return rejected(event.eventId, "invalid_action_payload", "Automation runs must target a fragment.");
    }
    const binding = this.producerAutomationBindings.get(scopedKey(event.appId, producerId));
    if (!binding) {
      return rejected(
        event.eventId,
        "automation_binding_unavailable",
        "No automation binding is configured for this producer.",
      );
    }
    if (!binding.allowedActions.includes(event.action)) {
      return rejected(event.eventId, "unauthorized_action", "The producer binding does not allow this action.");
    }
    if (event.action !== ACTION_AUTOMATION_RUN) {
      return rejected(event.eventId, "unsupported_interaction", "The automation adapter does not support this action.");
    }
    const strategy = this.automationHostStrategies.get(scopedKey(binding.appId, binding.hostId));
    if (!strategy) {
      return rejected(event.eventId, "producer_unavailable", "The configured automation host is unavailable.");
    }

    const payload = AutomationRunPayloadSchema.safeParse(event.payload);
    if (!payload.success) {
      return rejected(event.eventId, "invalid_action_payload", "The automation run payload is invalid.");
    }
    try {
      const receipt = await strategy.runAutomation({
        producerId,
        automationId: binding.automationId,
        eventId: event.eventId,
        sceneId: event.sceneId,
        fragmentId,
        targetVersion: request.targetVersion ?? 0,
        payload: payload.data.reason ? { reason: payload.data.reason } : {},
      });
      return {
        messageType: "event_result",
        eventId: event.eventId,
        status: "accepted",
        detail: receipt.runId ? `Automation run accepted (${receipt.runId}).` : "Automation run accepted.",
        ...(receipt.runId && receipt.executionSessionId
          ? {
              automationRun: {
                producerId,
                runId: receipt.runId,
                executionSessionId: receipt.executionSessionId,
                targetVersion: request.targetVersion ?? 0,
              },
            }
          : {}),
      };
    } catch {
      return rejected(event.eventId, "producer_unavailable", "The automation host could not accept the run request.");
    }
  }
}
