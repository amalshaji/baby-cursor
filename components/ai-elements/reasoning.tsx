"use client";

import { Brain, ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { useState } from "react";

import { cn } from "@/lib/utils";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

type ReasoningProps = ComponentProps<typeof Collapsible> & {
  isStreaming?: boolean;
  defaultOpen?: boolean;
};

function notifyChatResize() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("app:chat-row-resize"));
  requestAnimationFrame(() => {
    window.dispatchEvent(new Event("app:chat-row-resize"));
  });
}

export function Reasoning({
  isStreaming = false,
  defaultOpen = true,
  className,
  children,
  ...props
}: ReasoningProps) {
  const [open, setOpen] = useState(defaultOpen || isStreaming);
  return (
    <Collapsible
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        notifyChatResize();
      }}
      className={cn(
        "ai-reasoning-shell w-full rounded-lg border border-[var(--sidebar-border)]",
        className
      )}
      {...props}
    >
      <CollapsibleTrigger className="ai-reasoning-trigger flex w-full items-center justify-between px-3 py-2.5 text-left">
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--sidebar-text-secondary)]">
          <Brain className="h-3.5 w-3.5" />
          <span>{isStreaming ? "Reasoning..." : "Reasoning Trace"}</span>
        </div>
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform", open ? "rotate-180" : "")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="ai-reasoning-content px-3 pb-3 text-xs text-[var(--sidebar-text-secondary)]">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
