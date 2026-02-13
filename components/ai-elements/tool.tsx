"use client";

import { ChevronDown, LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

export type ToolStatus =
  | "input-streaming"
  | "input-available"
  | "output-available"
  | "output-error";

type ToolProps = ComponentProps<typeof Collapsible> & {
  status: ToolStatus;
  toolName: string;
  defaultOpen?: boolean;
};

function notifyChatResize() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("app:chat-row-resize"));
  requestAnimationFrame(() => {
    window.dispatchEvent(new Event("app:chat-row-resize"));
  });
}

function statusLabel(status: ToolStatus): string {
  switch (status) {
    case "input-streaming":
      return "Running";
    case "input-available":
      return "Ready";
    case "output-available":
      return "Complete";
    case "output-error":
      return "Failed";
    default:
      return "Tool";
  }
}

export function Tool({
  status,
  toolName,
  defaultOpen,
  className,
  children,
  ...props
}: ToolProps) {
  const computedDefault = useMemo(
    () => defaultOpen ?? status === "input-streaming",
    [defaultOpen, status]
  );
  const [open, setOpen] = useState(computedDefault);

  return (
    <Collapsible
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        notifyChatResize();
      }}
      data-status={status}
      className={cn(
        "ai-tool-shell w-full rounded-lg border border-[var(--sidebar-border)]",
        className
      )}
      {...props}
    >
      <CollapsibleTrigger className="ai-tool-trigger flex w-full items-center justify-between px-3 py-2.5 text-left text-xs">
        <div className="flex items-center gap-2">
          {status === "input-streaming" ? (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[var(--sidebar-text-secondary)]" />
          ) : (
            <span
              className={cn(
                "ai-tool-dot inline-block h-2 w-2 rounded-full",
                status === "output-error"
                  ? "ai-tool-dot-error"
                  : status === "output-available"
                    ? "ai-tool-dot-success"
                    : "ai-tool-dot-neutral"
              )}
            />
          )}
          <span className="text-[var(--sidebar-text)]">{toolName}</span>
          <span className="ai-tool-status text-[10px] text-[var(--sidebar-text-secondary)]">
            {statusLabel(status)}
          </span>
        </div>
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform", open ? "rotate-180" : "")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="ai-tool-content border-t border-[var(--sidebar-border)] px-3 py-2.5">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function ToolInput({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "ai-tool-input rounded-md border border-[var(--sidebar-border)] p-2 text-xs",
        className
      )}
      {...props}
    />
  );
}

export function ToolOutput({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "ai-tool-output rounded-md border border-[var(--sidebar-border)] p-2 text-xs",
        className
      )}
      {...props}
    />
  );
}
