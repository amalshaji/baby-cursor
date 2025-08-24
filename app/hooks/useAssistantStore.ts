"use client";

import { create } from "zustand";
import { AgentActivity, StepHistory, ChatMessage } from "../types";

interface AssistantState {
    // Real-time state from AI generation
    steps: StepHistory[];
    activities: AgentActivity[];
    isGenerating: boolean;
    chatHistory: ChatMessage[];

    // UI state
    activeSidebarTab: "assistant" | "preview" | "files";
    sidebarWidth: number;

    // Actions
    addStep: (step: StepHistory) => void;
    addActivity: (activity: AgentActivity) => void;
    setSteps: (steps: StepHistory[]) => void;
    setActivities: (activities: AgentActivity[]) => void;
    setIsGenerating: (generating: boolean) => void;
    addMessage: (message: ChatMessage) => void;
    setChatHistory: (messages: ChatMessage[]) => void;
    setActiveSidebarTab: (tab: "assistant" | "preview" | "files") => void;
    setSidebarWidth: (width: number) => void;
    reset: () => void;

    // Utility actions
    clearSteps: () => void;
    clearActivities: () => void;
    clearChatHistory: () => void;
}

export const useAssistantStore = create<AssistantState>((set) => ({
    // Initial state
    steps: [],
    activities: [],
    isGenerating: false,
    chatHistory: [],
    activeSidebarTab: "assistant",
    sidebarWidth: (() => {
        if (typeof window !== "undefined") {
            const saved = localStorage.getItem("baby-cursor-sidebar-width");
            if (saved) return parseInt(saved, 10);
            // Derive a sane default based on viewport width: ~28% clamped between 320 and 480px
            const vw = Math.round(window.innerWidth * 0.28);
            const minDefault = 320;
            const maxDefault = 480;
            return Math.max(minDefault, Math.min(maxDefault, vw));
        }
        return 350;
    })(),

    // Actions
    addStep: (step) => set((state) => ({ steps: [...state.steps, step] })),

    addActivity: (activity) =>
        set((state) => {
            console.log("Store: Adding activity:", activity.id, activity.type, "Previous count:", state.activities.length);
            const newActivities = [...state.activities, activity];
            console.log("Store: New activities count:", newActivities.length);
            return { activities: newActivities };
        }),

    setSteps: (steps) => set({ steps }),

    setActivities: (activities) => set({ activities }),

    setIsGenerating: (generating) => set({ isGenerating: generating }),

    addMessage: (message) => set((state) => ({ chatHistory: [...state.chatHistory, message] })),

    setChatHistory: (messages) => set({ chatHistory: messages }),

    setActiveSidebarTab: (tab) => set({ activeSidebarTab: tab }),

    setSidebarWidth: (width) => set({ sidebarWidth: width }),

    reset: () =>
        set({
            steps: [],
            activities: [],
            isGenerating: false,
            chatHistory: [],
        }),

    clearSteps: () => set({ steps: [] }),

    clearActivities: () => set({ activities: [] }),

    clearChatHistory: () => set({ chatHistory: [] }),
}));
