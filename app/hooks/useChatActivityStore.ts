"use client";

import { create } from "zustand";
import type { AgentActivity } from "../types";

export interface ChatActivityMessage {
  id: string;
  type: "user" | "assistant";
  content: string;
  timestamp: Date;
  assistantType?: "summary" | "activity" | "error";
  activities?: AgentActivity[];
  activityType?:
  | "reasoning"
  | "tool_call"
  | "tool_result"
  | "file_edit"
  | "commands"
  | "summary"
  | "message";
  activityData?: Record<string, unknown>;
  error?: {
    message: string;
    details?: string;
    rawContent?: string;
    retryData?: {
      sourceCode: string;
      instruction: string;
      model: string;
      chatHistory: ChatActivityMessage[];
      fileName?: string;
      filePath?: string;
      additionalFiles: Array<{
        path: string;
        name: string;
        content: string;
      }>;
      currentDirectoryFiles: Array<{
        path: string;
        name: string;
      }>;
    };
  };
}

interface ChatActivityState {
  messages: ChatActivityMessage[];
  addMessage: (message: ChatActivityMessage) => void;
  setMessages: (messages: ChatActivityMessage[]) => void;
  clearMessages: () => void;
  updateMessage: (id: string, updates: Partial<ChatActivityMessage>) => void;
  updateMessages: (updates: Map<string, Partial<ChatActivityMessage>>) => void;
  getMessageById: (id: string) => ChatActivityMessage | undefined;
  // Database sync methods
  loadFromDatabase: (projectId: string) => Promise<void>;
  saveToDatabase: (projectId: string) => Promise<void>;
}

export const useChatActivityStore = create<ChatActivityState>((set, get) => ({
  messages: [],

  addMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message],
    })),

  setMessages: (messages) => set({ messages }),

  clearMessages: () => set({ messages: [] }),

  updateMessage: (id, updates) =>
    set((state) => ({
      messages: state.messages.map((msg) =>
        msg.id === id ? { ...msg, ...updates } : msg,
      ),
    })),

  updateMessages: (updates) => {
    if (updates.size === 0) return;
    set((state) => ({
      messages: state.messages.map((msg) => {
        const messageUpdates = updates.get(msg.id);
        return messageUpdates ? { ...msg, ...messageUpdates } : msg;
      }),
    }));
  },

  getMessageById: (id) => {
    const { messages } = get();
    return messages.find((msg) => msg.id === id);
  },

  loadFromDatabase: async (projectId: string) => {
    try {
      // Import the database functions dynamically to avoid circular dependencies
      const { getMessagesSince } = await import('../lib/projects-db');
      const dbMessages = await getMessagesSince(projectId, null);

      // Convert ChatMessage[] to ChatActivityMessage[]
      const activityMessages: ChatActivityMessage[] = dbMessages
        .filter((msg) => {
          const isChatHistorySummary =
            msg.type === "assistant" &&
            typeof msg.id === "string" &&
            msg.id.endsWith("-summary");
          return !isChatHistorySummary;
        })
        .map((msg) => ({
          id: msg.id,
          type: msg.type,
          content: msg.content,
          timestamp: msg.timestamp,
          assistantType: msg.assistantType,
          activities: msg.activities,
          activityType: msg.activityType as ChatActivityMessage["activityType"],
          activityData: msg.activityData,
          error: msg.error as ChatActivityMessage["error"],
        }));

      set({ messages: activityMessages });
    } catch (error) {
      console.error('Failed to load chat activities from database:', error);
    }
  },

  saveToDatabase: async (projectId: string) => {
    try {
      // Import the database functions dynamically to avoid circular dependencies
      const { appendMessages } = await import('../lib/projects-db');
      const { messages } = get();

      // Convert ChatActivityMessage[] to ChatMessage[]
      const dbMessages: import('../types').ChatMessage[] = messages.map(msg => ({
        id: msg.id,
        type: msg.type,
        content: msg.content,
        timestamp: msg.timestamp,
        assistantType: msg.assistantType,
        activities: msg.activities,
        activityType: msg.activityType as import('../types').ChatMessage['activityType'],
        activityData: msg.activityData,
        error: msg.error as import('../types').ChatMessage['error'],
      }));

      await appendMessages(projectId, dbMessages);
    } catch (error) {
      console.error('Failed to save chat activities to database:', error);
    }
  },
}));
