"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Streamdown } from "streamdown";

import { cn } from "@/lib/utils";

type ResponseProps = ComponentProps<"div"> & {
  children: string;
  smooth?: boolean;
};

function useSmoothStreamingText(text: string, enabled: boolean) {
  const [displayedText, setDisplayedText] = useState(text);
  const displayedRef = useRef(text);
  const targetRef = useRef(text);
  const frameRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);

  useEffect(() => {
    const cancelFrame = () => {
      if (frameRef.current != null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      lastFrameTimeRef.current = null;
    };

    if (!enabled) {
      cancelFrame();
      targetRef.current = text;
      displayedRef.current = text;
      setDisplayedText(text);
      return;
    }

    targetRef.current = text;

    if (!text.startsWith(displayedRef.current)) {
      displayedRef.current = text;
      setDisplayedText(text);
      cancelFrame();
      return;
    }

    const tick = (time: number) => {
      const target = targetRef.current;
      const current = displayedRef.current;

      if (current === target) {
        cancelFrame();
        return;
      }

      const elapsed =
        lastFrameTimeRef.current == null
          ? 16
          : Math.min(64, time - lastFrameTimeRef.current);
      lastFrameTimeRef.current = time;

      const remaining = target.length - current.length;
      const charsPerSecond =
        remaining > 1200
          ? 2600
          : remaining > 500
            ? 1600
            : remaining > 160
              ? 900
              : 520;
      const step = Math.max(
        1,
        Math.ceil((elapsed / 1000) * charsPerSecond),
      );
      const next = target.slice(0, current.length + Math.min(step, remaining));

      displayedRef.current = next;
      setDisplayedText(next);
      frameRef.current = requestAnimationFrame(tick);
    };

    if (frameRef.current == null && displayedRef.current !== targetRef.current) {
      frameRef.current = requestAnimationFrame(tick);
    }
  }, [enabled, text]);

  useEffect(() => {
    return () => {
      if (frameRef.current != null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  return enabled ? displayedText : text;
}

export function Response({
  className,
  children,
  smooth = false,
  ...props
}: ResponseProps) {
  const displayText = useSmoothStreamingText(children, smooth);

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
        {displayText}
      </Streamdown>
    </div>
  );
}
