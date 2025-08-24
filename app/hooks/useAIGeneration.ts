"use client";

import { createCerebras } from "@ai-sdk/cerebras";
import { generateText, stepCountIs, tool } from "ai";
import { useCallback } from "react";
import { useWebContainer } from "./useWebContainer";

import { useChatHistoryStore } from "./useChatHistoryStore";
import { useChatActivityStore } from "./useChatActivityStore";

import { z } from "zod";
import type { ChatMessage, SuggestedCommand, FileUpdate } from "../types";

const cerebras = createCerebras({
  apiKey: "dummy", // Not needed since proxy handles auth
  baseURL: "/api/v1", // Use our proxy
});

interface GenerateParams {
  model?: string;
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

export function useAIGeneration() {
  const {
    webcontainer,
    isReady,
    readFile,
    writeFile,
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
  } = useChatActivityStore();

  // WebContainer-based tools for the AI SDK
  const createTools = useCallback(() => {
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
            .describe("The file path to read (relative to WebContainer root)"),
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
          "Write content to a file in the WebContainer (creates new file or overwrites existing)",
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

            await writeFile(normalizedFilePath, content);
            return {
              success: true,
              path: normalizedFilePath,
              previousContent,
              message: "File written successfully",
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
  }, [
    webcontainer,
    isReady,
    readFile,
    writeFile,
    listDirectory,
    deleteFile,
    createDirectory,
    runCommandAndWait,
  ]);

  // Helper function to get user-friendly tool display names with parameters
  const getToolDisplayName = useCallback(
    (toolName: string, input: unknown): string => {
      let parsedInput;
      try {
        parsedInput = typeof input === "string" ? JSON.parse(input) : input;
      } catch {
        parsedInput = input;
      }

      switch (toolName) {
        case "listFiles":
          const dirPath = parsedInput?.directoryPath || ".";
          const dirDisplay = dirPath === "." ? "current directory" : dirPath;
          return `Exploring ${dirDisplay}`;
        case "readFile":
          const readFilePath = parsedInput?.filePath;
          const readFileName = readFilePath
            ? readFilePath.split("/").pop() || readFilePath
            : "file";
          return `Reading file ${readFileName}`;
        case "writeFile":
          const writeFilePath = parsedInput?.filePath;
          const writeFileName = writeFilePath
            ? writeFilePath.split("/").pop() || writeFilePath
            : "file";
          return `Updating file ${writeFileName}`;
        case "deleteFile":
          const deleteFilePath = parsedInput?.filePath;
          const deleteFileName = deleteFilePath
            ? deleteFilePath.split("/").pop() || deleteFilePath
            : "file";
          return `Removing file ${deleteFileName}`;
        case "runCommand":
          const command = parsedInput?.command;
          if (command) {
            const shortCommand =
              command.length > 40 ? command.substring(0, 40) + "..." : command;
            return `Running command: ${shortCommand}`;
          }
          return "Running command";
        default:
          return `Executing ${toolName}`;
      }
    },
    [],
  );

  const generate = useCallback(
    async (params: GenerateParams): Promise<GenerateResponse> => {
      if (!webcontainer || !isReady) {
        throw new Error("WebContainer not ready");
      }

      let stepNumber = 0;

      const { model = "llama3.1-8b" } = params;

      const systemPrompt = `You are an expert code editor assistant specialized in JavaScript, TypeScript, and HTML development. You are working within a WebContainer environment and have access to file system tools that allow you to:

1. List files and directories (listFiles)
2. Read file contents (readFile)
3. Write files (writeFile) - handles both new and existing files
4. Delete files (deleteFile)
5. Run shell commands (runCommand)

CRITICAL: When a user sends you a message, you MUST use the available tools to perform the requested task. Do not just respond with text - you must actually execute the requested operations using the tools.

Your task is to:
1. IMMEDIATELY use tools to explore the current codebase and understand the context
2. Execute the specific task requested by the user using the appropriate tools
3. Make actual changes to files when requested
4. Run commands when needed (like installing packages, running tests, etc.)
5. Provide a clear summary of all changes made

IMPORTANT GUIDELINES:
- ALWAYS use the listFiles tool first to understand the current project structure
- Use readFile to examine existing files before making changes
- Use writeFile to create or modify files - include the complete file content
- Use runCommand for package management with 'pnpm' (not npm/yarn)
- Focus on making the minimal changes necessary to fulfill the request
- Only work with JavaScript, TypeScript, and HTML files
- When modifying existing files, preserve existing formatting and structure

WORKFLOW:
1. First, explore the codebase using listFiles and readFile
2. Then perform the requested task using writeFile, runCommand, etc.
3. Finally, provide a summary of what was accomplished

Always end your response with a clear summary of the changes made.`;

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

      try {
        const tools = createTools();

        const { response } = await generateText({
          model: cerebras(model),
          messages,
          tools,
          // maxToolRoundtrips: 5,
          temperature: 0.7,
          stopWhen: stepCountIs(10),
          onStepFinish: async ({
            text,
            toolCalls,
            toolResults,
            finishReason,
            usage,
            reasoningText,
            response,
          }) => {
            console.log("onStepFinish called with:", {
              text: text ? text.substring(0, 100) + "..." : null,
              toolCalls: toolCalls?.length || 0,
              toolResults: toolResults?.length || 0,
              finishReason,
              reasoningText: reasoningText
                ? reasoningText.substring(0, 100) + "..."
                : null,
              response,
            });

            if (finishReason === "stop" && text) {
              console.log("Stop summary text:", text.slice(0, 100) + "...");
            }
            stepNumber++;
            const timestamp = new Date();

            // 1. Record assistant reasoning as separate activity if present
            if (reasoningText && reasoningText.trim().length > 0) {
              console.log(
                "Creating reasoning activity for step:",
                stepNumber,
                "text length:",
                reasoningText.length,
              );

              // Add reasoning as separate chat activity message (flattened)
              const reasoningMessage = {
                id: `${response.id}-reasoning-${Date.now()}`,
                type: "assistant" as const,
                content: reasoningText,
                timestamp,
                assistantType: "activity" as const,
                activityType: "reasoning" as const,
                activityData: { type: "reasoning", content: reasoningText },
              };
              addChatActivityMessage(reasoningMessage);
              console.log("Added reasoning activity:", reasoningMessage.id);
            }

            // 2. Record assistant message if there's text (and no reasoning text already recorded)
            if (text && text.trim().length > 0 && !reasoningText) {
              console.log(
                "Creating final assistant message activity for step:",
                stepNumber,
              );
              const messageTimestamp = new Date(
                timestamp.getTime() +
                  (toolCalls?.length || 0) * 10 +
                  (toolResults?.length || 0) * 10,
              );

              // Add final message as separate chat activity message (flattened)
              const finalMessage = {
                id: `${response.id}-final`,
                type: "assistant" as const,
                content: text,
                timestamp: messageTimestamp,
                assistantType: "activity" as const,
                activityType: "reasoning" as const,
                activityData: { type: "reasoning", content: text },
              };
              addChatActivityMessage(finalMessage);
              console.log("Added final message activity:", finalMessage.id);
            }

            // 3. Record each tool call as separate activity
            toolCalls?.forEach((toolCall, index) => {
              console.log("Creating tool_call activity:", {
                stepNumber,
                toolCallId: toolCall.toolCallId,
                toolName: toolCall.toolName,
              });

              const toolCallTimestamp = new Date(
                timestamp.getTime() + index * 10,
              ); // 10ms offset per tool call

              // Add tool call as separate chat activity message (flattened)
              const toolCallMessage = {
                id: toolCall.toolCallId,
                type: "assistant" as const,
                content: getToolDisplayName(toolCall.toolName, toolCall.input),
                timestamp: toolCallTimestamp,
                assistantType: "activity" as const,
                activityType: "tool_call" as const,
                activityData: {
                  type: "tool_call",
                  toolCallId: toolCall.toolCallId,
                  toolName: toolCall.toolName,
                  input:
                    typeof toolCall.input === "object"
                      ? JSON.stringify(toolCall.input, null, 2)
                      : String(toolCall.input),
                  status: "running",
                  isDone: false,
                },
              };
              addChatActivityMessage(toolCallMessage);
              console.log("Added tool_call activity:", toolCallMessage.id);
            });

            // 4. Record each tool result as separate activity (note: these come after tool calls)
            toolResults?.forEach((toolResult) => {
              console.log("Creating tool_result activity:", {
                stepNumber,
                toolCallId: toolResult.toolCallId,
                toolName: toolResult.toolName,
              });

              // Update the corresponding tool call message to mark it as done
              updateChatActivityMessage(toolResult.toolCallId, {
                activityData: {
                  type: "tool_call",
                  toolCallId: toolResult.toolCallId,
                  toolName: toolResult.toolName,
                  input:
                    typeof toolResult.input === "object"
                      ? JSON.stringify(toolResult.input, null, 2)
                      : String(toolResult.input),
                  status: "completed",
                  isDone: true,
                },
              });
            });

            // Note: Activity database saving is disabled since projectId is not available in simplified params
            // If you need to save activities, add projectId back to GenerateParams interface

            console.log("Step finished:", {
              text,
              toolCalls,
              toolResults,
              finishReason,
              usage,
            });
          },
        });

        // Add final summary to chat history
        const finalSummary =
          response.messages[
            response.messages.length - 1
          ]?.content?.toString() || "Code generation completed";

        const summaryMessage: ChatMessage = {
          id: `${response.id}-summary`,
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
          files: null,
          agent: { agent_completed: true },
        };
      } catch (error) {
        throw new Error(
          `Failed to generate code: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
      }
    },
    [
      webcontainer,
      isReady,
      createTools,
      addChatHistoryMessage,
      addChatActivityMessage,
      updateChatActivityMessage,
      getRecentMessages,
      getToolDisplayName,
    ],
  );

  return {
    generate,
    isReady: webcontainer !== null && isReady,
    error: webcontainer === null ? "WebContainer not available" : null,
  };
}
