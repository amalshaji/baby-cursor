"use client";

import { create } from "zustand";
import type { ChatMessage } from "../types";

export interface ChatHistoryMessage {
  id: string;
  type: "user" | "assistant";
  content: string;
  timestamp: Date;
}

interface ChatHistoryState {
  messages: ChatHistoryMessage[];
  addMessage: (message: ChatHistoryMessage) => void;
  setMessages: (messages: ChatHistoryMessage[]) => void;
  clearMessages: () => void;
  getRecentMessages: (count: number) => ChatHistoryMessage[];
  // Database sync methods
  loadFromDatabase: (projectId: string) => Promise<void>;
  saveToDatabase: (projectId: string) => Promise<void>;
}

export const useChatHistoryStore = create<ChatHistoryState>((set, get) => ({
  messages: [],

  addMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message],
    })),

  setMessages: (messages) => set({ messages }),

  clearMessages: () => set({ messages: [] }),

  getRecentMessages: (count) => {
    const { messages } = get();
    return messages.slice(-count);
  },

  loadFromDatabase: async (projectId: string) => {
    try {
      // Import the database functions dynamically to avoid circular dependencies
      const { getMessagesSince } = await import('../lib/projects-db');
      const dbMessages = await getMessagesSince(projectId, null);

      // Convert ChatMessage[] to ChatHistoryMessage[]
      const historyMessages: ChatHistoryMessage[] = dbMessages.map(msg => ({
        id: msg.id,
        type: msg.type,
        content: msg.content,
        timestamp: msg.timestamp,
      }));

      set({ messages: historyMessages });
    } catch (error) {
      console.error('Failed to load chat history from database:', error);
    }
  },

  saveToDatabase: async (projectId: string) => {
    try {
      // Import the database functions dynamically to avoid circular dependencies
      const { appendMessages } = await import('../lib/projects-db');
      const { messages } = get();

      // Convert ChatHistoryMessage[] to ChatMessage[]
      const dbMessages: ChatMessage[] = messages.map(msg => ({
        id: msg.id,
        type: msg.type,
        content: msg.content,
        timestamp: msg.timestamp,
        assistantType: msg.type === 'assistant' ? 'summary' : undefined,
      }));

      await appendMessages(projectId, dbMessages);
    } catch (error) {
      console.error('Failed to save chat history to database:', error);
    }
  },
}));
