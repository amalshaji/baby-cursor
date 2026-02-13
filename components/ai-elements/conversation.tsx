"use client";

import { ArrowDown } from "lucide-react";
import type { ComponentProps, RefObject } from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type ConversationContextValue = {
  contentRef: RefObject<HTMLDivElement | null> | null;
  atBottom: boolean;
};

const ConversationContext = createContext<ConversationContextValue>({
  contentRef: null,
  atBottom: true,
});

export function Conversation({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("relative flex h-full min-h-0 flex-col", className)} {...props} />;
}

type ConversationContentProps = ComponentProps<"div"> & {
  ref?: RefObject<HTMLDivElement | null>;
};

export function ConversationContent({
  className,
  ref,
  ...props
}: ConversationContentProps) {
  const [atBottom, setAtBottom] = useState(true);

  useEffect(() => {
    const node = ref?.current;
    if (!node) return;

    const onScroll = () => {
      const threshold = 20;
      const isAtBottom =
        node.scrollHeight - node.scrollTop - node.clientHeight <= threshold;
      setAtBottom(isAtBottom);
    };

    node.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => node.removeEventListener("scroll", onScroll);
  }, [ref]);

  const ctx = useMemo(
    () => ({
      contentRef: ref ?? null,
      atBottom,
    }),
    [ref, atBottom]
  );

  return (
    <ConversationContext.Provider value={ctx}>
      <div
        ref={ref}
        className={cn("h-full min-h-0 overflow-y-auto", className)}
        {...props}
      />
    </ConversationContext.Provider>
  );
}

export function ConversationScrollButton({
  className,
  ...props
}: ComponentProps<typeof Button>) {
  const { contentRef, atBottom } = useContext(ConversationContext);
  if (atBottom) return null;

  return (
    <Button
      size="icon"
      variant="secondary"
      className={cn("absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full", className)}
      onClick={() => {
        const node = contentRef?.current;
        if (node) node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
      }}
      {...props}
    >
      <ArrowDown className="h-4 w-4" />
    </Button>
  );
}
