"use client";
import React from "react";
import Terminal from "./Terminal";

type Props = {
    show: boolean;
    height: number;
    onResizeStart: () => void;
    resizeHandleRef: React.RefObject<HTMLDivElement | null>;
    output: string;
    isReady: boolean;
    onSendInput: (s: string) => Promise<void>;
    onSendControlKey: (k: 'C' | 'Z' | 'D') => Promise<void>;
    onToggle: () => void;
    bottomPadding?: number;
};

export default function TerminalPane({
    show,
    height,
    onResizeStart,
    resizeHandleRef,
    output,
    isReady,
    onSendInput,
    onSendControlKey,
    onToggle,
    bottomPadding = 64,
}: Props) {
    if (!show) return null;
    return (
        <div
            className="border-t relative bg-white dark:bg-[#1a1a1a] z-10 flex-shrink-0 overflow-hidden ai-panel ai-terminal-pane"
            style={{ height: `${height}px`, borderTopColor: "var(--sidebar-border)" }}
        >
            <div
                ref={resizeHandleRef}
                className={`absolute top-0 left-0 right-0 w-full h-3 cursor-ns-resize hover:bg-[var(--sidebar-border)] hover:opacity-80 transition-all z-30`}
                onMouseDown={onResizeStart}
                title="Drag to resize terminal"
            />
            <div className="relative" style={{ height: `calc(${height}px - 4px)`, paddingTop: "4px" }}>
                <Terminal
                    output={output}
                    onSendInput={onSendInput}
                    onSendControlKey={onSendControlKey}
                    isReady={isReady}
                    className="h-full"
                    onToggle={onToggle}
                    bottomPadding={bottomPadding}
                    height={height}
                />
            </div>
        </div>
    );
}
