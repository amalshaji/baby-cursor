"use client";

import { LoaderCircle } from "lucide-react";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTheme } from "../contexts/ThemeContext";

import type { FitAddon } from "@xterm/addon-fit";
import type { Terminal as XTermTerminal } from "@xterm/xterm";

interface TerminalProps {
  output?: string;
  onSendInput?: (input: string) => Promise<void>;
  onSendControlKey?: (key: "C" | "Z" | "D") => Promise<void>;
  isReady?: boolean;
  className?: string;
  onToggle?: () => void;
  theme?: string;
  bottomPadding?: number;
  height?: number;
}

interface TerminalRef {
  writeToTerminal: (text: string) => void;
  clearTerminal: () => void;
  focus: () => void;
  scrollToBottom: () => void;
}

type Disposable = { dispose: () => void };

const Terminal = forwardRef<TerminalRef, TerminalProps>(
  (
    {
      output = "",
      onSendInput,
      onSendControlKey,
      isReady = false,
      className = "",
      onToggle,
      theme,
      bottomPadding = 0,
      height = 0,
    },
    ref
  ) => {
    const { theme: contextTheme } = useTheme();
    const activeTheme = theme ?? contextTheme;
    const [isLoaded, setIsLoaded] = useState(false);

    const hostRef = useRef<HTMLDivElement | null>(null);
    const terminalRef = useRef<XTermTerminal | null>(null);
    const fitAddonRef = useRef<FitAddon | null>(null);
    const disposablesRef = useRef<Disposable[]>([]);
    const lastOutputRef = useRef("");
    const outputRef = useRef(output);
    const isReadyRef = useRef(isReady);
    const onSendInputRef = useRef(onSendInput);
    const onSendControlKeyRef = useRef(onSendControlKey);
    const forceFollowNextOutputRef = useRef(false);

    useEffect(() => {
      outputRef.current = output;
    }, [output]);

    useEffect(() => {
      isReadyRef.current = isReady;
    }, [isReady]);

    useEffect(() => {
      onSendInputRef.current = onSendInput;
    }, [onSendInput]);

    useEffect(() => {
      onSendControlKeyRef.current = onSendControlKey;
    }, [onSendControlKey]);

    const terminalOptions = useMemo(
      () => ({
        cursorBlink: true,
        cursorStyle: "block" as const,
        fontFamily:
          'var(--font-geist-mono), "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 11,
        letterSpacing: 0,
        fontWeight: "normal" as const,
        lineHeight: 1.4,
        scrollOnUserInput: true,
        theme: {
          background: activeTheme === "dark" ? "#0b0b0b" : "#ffffff",
          foreground: activeTheme === "dark" ? "#ececea" : "#181817",
          cursor: activeTheme === "dark" ? "#ececea" : "#181817",
          cursorAccent: activeTheme === "dark" ? "#0b0b0b" : "#ffffff",
          selectionBackground:
            activeTheme === "dark"
              ? "rgba(255,255,255,0.15)"
              : "rgba(0,120,212,0.25)",
          selectionForeground: activeTheme === "dark" ? "#ffffff" : "#181817",
          black: activeTheme === "dark" ? "#2d3748" : "#000000",
          red: activeTheme === "dark" ? "#f56565" : "#d73a49",
          green: activeTheme === "dark" ? "#68d391" : "#2da44e",
          yellow: activeTheme === "dark" ? "#fbd38d" : "#b08800",
          blue: activeTheme === "dark" ? "#63b3ed" : "#0969da",
          magenta: activeTheme === "dark" ? "#d53f8c" : "#8250df",
          cyan: activeTheme === "dark" ? "#4fd1c7" : "#1b7c83",
          white: activeTheme === "dark" ? "#e2e8f0" : "#6e7781",
          brightBlack: activeTheme === "dark" ? "#4a5568" : "#57606a",
          brightRed: activeTheme === "dark" ? "#fc8181" : "#e5534b",
          brightGreen: activeTheme === "dark" ? "#68d391" : "#2ea44f",
          brightYellow: activeTheme === "dark" ? "#f6e05e" : "#dbab09",
          brightBlue: activeTheme === "dark" ? "#90cdf4" : "#005cc5",
          brightMagenta: activeTheme === "dark" ? "#dda0dd" : "#8a63d2",
          brightCyan: activeTheme === "dark" ? "#81e6d9" : "#228d97",
          brightWhite: activeTheme === "dark" ? "#f7fafc" : "#24292e",
        },
        allowTransparency: false,
        convertEol: true,
        disableStdin: false,
        scrollback: 1000,
        rightClickSelectsWord: true,
        macOptionIsMeta: true,
        windowsMode: false,
      }),
      [activeTheme]
    );

    const stripAnsi = useCallback((value: string): string => {
      const escSeq =
        /[\u001B\u009B][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g;
      const bracketSGR = /\[[0-9;]*m/g;
      return value.replace(escSeq, "").replace(bracketSGR, "");
    }, []);

    const isNearBottom = useCallback((): boolean => {
      const terminal = terminalRef.current;
      const activeBuffer = terminal?.buffer.active;
      if (!activeBuffer) return true;
      return activeBuffer.baseY - activeBuffer.viewportY <= 1;
    }, []);

    const scrollToBottomSafely = useCallback(() => {
      const terminal = terminalRef.current;
      if (!terminal) return;
      const applyScroll = () => {
        terminal.scrollToBottom();
        if (terminal.rows > 0) {
          terminal.refresh(0, terminal.rows - 1);
        }
      };
      applyScroll();
      requestAnimationFrame(applyScroll);
    }, []);

    const fitTerminalSafely = useCallback(() => {
      try {
        fitAddonRef.current?.fit();
      } catch {
        // Ignore fit timing errors when DOM/layout is in transition.
      }
    }, []);

    const normalizeXtermLayout = useCallback(() => {
      const host = hostRef.current;
      if (!host) return;
      const xtermRoot = host.querySelector(".xterm") as HTMLElement | null;
      const viewport = host.querySelector(".xterm-viewport") as HTMLElement | null;
      const screen = host.querySelector(".xterm-screen") as HTMLElement | null;
      if (xtermRoot) {
        xtermRoot.style.height = "100%";
        xtermRoot.style.width = "100%";
      }
      if (viewport) {
        viewport.style.height = "100%";
      }
      if (screen) {
        screen.style.height = "100%";
      }
    }, []);

    const handleData = useCallback(
      async (data: string) => {
        if (!isReadyRef.current) return;

        if (data === "\u0003") {
          await onSendControlKeyRef.current?.("C");
          return;
        }
        if (data === "\u001a") {
          await onSendControlKeyRef.current?.("Z");
          return;
        }
        if (data === "\u0004") {
          await onSendControlKeyRef.current?.("D");
          return;
        }

        if (onSendInputRef.current) {
          await onSendInputRef.current(data);
          if (data === "\r" || data === "\n") {
            forceFollowNextOutputRef.current = true;
            scrollToBottomSafely();
          }
        }
      },
      [scrollToBottomSafely]
    );

    const handleCustomKeyEvent = useCallback(
      (event: KeyboardEvent): boolean => {
        if (event.ctrlKey || event.metaKey) {
          if (event.key.toLowerCase() === "c") {
            const termSel = terminalRef.current?.getSelection?.() || "";
            const domSel = window.getSelection()?.toString() || "";
            const selection = termSel || domSel;
            if (selection) {
              try {
                void navigator.clipboard.writeText(stripAnsi(selection));
              } catch {}
              return false;
            }
            return true;
          }
          if (event.key.toLowerCase() === "v") {
            return false;
          }
        }
        return true;
      },
      [stripAnsi]
    );

    useEffect(() => {
      let cancelled = false;

      const initialize = async () => {
        if (!hostRef.current) return;
        try {
          const [{ Terminal: XTerm }, { FitAddon }] = await Promise.all([
            import("@xterm/xterm"),
            import("@xterm/addon-fit"),
          ]);

          if (cancelled || !hostRef.current) return;

          const terminal = new XTerm(terminalOptions);
          const fitAddon = new FitAddon();
          terminal.loadAddon(fitAddon);
          terminal.open(hostRef.current);
          normalizeXtermLayout();
          terminal.attachCustomKeyEventHandler(handleCustomKeyEvent);

          const onDataDisposable = terminal.onData((data) => {
            void handleData(data);
          });
          const onScrollDisposable = terminal.onScroll(() => {
            forceFollowNextOutputRef.current = isNearBottom();
          });

          const hostElement = hostRef.current;
          const wheelFallback = (event: WheelEvent) => {
            if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
            const lines = Math.trunc(event.deltaY / 36) || (event.deltaY > 0 ? 1 : -1);
            terminal.scrollLines(lines);
            event.preventDefault();
          };
          hostElement.addEventListener("wheel", wheelFallback, { passive: false });
          const wheelDisposable: Disposable = {
            dispose: () => hostElement.removeEventListener("wheel", wheelFallback),
          };

          disposablesRef.current = [onDataDisposable, onScrollDisposable, wheelDisposable];
          terminalRef.current = terminal;
          fitAddonRef.current = fitAddon;

          normalizeXtermLayout();
          fitTerminalSafely();
          requestAnimationFrame(() => {
            normalizeXtermLayout();
            fitTerminalSafely();
            terminal.focus();
          });

          if (!lastOutputRef.current) {
            terminal.write("Welcome to Baby Cursor Terminal\r\n$ ");
            if (outputRef.current) {
              terminal.write(outputRef.current);
              lastOutputRef.current = outputRef.current;
            }
            forceFollowNextOutputRef.current = true;
            scrollToBottomSafely();
          }

          if (!cancelled) {
            setIsLoaded(true);
          }
        } catch (error) {
          console.warn("Failed to initialize xterm:", error);
          if (!cancelled) {
            setIsLoaded(false);
          }
        }
      };

      void initialize();

      return () => {
        cancelled = true;
        setIsLoaded(false);
        disposablesRef.current.forEach((disposable) => disposable.dispose());
        disposablesRef.current = [];
        fitAddonRef.current?.dispose();
        fitAddonRef.current = null;
        terminalRef.current?.dispose();
        terminalRef.current = null;
      };
    }, [
      fitTerminalSafely,
      handleCustomKeyEvent,
      handleData,
      isNearBottom,
      normalizeXtermLayout,
      scrollToBottomSafely,
      terminalOptions,
    ]);

    useEffect(() => {
      const terminal = terminalRef.current;
      if (!terminal) return;
      normalizeXtermLayout();
      terminal.options = { ...terminal.options, ...terminalOptions };
      terminal.refresh(0, terminal.rows - 1);
      fitTerminalSafely();
    }, [fitTerminalSafely, normalizeXtermLayout, terminalOptions]);

    useEffect(() => {
      const terminal = terminalRef.current;
      if (!terminal) return;
      const applyFit = () =>
        requestAnimationFrame(() => {
          normalizeXtermLayout();
          fitTerminalSafely();
        });
      applyFit();
      const settleTimer = window.setTimeout(applyFit, 50);
      return () => window.clearTimeout(settleTimer);
    }, [fitTerminalSafely, height, normalizeXtermLayout]);

    useEffect(() => {
      const handleWindowResize = () =>
        requestAnimationFrame(() => {
          normalizeXtermLayout();
          fitTerminalSafely();
        });
      window.addEventListener("resize", handleWindowResize);
      return () => window.removeEventListener("resize", handleWindowResize);
    }, [fitTerminalSafely, normalizeXtermLayout]);

    useEffect(() => {
      const terminal = terminalRef.current;
      if (!terminal) return;

      if (output.length < lastOutputRef.current.length) {
        terminal.clear();
        terminal.write("$ ");
        lastOutputRef.current = "";
      }

      if (output !== lastOutputRef.current) {
        const newOutput = output.slice(lastOutputRef.current.length);
        if (newOutput) {
          const shouldFollow =
            forceFollowNextOutputRef.current || isNearBottom();
          terminal.write(newOutput);
          forceFollowNextOutputRef.current = false;
          if (shouldFollow) {
            scrollToBottomSafely();
          }
        }
        lastOutputRef.current = output;
      }
    }, [isNearBottom, output, scrollToBottomSafely]);

    useImperativeHandle(
      ref,
      () => ({
        writeToTerminal: (text: string) => {
          terminalRef.current?.write(text);
        },
        clearTerminal: () => {
          const terminal = terminalRef.current;
          if (!terminal) return;
          terminal.clear();
          terminal.write("$ ");
          lastOutputRef.current = "";
        },
        focus: () => {
          terminalRef.current?.focus();
        },
        scrollToBottom: () => {
          scrollToBottomSafely();
        },
      }),
      [scrollToBottomSafely]
    );

    return (
      <div className={`flex flex-col h-full ${className}`}>
        <div
          className={`ai-terminal-header flex-shrink-0 px-2.5 py-1.5 border-b flex items-center justify-between ${
            onToggle ? "cursor-pointer hover:opacity-80 transition-opacity" : ""
          }`}
          style={{
            backgroundColor: activeTheme === "dark" ? "#1e1e1e" : "#f5f5f5",
            borderBottomColor: activeTheme === "dark" ? "#3e3e3e" : "#e1e4e8",
          }}
          onClick={onToggle}
          title={onToggle ? "Click to toggle terminal" : undefined}
        >
          <div className="flex items-center gap-2">
            <span
              className="text-xs font-semibold"
              style={{ color: activeTheme === "dark" ? "#cccccc" : "#333333" }}
            >
              Terminal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 flex items-center justify-center">
              {!isLoaded ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : isReady ? (
                <div className="w-2 h-2 rounded-full bg-green-500" />
              ) : (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              )}
            </div>
            <span
              className="text-xs"
              style={{ color: activeTheme === "dark" ? "#888888" : "#666666" }}
            >
              {!isLoaded ? "Loading..." : isReady ? "Ready" : "Starting..."}
            </span>
          </div>
        </div>
        <div
          ref={hostRef}
          className="ai-terminal-host flex-1 relative p-2"
          style={{
            backgroundColor: activeTheme === "dark" ? "#1a1a1a" : "#ffffff",
          }}
        >
          {!isLoaded && (
            <div
              className="absolute inset-0 z-20 flex items-center justify-center"
              style={{
                backgroundColor:
                  activeTheme === "dark"
                    ? "rgba(26,26,26,0.94)"
                    : "rgba(255,255,255,0.94)",
                color: activeTheme === "dark" ? "#cccccc" : "#333333",
              }}
            >
              <div className="text-center">
                <div className="animate-spin w-8 h-8 border-2 border-current border-t-transparent rounded-full mx-auto mb-2" />
                <div className="text-sm">Loading terminal...</div>
              </div>
            </div>
          )}
          {isReady && (
            <div
              className="ai-terminal-shortcuts absolute right-4 text-[10px] opacity-50 pointer-events-none z-10"
              style={{
                color: activeTheme === "dark" ? "#666666" : "#999999",
                bottom: `${Math.max(8, bottomPadding)}px`,
              }}
            >
              Ctrl+C: Interrupt • Ctrl+Z: Suspend • Ctrl+D: EOF
            </div>
          )}
        </div>
      </div>
    );
  }
);

Terminal.displayName = "Terminal";

export default Terminal;
