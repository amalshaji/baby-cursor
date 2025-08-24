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
  getMessageById: (id: string) => ChatActivityMessage | undefined;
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

  getMessageById: (id) => {
    const { messages } = get();
    return messages.find((msg) => msg.id === id);
  },
}));
