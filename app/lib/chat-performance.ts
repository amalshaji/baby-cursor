import type { ChatActivityMessage } from "../hooks/useChatActivityStore";

export function getVisibleChatMessages(
  messages: ChatActivityMessage[]
): ChatActivityMessage[] {
  return messages.filter((message) => message.activityType !== "tool_result");
}

export function getChatMessagesSignature(
  messages: readonly Pick<ChatActivityMessage, "id">[]
): string {
  const firstId = messages[0]?.id ?? "";
  const lastId = messages[messages.length - 1]?.id ?? "";
  return `${messages.length}:${firstId}:${lastId}`;
}
