"use client";

import { LoaderCircle, Undo2 } from "lucide-react";

import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import { Reasoning } from "@/components/ai-elements/reasoning";
import { Tool, ToolOutput } from "@/components/ai-elements/tool";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import type { ChatActivityMessage } from "../hooks/useChatActivityStore";
import { getToolDisplayName } from "../lib/tool-display";

type ChatMessageRowProps = {
  message: ChatActivityMessage;
  prev?: ChatActivityMessage;
  isStreaming: boolean;
  onRollback: (id: string) => void;
};

function getMessageContent(message: ChatActivityMessage): string {
  return typeof message.content === "string"
    ? message.content
    : JSON.stringify(message.content);
}

// tool_call and tool_result resolve the display name the same way: prefer the
// streamed message content, fall back to the canonical tool-name helper.
function resolveToolName(
  message: ChatActivityMessage,
  content: string
): string {
  const rawToolName = String(message.activityData?.toolName || "tool");
  const trimmed = content.trim();
  return trimmed && trimmed !== rawToolName
    ? trimmed
    : getToolDisplayName(rawToolName, message.activityData?.input);
}

function MessageMeta({ label, timestamp }: { label: string; timestamp: Date }) {
  return (
    <>
      <span className="text-[11px] font-medium">{label}</span>
      <span className="text-[10px]">•</span>
      <span className="text-[10px]">{timestamp.toLocaleTimeString()}</span>
    </>
  );
}

function UserMessage({
  message,
  onRollback,
}: {
  message: ChatActivityMessage;
  onRollback: (id: string) => void;
}) {
  return (
    <Message from="user" className="ai-message ai-message-user mb-2">
      <div className="ai-message-meta ai-user-meta mb-1.5 flex items-center gap-1.5 self-end">
        <MessageMeta label="You" timestamp={message.timestamp} />
      </div>
      <MessageContent className="ai-chat-bubble ai-user-bubble p-2.5">
        <div className="flex items-center gap-2">
          <div className="text-[12px] leading-5 flex-1">{message.content}</div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                onClick={() => onRollback(message.id)}
                variant="ghost"
                size="sm"
                className="ai-rollback-button h-6 w-6 p-0"
              >
                <Undo2 className="h-3 w-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Restore to here</TooltipContent>
          </Tooltip>
        </div>
      </MessageContent>
    </Message>
  );
}

function ToolCall({
  message,
  content,
}: {
  message: ChatActivityMessage;
  content: string;
}) {
  const isRunning = message.activityData?.isDone === false;
  const displayToolName = resolveToolName(message, content);

  let command = "";
  const input = message.activityData?.input;
  if (String(message.activityData?.toolName || "") === "runCommand" && input) {
    try {
      const parsedInput = typeof input === "string" ? JSON.parse(input) : input;
      command = String((parsedInput as { command?: string })?.command || "");
    } catch {}
  }

  return (
    <div className="ai-tool-call-row rounded-md px-2.5 py-2">
      <div className="flex items-center gap-2 text-xs">
        {isRunning ? (
          <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[var(--sidebar-text-secondary)]" />
        ) : (
          <span className="ai-tool-call-dot inline-block h-2 w-2 rounded-full" />
        )}
        <span
          className={isRunning ? "ai-shimmer-text" : "text-[var(--sidebar-text)]"}
        >
          {displayToolName}
        </span>
      </div>
      {command ? (
        <div className="mt-1 text-[10px] text-[var(--sidebar-text-secondary)]">
          Command:{" "}
          <span className="ai-inline-command rounded px-1 font-mono">
            {command.length > 50 ? `${command.substring(0, 50)}...` : command}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function AssistantActivity({
  message,
  content,
  isStreaming,
}: {
  message: ChatActivityMessage;
  content: string;
  isStreaming: boolean;
}) {
  if (message.activityType === "reasoning") {
    return (
      <Reasoning
        defaultOpen={false}
        isStreaming={isStreaming}
        className="ai-reasoning-shell"
      >
        <MessageResponse className="ai-response-reasoning" smooth={isStreaming}>
          {content}
        </MessageResponse>
      </Reasoning>
    );
  }

  if (message.activityType === "message") {
    return (
      <MessageResponse className="ai-response-normal" smooth={isStreaming}>
        {content}
      </MessageResponse>
    );
  }

  if (message.activityType === "tool_call") {
    return <ToolCall message={message} content={content} />;
  }

  if (message.activityType === "tool_result") {
    const success = message.activityData?.success !== false;
    return (
      <Tool
        status={success ? "output-available" : "output-error"}
        toolName={resolveToolName(message, content)}
      >
        <ToolOutput>
          <MessageResponse className="ai-response-tool">
            {content}
          </MessageResponse>
        </ToolOutput>
      </Tool>
    );
  }

  return (
    <MessageResponse className="ai-response-normal">{content}</MessageResponse>
  );
}

function AssistantMessage({
  message,
  showHeader,
  content,
  isStreaming,
}: {
  message: ChatActivityMessage;
  showHeader: boolean;
  content: string;
  isStreaming: boolean;
}) {
  return (
    <Message from="assistant" className="ai-message ai-message-assistant">
      {showHeader ? (
        <div className="ai-message-meta ai-assistant-meta mb-1.5 flex items-center gap-1.5">
          <MessageMeta label="Baby Cursor" timestamp={message.timestamp} />
        </div>
      ) : null}

      {message.assistantType === "activity" ? (
        <div className="ai-activity-stack mb-1 w-full">
          <AssistantActivity
            message={message}
            content={content}
            isStreaming={isStreaming}
          />
        </div>
      ) : message.assistantType === "error" ? (
        <div className="ai-error-message rounded-md border p-3">
          <div className="text-[12px]">{content}</div>
        </div>
      ) : (
        <MessageContent className="ai-assistant-bubble rounded-md">
          {message.assistantType === "summary" &&
          message.activityType === "summary" ? (
            <div className="ai-summary-label mb-2 flex items-center gap-2 pb-1.5">
              <span className="text-[11px] font-medium uppercase">
                Summarizing the changes
              </span>
            </div>
          ) : null}
          <MessageResponse className="ai-response-normal">
            {content}
          </MessageResponse>
        </MessageContent>
      )}
    </Message>
  );
}

export function ChatMessageRow({
  message,
  prev,
  isStreaming,
  onRollback,
}: ChatMessageRowProps) {
  const showHeader = message.type === "user" || !prev || prev.type === "user";
  const content = getMessageContent(message);

  return (
    <div className={`ai-message-frame-${message.type} flex flex-col py-1.5`}>
      {message.type === "user" ? (
        <UserMessage message={message} onRollback={onRollback} />
      ) : (
        <AssistantMessage
          message={message}
          showHeader={showHeader}
          content={content}
          isStreaming={isStreaming}
        />
      )}
    </div>
  );
}
