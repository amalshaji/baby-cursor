"use client";

import { createCerebras } from "@ai-sdk/cerebras";
import { streamText, stepCountIs, tool } from "ai";
import { useCallback } from "react";
import { useWebContainer } from "./useWebContainer";

import { useChatHistoryStore } from "./useChatHistoryStore";
import {
  useChatActivityStore,
  type ChatActivityMessage,
} from "./useChatActivityStore";

import { z } from "zod";
import type { ChatMessage, SuggestedCommand, FileUpdate } from "../types";
import { getToolDisplayName } from "../lib/tool-display";

const cerebras = createCerebras({
  apiKey: "dummy", // Not needed since proxy handles auth
  baseURL: "/api/v1", // Use our proxy
});

const STREAM_FLUSH_INTERVAL_MS = 32;
const STREAM_STALL_TIMEOUT_MS = 120_000;

interface GenerateParams {
  model?: string;
  abortSignal?: AbortSignal;
}

interface GenerateResponse {
  summary: string;
  toolResults?: Array<{
    toolName: string;
    args: unknown;
    result: unknown;
  }>;
  usage?: Record<string, unknown>;
  type: "generation" | "explanation" | "execution" | "unsupported";
  code: string | null;
  explanation: string | null;
  commands: SuggestedCommand[] | null;
  files: FileUpdate[] | null;
  agent: { agent_completed: boolean };
}

const systemPrompt = `Your name is baby cursor.You are an expert code editor assistant specialized in JavaScript, TypeScript, and HTML development. You are working within a WebContainer environment and have access to file system tools that allow you to:

1. List files and directories (listFiles)
2. Read file contents (readFile)
3. Write files (writeFile) - handles both new and existing files
4. Delete files (deleteFile)
5. Run shell commands (runCommand)

Make sure to do only one tool call at a time.

CRITICAL: When a user sends you a message, you MUST use the available tools to perform the requested task. Do not just respond with text - you must actually execute the requested operations using the tools.

Your task is to:
1. Assist the user based on their query in the current workspace. If any query is not sufficient to perform an action, you should ask the user to provide more details.
2. Use tools to explore the current codebase and understand the context
3. Always make sure to read the latest file content before making any edits, the user may have updated the contents manually.
4. Execute the specific task requested by the user using the appropriate tools
5. Make actual changes to files when requested
6. Run commands when needed (like installing packages, running tests, etc.)
7. Provide a clear summary of all changes made

IMPORTANT GUIDELINES:
- Focus on making the minimal changes necessary to fulfill the request
- Only work with JavaScript, TypeScript, and HTML files
- When modifying existing files, preserve existing formatting and structure
- Strictly follow the instructions provided by the user in the latest message

Always end your response with a clear summary of the changes made (if any).`;

const createTimeoutError = () => {
  const error = new Error(
    "The model stream stopped responding. Please try again.",
  );
  error.name = "TimeoutError";
  return error;
};

const isAbortLikeError = (error: unknown) =>
  error instanceof Error &&
  (error.name === "AbortError" ||
    error.name === "TimeoutError" ||
    error.message.toLowerCase().includes("abort"));

export function useAIGeneration() {
  const {
    webcontainer,
    isReady,
    readFile,

    listDirectory,
    deleteFile,
    createDirectory,
    runCommandAndWait,
  } = useWebContainer();

  // Use Zustand stores for state management

  const { addMessage: addChatHistoryMessage, getRecentMessages } =
    useChatHistoryStore();

  const {
    addMessage: addChatActivityMessage,
    updateMessage: updateChatActivityMessage,
    updateMessages: updateChatActivityMessages,
  } = useChatActivityStore();

  // WebContainer-based tools for the AI SDK
  const createTools = useCallback(
    (options?: {
      stageFileUpdate?: (update: { path: string; content: string }) => void;
      applyWrites?: boolean;
    }) => {
      if (!webcontainer || !isReady) {
        throw new Error("WebContainer not ready");
      }

      return {
        listFiles: tool({
          description:
            "List files and directories in a specified directory within the WebContainer",
          inputSchema: z.object({
            directoryPath: z
              .string()
              .optional()
              .default(".")
              .describe(
                "The directory path to list files from (relative to WebContainer root, default: '.')",
              ),
          }),
          execute: async ({ directoryPath = "." }) => {
            try {
              const entries = await listDirectory(directoryPath);
              const files = entries
                .filter((entry) => entry.type === "file")
                .map((entry) => ({ name: entry.name, type: "file" }));
              const directories = entries
                .filter((entry) => entry.type === "directory")
                .map((entry) => ({ name: entry.name, type: "directory" }));

              return {
                success: true,
                files,
                directories,
                path: directoryPath,
              };
            } catch (error) {
              return {
                success: false,
                error: `Failed to list directory: ${error instanceof Error ? error.message : "Unknown error"}`,
              };
            }
          },
        }),

        readFile: tool({
          description: "Read the contents of a file in the WebContainer",
          inputSchema: z.object({
            filePath: z
              .string()
              .describe(
                "The file path to read (relative to WebContainer root)",
              ),
          }),
          execute: async ({ filePath }: { filePath: string }) => {
            try {
              if (!filePath.startsWith("/")) {
                filePath = `/${filePath}`;
              }
              const content = await readFile(filePath);
              return {
                success: true,
                content,
                path: filePath,
              };
            } catch (error) {
              return {
                success: false,
                error: `Failed to read file: ${error instanceof Error ? error.message : "Unknown error"}`,
              };
            }
          },
        }),

        writeFile: tool({
          description:
            "Stage a file write in the WebContainer (do not apply immediately; enables diff UI)",
          inputSchema: z.object({
            filePath: z
              .string()
              .describe(
                "The file path to write to (relative to WebContainer root)",
              ),
            content: z.string().describe("The content to write to the file"),
          }),
          execute: async ({
            filePath,
            content,
          }: {
            filePath: string;
            content: string;
          }) => {
            try {
              // Normalize to absolute path
              const normalizedFilePath = filePath.startsWith("/")
                ? filePath
                : `/${filePath}`;

              // Read previous content if file exists (for diffing)
              let previousContent = "";
              try {
                previousContent = await readFile(normalizedFilePath);
              } catch {
                // If read fails (e.g., file does not exist), leave previousContent as empty
              }

              // Create directory if it doesn't exist
              const pathParts = normalizedFilePath.split("/");
              if (pathParts.length > 1) {
                const dirPath = pathParts.slice(0, -1).join("/") || "/";
                try {
                  await createDirectory(dirPath);
                } catch {
                  // Directory might already exist, that's okay
                }
              }

              // Stage pending file update instead of writing immediately
              options?.stageFileUpdate?.({ path: normalizedFilePath, content });
              return {
                success: true,
                path: normalizedFilePath,
                previousContent,
                message: "File staged successfully",
              };
            } catch (error) {
              return {
                success: false,
                error: `Failed to write file: ${error instanceof Error ? error.message : "Unknown error"}`,
              };
            }
          },
        }),

        deleteFile: tool({
          description: "Delete a file in the WebContainer",
          inputSchema: z.object({
            filePath: z
              .string()
              .describe(
                "The file path to delete (relative to WebContainer root)",
              ),
          }),
          execute: async ({ filePath }: { filePath: string }) => {
            try {
              // Normalize to absolute path
              const normalizedFilePath = filePath.startsWith("/")
                ? filePath
                : `/${filePath}`;

              await deleteFile(normalizedFilePath);
              return {
                success: true,
                path: normalizedFilePath,
                message: "File deleted successfully",
              };
            } catch (error) {
              return {
                success: false,
                error: `Failed to delete file: ${error instanceof Error ? error.message : "Unknown error"}`,
              };
            }
          },
        }),

        runCommand: tool({
          description: "Execute a shell command in the WebContainer",
          inputSchema: z.object({
            command: z.string().describe("The command to execute"),
          }),
          execute: async ({ command }: { command: string }) => {
            try {
              let output = "";
              const exitCode = await runCommandAndWait(command, {
                onChunk: (data) => {
                  output += data;
                },
              });

              return {
                success: exitCode === 0,
                command,
                exitCode,
                output: output.trim(),
              };
            } catch (error) {
              return {
                success: false,
                error: `Command failed: ${error instanceof Error ? error.message : "Unknown error"}`,
                command,
                exitCode: -1,
                output: "",
              };
            }
          },
        }),
      };
    },
    [
      webcontainer,
      isReady,
      readFile,
      listDirectory,
      deleteFile,
      createDirectory,
      runCommandAndWait,
    ],
  );

  const generate = useCallback(
    async (params: GenerateParams): Promise<GenerateResponse> => {
      if (!webcontainer || !isReady) {
        throw new Error("WebContainer not ready");
      }

      const { model = "gpt-oss-120b", abortSignal } = params;
      const streamAbortController = new AbortController();
      let streamStallTimer: ReturnType<typeof setTimeout> | null = null;

      const clearStreamStallTimer = () => {
        if (streamStallTimer) {
          clearTimeout(streamStallTimer);
          streamStallTimer = null;
        }
      };

      const refreshStreamStallTimer = () => {
        clearStreamStallTimer();
        streamStallTimer = setTimeout(() => {
          if (!streamAbortController.signal.aborted) {
            streamAbortController.abort(createTimeoutError());
          }
        }, STREAM_STALL_TIMEOUT_MS);
      };

      const forwardAbort = () => {
        if (!streamAbortController.signal.aborted) {
          streamAbortController.abort(abortSignal?.reason);
        }
      };

      if (abortSignal?.aborted) {
        forwardAbort();
      } else {
        abortSignal?.addEventListener("abort", forwardAbort, { once: true });
      }

      // Build messages array
      const messages: Array<{
        role: "system" | "user" | "assistant";
        content: string;
      }> = [
        {
          role: "system",
          content: systemPrompt,
        },
      ];

      // Add chat history (last 10 messages for context)
      const recentMessages = getRecentMessages(10);
      recentMessages.forEach((msg) => {
        if (msg.type === "user") {
          messages.push({
            role: "user",
            content: msg.content,
          });
        } else if (msg.type === "assistant") {
          messages.push({
            role: "assistant",
            content: msg.content,
          });
        }
      });

      const stagedByPath = new Map<string, string>();
      try {
        const tools = createTools({
          stageFileUpdate: (update) => {
            stagedByPath.set(update.path, update.content);
          },
          applyWrites: false,
        });

        let reasoningBuffer = "";
        let reasoningMessageId: string | null = null;
        let reasoningTextBuffer = "";
        let assistantMessageId: string | null = null;
        let assistantTextBuffer = "";
        const toolInputBuffers = new Map<string, string>();
        const pendingActivityUpdates = new Map<
          string,
          Partial<ChatActivityMessage>
        >();
        let pendingActivityFlushTimer: ReturnType<typeof setTimeout> | null =
          null;
        let pendingActivityFrame: number | null = null;
        const applyPendingActivityUpdates = () => {
          pendingActivityFrame = null;
          if (pendingActivityUpdates.size === 0) return;
          const updates = new Map(pendingActivityUpdates);
          pendingActivityUpdates.clear();
          updateChatActivityMessages(updates);
        };
        const cancelPendingActivityFlush = () => {
          if (pendingActivityFlushTimer) {
            clearTimeout(pendingActivityFlushTimer);
            pendingActivityFlushTimer = null;
          }
          if (pendingActivityFrame != null) {
            cancelAnimationFrame(pendingActivityFrame);
            pendingActivityFrame = null;
          }
        };
        const flushActivityUpdate = (id: string) => {
          const pending = pendingActivityUpdates.get(id);
          if (!pending) return;
          pendingActivityUpdates.delete(id);
          if (pendingActivityUpdates.size === 0) {
            cancelPendingActivityFlush();
          }
          updateChatActivityMessage(id, pending);
        };
        const flushAllActivityUpdates = () => {
          cancelPendingActivityFlush();
          applyPendingActivityUpdates();
        };
        const scheduleActivityUpdate = (
          id: string,
          update: Partial<ChatActivityMessage>,
        ) => {
          pendingActivityUpdates.set(id, {
            ...pendingActivityUpdates.get(id),
            ...update,
          });
          if (pendingActivityFlushTimer || pendingActivityFrame != null) return;
          pendingActivityFlushTimer = setTimeout(() => {
            pendingActivityFlushTimer = null;
            pendingActivityFrame = requestAnimationFrame(
              applyPendingActivityUpdates,
            );
          }, STREAM_FLUSH_INTERVAL_MS);
        };

        const parseMaybeJSON = (val: unknown): unknown => {
          if (typeof val !== "string") return val;
          try {
            return JSON.parse(val);
          } catch {
            return val;
          }
        };

        const extractDisplayArgs = (
          toolCallId: string,
          part: { [key: string]: unknown },
        ): unknown => {
          const candidates: unknown[] = [];
          if ("args" in part)
            candidates.push((part as { args?: unknown }).args);
          if ("input" in part)
            candidates.push((part as { input?: unknown }).input);
          const buf = toolInputBuffers.get(toolCallId);
          if (buf) candidates.push(buf);

          let chosen: unknown = undefined;

          for (const c of candidates) {
            const parsed = parseMaybeJSON(c);

            // If we already have an object with fields we care about, prefer it.
            if (parsed && typeof parsed === "object") {
              return parsed;
            }

            // Try to extract common fields from string payloads.
            if (typeof parsed === "string") {
              const s = parsed;
              const filePathMatch =
                s.match(/"filePath"\s*:\s*"([^"]+)"/) ||
                s.match(/filePath\s*:\s*"?([^"}\s]+)"?/);
              const directoryPathMatch =
                s.match(/"directoryPath"\s*:\s*"([^"]+)"/) ||
                s.match(/directoryPath\s*:\s*"?([^"}\s]+)"?/);
              const commandMatch =
                s.match(/"command"\s*:\s*"([^"]+)"/) ||
                s.match(/command\s*:\s*"?([^"}\n]+)"?/);

              if (filePathMatch) return { filePath: filePathMatch[1] };
              if (directoryPathMatch)
                return { directoryPath: directoryPathMatch[1] };
              if (commandMatch) return { command: commandMatch[1] };
              chosen = parsed;
            }
          }

          // Fallback: return last candidate (parsed if possible)
          if (chosen !== undefined) return chosen;
          if (candidates.length > 0) {
            return parseMaybeJSON(candidates[candidates.length - 1]);
          }
          return undefined;
        };

        refreshStreamStallTimer();

        const result = streamText({
          model: cerebras(model),
          messages,
          tools,
          // maxToolRoundtrips: 5,
          temperature: 0.7,
          stopWhen: stepCountIs(25),
          abortSignal: streamAbortController.signal,
        });

        const startTime = Date.now();
        let streamEventCounter = 0;
        const nextTimestamp = () => new Date(startTime + ++streamEventCounter);
        let didStreamAssistantText = false;
        let didStreamReasoning = false;
        for await (const part of result.fullStream as unknown as AsyncIterable<unknown>) {
          refreshStreamStallTimer();
          const timestamp = nextTimestamp();
          const anyPart = part as { [key: string]: unknown };
          const type =
            typeof anyPart.type === "string" ? (anyPart.type as string) : "";

          if (type === "tool-call") {
            const toolCallId = String(anyPart.toolCallId ?? "");
            const toolName = String(anyPart.toolName ?? "");
            const displayArgs = extractDisplayArgs(toolCallId, anyPart);
            const inputStr =
              typeof displayArgs === "object"
                ? JSON.stringify(displayArgs, null, 2)
                : String(displayArgs ?? "");
            const toolCallMessage = {
              id: toolCallId,
              type: "assistant" as const,
              content: getToolDisplayName(toolName, displayArgs),
              timestamp,
              assistantType: "activity" as const,
              activityType: "tool_call" as const,
              activityData: {
                type: "tool_call",
                toolCallId,
                toolName,
                input: inputStr,
                status: "running",
                isDone: false,
              },
            };
            addChatActivityMessage(toolCallMessage);
            assistantMessageId = null;
          } else if (type === "tool-input-start") {
            const id = String(anyPart.toolCallId ?? "");
            toolInputBuffers.set(id, "");
            assistantMessageId = null;
          } else if (type === "tool-input-delta") {
            const id = String(anyPart.toolCallId ?? "");
            let deltaVal: unknown = "";
            if (
              "delta" in anyPart &&
              (anyPart as { delta?: unknown }).delta !== undefined
            ) {
              deltaVal = (anyPart as { delta?: unknown }).delta;
            } else if (
              "input" in anyPart &&
              (anyPart as { input?: unknown }).input !== undefined
            ) {
              deltaVal = (anyPart as { input?: unknown }).input;
            } else if (
              "text" in anyPart &&
              (anyPart as { text?: unknown }).text !== undefined
            ) {
              deltaVal = (anyPart as { text?: unknown }).text;
            }
            toolInputBuffers.set(
              id,
              (toolInputBuffers.get(id) || "") + String(deltaVal),
            );
          } else if (type === "tool-input-end") {
            const toolCallId = String(anyPart.toolCallId ?? "");
            const toolName = String(anyPart.toolName ?? "");
            const displayArgs = extractDisplayArgs(toolCallId, anyPart);
            updateChatActivityMessage(toolCallId, {
              content: getToolDisplayName(toolName, displayArgs),
            });
            assistantMessageId = null;
          } else if (type === "tool-result") {
            const toolCallId = String(anyPart.toolCallId ?? "");
            const toolName = String(anyPart.toolName ?? "");
            const displayArgs =
              extractDisplayArgs(toolCallId, anyPart) ??
              toolInputBuffers.get(toolCallId) ??
              "";
            const inputStr =
              typeof displayArgs === "object"
                ? JSON.stringify(displayArgs, null, 2)
                : String(displayArgs);
            updateChatActivityMessage(toolCallId, {
              content: getToolDisplayName(toolName, displayArgs),
              activityData: {
                type: "tool_call",
                toolCallId,
                toolName,
                input: inputStr,
                status: "completed",
                isDone: true,
              },
            });
            assistantMessageId = null;
          } else if (type === "reasoning-start") {
            if (!reasoningMessageId) {
              reasoningMessageId = `reasoning-${Date.now()}`;
              reasoningTextBuffer = "";
              const reasoningMessage = {
                id: reasoningMessageId,
                type: "assistant" as const,
                content: "",
                timestamp,
                assistantType: "activity" as const,
                activityType: "reasoning" as const,
                activityData: { type: "reasoning", content: "" },
              };
              addChatActivityMessage(reasoningMessage);
              assistantMessageId = null;
              didStreamReasoning = true;
            }
          } else if (type === "reasoning-delta") {
            let rDelta: unknown = "";
            if (
              "text" in anyPart &&
              (anyPart as { text?: unknown }).text !== undefined
            ) {
              rDelta = (anyPart as { text?: unknown }).text;
            } else if (
              "delta" in anyPart &&
              (anyPart as { delta?: unknown }).delta !== undefined
            ) {
              rDelta = (anyPart as { delta?: unknown }).delta;
            }
            reasoningTextBuffer += String(rDelta);
            reasoningBuffer = reasoningTextBuffer;
            if (reasoningMessageId) {
              scheduleActivityUpdate(reasoningMessageId, {
                content: reasoningTextBuffer,
                activityData: {
                  type: "reasoning",
                  content: reasoningTextBuffer,
                },
              });
            }
            didStreamReasoning = true;
          } else if (type === "reasoning-end") {
            if (reasoningMessageId) {
              flushActivityUpdate(reasoningMessageId);
            }
            reasoningMessageId = null;
            assistantMessageId = null;
          } else if (type === "text-start") {
            assistantMessageId = `assistant-${Date.now()}`;
            assistantTextBuffer = "";
            const assistantMessage = {
              id: assistantMessageId,
              type: "assistant" as const,
              content: "",
              timestamp,
              assistantType: "activity" as const,
              activityType: "message" as const,
              activityData: { type: "message", content: "" },
            };
            addChatActivityMessage(assistantMessage);
            didStreamAssistantText = true;
          } else if (type === "text-delta") {
            let tDelta: unknown = "";
            if (
              "text" in anyPart &&
              (anyPart as { text?: unknown }).text !== undefined
            ) {
              tDelta = (anyPart as { text?: unknown }).text;
            } else if (
              "delta" in anyPart &&
              (anyPart as { delta?: unknown }).delta !== undefined
            ) {
              tDelta = (anyPart as { delta?: unknown }).delta;
            }
            if (!assistantMessageId) {
              assistantMessageId = `assistant-${Date.now()}`;
              assistantTextBuffer = "";
              const assistantMessage = {
                id: assistantMessageId,
                type: "assistant" as const,
                content: "",
                timestamp,
                assistantType: "activity" as const,
                activityType: "message" as const,
                activityData: { type: "message", content: "" },
              };
              addChatActivityMessage(assistantMessage);
              didStreamAssistantText = true;
            }
            assistantTextBuffer += String(tDelta);
            scheduleActivityUpdate(assistantMessageId, {
              content: assistantTextBuffer,
              activityData: { type: "message", content: assistantTextBuffer },
            });
            didStreamAssistantText = true;
          }
        }
        flushAllActivityUpdates();

        const [finalText, finalResponse] = await Promise.all([
          result.text,
          result.response,
        ]);

        // Add reasoning and final message activities (only if not streamed already)
        if (!didStreamReasoning && reasoningBuffer.trim().length > 0) {
          const reasoningMessage = {
            id: `${finalResponse.id}-reasoning-${Date.now()}`,
            type: "assistant" as const,
            content: reasoningBuffer.trim(),
            timestamp: new Date(),
            assistantType: "activity" as const,
            activityType: "reasoning" as const,
            activityData: {
              type: "reasoning",
              content: reasoningBuffer.trim(),
            },
          };
          addChatActivityMessage(reasoningMessage);
        }

        if (!didStreamAssistantText && finalText && finalText.trim().length > 0) {
          const assistantMessage = {
            id: `${finalResponse.id}-final`,
            type: "assistant" as const,
            content: finalText,
            timestamp: new Date(),
            assistantType: "activity" as const,
            activityType: "message" as const,
            activityData: { type: "message", content: finalText },
          };
          addChatActivityMessage(assistantMessage);
        }

        // Add final summary to chat history
        const finalSummary =
          finalResponse.messages[
            finalResponse.messages.length - 1
          ]?.content?.toString() ||
          finalText ||
          "Code generation completed";

        const summaryMessage: ChatMessage = {
          id: `${finalResponse.id}-summary`,
          type: "assistant" as const,
          content: finalSummary,
          timestamp: new Date(),
        };

        // Add to chat history
        addChatHistoryMessage(summaryMessage);

        return {
          summary: finalSummary,
          type: "generation" as const,
          code: null,
          explanation: null,
          commands: null,
          files:
            stagedByPath.size > 0
              ? Array.from(stagedByPath, ([path, content]) => ({
                  path,
                  content,
                }))
              : null,
          agent: { agent_completed: true },
        };
      } catch (error) {
        if (isAbortLikeError(error) || streamAbortController.signal.aborted) {
          const reason = streamAbortController.signal.reason;
          throw reason instanceof Error ? reason : error;
        }

        throw new Error(
          `Failed to generate code: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
      } finally {
        clearStreamStallTimer();
        abortSignal?.removeEventListener("abort", forwardAbort);
      }
    },
    [
      webcontainer,
      isReady,
      createTools,
      addChatHistoryMessage,
      addChatActivityMessage,
      updateChatActivityMessage,
      updateChatActivityMessages,
      getRecentMessages,
    ],
  );

  return {
    generate,
    isReady: webcontainer !== null && isReady,
    error: webcontainer === null ? "WebContainer not available" : null,
  };
}
