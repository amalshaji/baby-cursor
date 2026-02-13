"use client";

import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";
import { Response } from "./response";

type MessageProps = ComponentProps<"div"> & {
  from: "user" | "assistant";
};

export function Message({ from, className, ...props }: MessageProps) {
  return (
    <div
      data-role={from}
      className={cn(
        "group/message flex w-full flex-col gap-1.5",
        from === "user" ? "items-end" : "items-start",
        className
      )}
      {...props}
    />
  );
}

export function MessageContent({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "w-full rounded-lg border p-3",
        "bg-[var(--sidebar-message-bg)] border-[var(--sidebar-border)] text-[var(--sidebar-text)]",
        className
      )}
      {...props}
    />
  );
}

export const MessageResponse = Response;
