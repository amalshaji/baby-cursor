"use client";
import React from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import * as Mention from "@diceui/mention";
import { Undo2 } from "lucide-react";
import Image from "next/image";

import type { ChatMessage } from "@/app/types";
import MarkdownRenderer from "./MarkdownRenderer";
import ActivityPill from "./ActivityPill";

type Props = {
    isLoading: boolean;
    theme: string;
    checkpoints: { id: string; description: string }[];
    onRollback: (id: string) => void;
    chatHistory: ChatMessage[];
    contentForRender: (message: ChatMessage) => string;
    mentionData: Array<{ id: string; name: string }>;
    instructionRef: React.RefObject<HTMLTextAreaElement>;
    instruction: string;
    setInstruction: (v: string) => void;
    selectedModel: string;
    setSelectedModel: (v: string) => void;
    onApply: () => void;
    onCancel: () => void;
    pendingCode: string | null;
    pendingFileUpdatesCount: number;
    responseType: string;
};

export default function InstructionForm(props: Props) {
    const {
        isLoading,
        theme,
        checkpoints,
        onRollback,
        chatHistory,
        contentForRender,
        mentionData,
        instructionRef,
        instruction,
        setInstruction,
        selectedModel,
        setSelectedModel,
        onApply,
        onCancel,
        pendingCode,
        pendingFileUpdatesCount,
        responseType,
    } = props;

    return (
        <>
            <div ref={undefined} className="flex-1 p-4 overflow-y-auto">
                {chatHistory.length === 0 ? (
                    <div className="text-sm" style={{ color: "var(--sidebar-text-secondary)" }}>
                        Enter instructions below to get AI-powered code modifications and explanations.
                    </div>
                ) : (
                    <div className="space-y-4">
                        {chatHistory.map((message, idx) => {
                            const prev = chatHistory[idx - 1];
                            const showHeader = message.type === 'user' || !prev || prev.type === 'user';
                            const content = contentForRender(message);
                            return (
                                <div key={message.id} className="flex flex-col">
                                    {message.type === "user" ? (
                                        <div className="mb-2">
                                            <div className="flex items-center gap-2 mb-2">
                                                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                                                <span className="text-xs font-medium" style={{ color: "var(--sidebar-text)" }}>
                                                    You
                                                </span>
                                                <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                                                    {message.timestamp.toLocaleTimeString()}
                                                </span>
                                            </div>
                                            <div className="relative">
                                                <div className="rounded-lg border p-3" style={{ backgroundColor: "var(--sidebar-message-bg)", borderColor: "var(--sidebar-border)" }}>
                                                    <div className="flex items-center gap-2">
                                                        <div className="text-sm flex-1" style={{ color: "var(--sidebar-text)" }}>
                                                            {message.content}
                                                        </div>
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                <Button
                                                                    onClick={() => {
                                                                        const checkpoint = checkpoints.find((cp) => cp.description.includes(message.content.slice(0, 50)));
                                                                        if (checkpoint) onRollback(checkpoint.id);
                                                                    }}
                                                                    variant="outline"
                                                                    size="sm"
                                                                >
                                                                    <Undo2 className="h-3.5 w-3.5" />
                                                                </Button>
                                                            </TooltipTrigger>
                                                            <TooltipContent>Restore checkpoint</TooltipContent>
                                                        </Tooltip>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="mb-2">
                                            {showHeader ? (
                                                <div className="flex items-center gap-2 mb-2">
                                                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                                                    <span className="text-xs font-medium" style={{ color: "var(--sidebar-text)" }}>
                                                        Baby Cursor
                                                    </span>
                                                    <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                                                        {message.timestamp.toLocaleTimeString()}
                                                    </span>
                                                </div>
                                            ) : null}

                                            {message.assistantType === 'activity' && message.activities ? (
                                                <div className="space-y-3">
                                                    {message.activities.map((activity) => (
                                                        <div key={activity.id} className="flex flex-col gap-2">
                                                            {activity.type !== 'commands' && <ActivityPill activity={activity} />}
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : (
                                                <div className="rounded-lg border p-3" style={{ backgroundColor: "var(--sidebar-message-bg)", borderColor: "var(--sidebar-border)" }}>
                                                    <MarkdownRenderer content={content} />
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {isLoading && (
                            <div className="flex flex-col mb-2">
                                <div className="flex items-center gap-2 mb-2">
                                    <Image src="/icon.svg" alt="Baby Cursor" width={16} height={16} className="h-4 w-4" />
                                    <span className="text-xs font-medium" style={{ color: "var(--sidebar-text)" }}>
                                        Baby Cursor
                                    </span>
                                    <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">Generating...</span>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="flex-shrink-0 p-4 border-t" style={{ borderTopColor: "var(--sidebar-border)" }}>
                <div className="sidebar-input rounded-lg border p-3">
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                            <span className="text-sm font-medium" style={{ color: "var(--sidebar-text)" }}>Instructions</span>
                        </div>
                        {(pendingCode || pendingFileUpdatesCount > 0) && responseType === "generation" && (
                            <div className="flex items-center gap-2">
                                <Button size="sm" onClick={onApply}>Accept</Button>
                                <Button size="sm" variant="outline" onClick={onCancel}>Reject</Button>
                            </div>
                        )}
                    </div>
                    <Mention.Root
                        className="w-full **:data-tag:rounded **:data-tag:bg-blue-200 **:data-tag:py-px **:data-tag:text-blue-950 dark:**:data-tag:bg-blue-800 dark:**:data-tag:text-blue-50"
                        onInputValueChange={(value) => setInstruction(value)}
                    >
                        <Mention.Input
                            placeholder="Ask Baby Cursor to edit your JS/TS/HTML code..."
                            disabled={isLoading}
                            className="sidebar-textarea w-full h-24 bg-transparent text-sm resize-none border-none outline-none"
                            asChild
                        >
                            <textarea ref={instructionRef} />
                        </Mention.Input>
                        <Mention.Portal>
                            <Mention.Content className="relative z-50 min-w-[var(--dice-anchor-width)] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
                                {mentionData.map((file) => (
                                    <Mention.Item key={file.id} value={file.name} className="relative flex w-full cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm">
                                        {file.name}
                                    </Mention.Item>
                                ))}
                            </Mention.Content>
                        </Mention.Portal>
                    </Mention.Root>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t" style={{ borderTopColor: "var(--sidebar-border)" }}>
                        <div className="flex items-center gap-2">
                            <Button onClick={onApply} disabled={!instruction.trim() || isLoading} size="sm">
                                {isLoading ? "Generating..." : "Apply"}
                            </Button>
                            <Button onClick={onCancel} variant="outline" size="sm">Cancel</Button>
                            <div className="flex items-center gap-1">
                                <span className="text-xs" style={{ color: "var(--sidebar-text-secondary)" }}>Model:</span>
                                <Select value={selectedModel} onValueChange={setSelectedModel}>
                                    <SelectTrigger className="h-7 px-2 py-0 text-xs w-[150px]"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="gpt-oss-120b">gpt-oss-120b</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="text-xs" style={{ color: "var(--sidebar-text-secondary)" }}>⌘↵ to apply</div>
                    </div>
                </div>
            </div>
        </>
    );
}


