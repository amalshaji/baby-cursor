"use client";

import { create } from "zustand";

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
}));
