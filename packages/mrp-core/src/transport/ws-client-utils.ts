import type { DeltaFrame, KeyFrame, MrpMessage } from "../types/message-types.js";

export function parseMrpMessage(raw: string): MrpMessage {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || !("messageType" in parsed)) {
    throw new Error("invalid MRP message: missing messageType");
  }
  return parsed as MrpMessage;
}

export function isFrame(message: MrpMessage): message is KeyFrame | DeltaFrame {
  return message.messageType === "frame";
}
