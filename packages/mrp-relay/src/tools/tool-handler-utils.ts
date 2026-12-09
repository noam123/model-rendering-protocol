import type { ToolHandlerName } from "../types/tool-handler-types.js";

const EXTERNAL_TOOL_HANDLERS = {
  mrp_start_session: "mrpStartSession",
  mrp_emit_keyframe: "mrpEmitKeyframe",
  mrp_emit_delta: "mrpEmitDelta",
  mrp_get_session_state: "mrpGetSessionState",
  mrp_set_scene_status: "mrpSetSceneStatus",
  mrp_upsert_scene_fragment: "mrpUpsertSceneFragment",
  mrp_end_session: "mrpEndSession",
  mrp_send_notification: "mrpSendNotification",
} as const satisfies Record<string, ToolHandlerName>;

/** Maps stable external tool names to camelCase TypeScript handlers. */
export function resolveToolHandlerName(externalToolName: string): ToolHandlerName | undefined {
  return EXTERNAL_TOOL_HANDLERS[externalToolName as keyof typeof EXTERNAL_TOOL_HANDLERS];
}
