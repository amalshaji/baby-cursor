"use client";

import type { ComponentProps } from "react";
import { Streamdown } from "streamdown";

import { cn } from "@/lib/utils";

type ResponseProps = ComponentProps<"div"> & {
  children: string;
};

export function Response({ className, children, ...props }: ResponseProps) {
  return (
    <div
      className={cn(
        "max-w-none text-sm leading-relaxed text-[var(--sidebar-text)]",
        className
      )}
      {...props}
    >
      <Streamdown
        className="streamdown-ai"
        mode="streaming"
        controls={{ code: false, table: true, mermaid: true }}
        components={{
          a: ({ href, children: linkChildren, ...linkProps }) => (
            <a
              {...linkProps}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {linkChildren}
            </a>
          ),
        }}
      >
        {children}
      </Streamdown>
    </div>
  );
}
