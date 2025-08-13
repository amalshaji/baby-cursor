"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

interface TerminalProps {
  output?: string;
  onSendInput?: (input: string) => Promise<void>;
  onSendControlKey?: (key: 'C' | 'Z' | 'D') => Promise<void>;
  isReady?: boolean;
  className?: string;
  onToggle?: () => void;
  theme?: string;
  bottomPadding?: number;
}

interface TerminalRef {
  writeToTerminal: (text: string) => void;
  clearTerminal: () => void;
  focus: () => void;
  scrollToBottom: () => void;
}

type XTermTerminal = {
  write: (text: string) => void;
  clear: () => void;
  focus: () => void;
  refresh: (start: number, end: number) => void;
  rows: number;
  options: Record<string, unknown>;
  scrollToBottom?: () => void;
  getSelection?: () => string;
};

// Component that safely uses XTerm hooks (only renders when library is loaded)
const XTerminalWithHooks = forwardRef<TerminalRef, TerminalProps>(({
  output = '',
  onSendInput,
  onSendControlKey,
  isReady = false,
  className = "",
  onToggle,
  theme = 'dark',
  bottomPadding = 64
}, ref) => {
  const lastOutputRef = useRef('');
  const termInstanceRef = useRef<XTermTerminal | null>(null);

  // Always import and use the hook since this component only renders when available
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useXTerm } = require('react-xtermjs');

  // Terminal options
  const terminalOptions = useMemo(() => ({
    cursorBlink: true,
    cursorStyle: 'block' as const,
    fontFamily: 'var(--font-geist-mono), "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: 14,
    fontWeight: 'normal' as const,
    lineHeight: 1.4,
    scrollOnUserInput: true,
    scrollMargin: bottomPadding, // Add scroll margin to ensure content is visible
    theme: {
      background: theme === 'dark' ? '#1a1a1a' : '#ffffff',
      foreground: theme === 'dark' ? '#cccccc' : '#24292e',
      cursor: theme === 'dark' ? '#cccccc' : '#24292e',
      cursorAccent: theme === 'dark' ? '#1a1a1a' : '#ffffff',
      // Use xterm theme props for selection; 'selection' is not used by xterm
      selectionBackground: theme === 'dark' ? 'rgba(255,255,255,0.15)' : 'rgba(0,120,212,0.25)',
      selectionForeground: theme === 'dark' ? '#ffffff' : '#24292e',
      black: theme === 'dark' ? '#2d3748' : '#000000',
      red: theme === 'dark' ? '#f56565' : '#d73a49',
      green: theme === 'dark' ? '#68d391' : '#2da44e',
      yellow: theme === 'dark' ? '#fbd38d' : '#b08800',
      blue: theme === 'dark' ? '#63b3ed' : '#0969da',
      magenta: theme === 'dark' ? '#d53f8c' : '#8250df',
      cyan: theme === 'dark' ? '#4fd1c7' : '#1b7c83',
      white: theme === 'dark' ? '#e2e8f0' : '#6e7781',
      brightBlack: theme === 'dark' ? '#4a5568' : '#57606a',
      brightRed: theme === 'dark' ? '#fc8181' : '#e5534b',
      brightGreen: theme === 'dark' ? '#68d391' : '#2ea44f',
      brightYellow: theme === 'dark' ? '#f6e05e' : '#dbab09',
      brightBlue: theme === 'dark' ? '#90cdf4' : '#005cc5',
      brightMagenta: theme === 'dark' ? '#dda0dd' : '#8a63d2',
      brightCyan: theme === 'dark' ? '#81e6d9' : '#228d97',
      brightWhite: theme === 'dark' ? '#f7fafc' : '#24292e',
    },
    allowTransparency: false,
    convertEol: true,
    disableStdin: false,
    scrollback: 1000,
    rightClickSelectsWord: true,
    macOptionIsMeta: true,
    windowsMode: false,
  }), [theme, bottomPadding]);

  // Utility to strip ANSI escape codes (ESC-prefixed) and stray bracket color codes like "[41m"
  const stripAnsi = (value: string): string => {
    // ESC or C1 control codes
    const escSeq = /[\u001B\u009B][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g;
    // Stray SGR bracket codes that sometimes leak
    const bracketSGR = /\[[0-9;]*m/g;
    return value.replace(escSeq, "").replace(bracketSGR, "");
  };

  // Handle terminal data input
  const handleData = useCallback(async (data: string) => {
    if (!isReady) return;

    // Special handling for control keys
    if (data === '\u0003') { // Ctrl+C
      if (onSendControlKey) {
        await onSendControlKey('C');
      }
      return;
    } else if (data === '\u001a') { // Ctrl+Z
      if (onSendControlKey) {
        await onSendControlKey('Z');
      }
      return;
    } else if (data === '\u0004') { // Ctrl+D
      if (onSendControlKey) {
        await onSendControlKey('D');
      }
      return;
    }

    // For all other input, send directly to WebContainer
    if (onSendInput) {
      await onSendInput(data);
    }
  }, [isReady, onSendInput, onSendControlKey]);

  const handleCustomKeyEvent = useCallback((event: KeyboardEvent): boolean => {
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === 'c') {
        const termSel = (termInstanceRef.current && typeof termInstanceRef.current.getSelection === 'function') ? termInstanceRef.current.getSelection() : '';
        const domSel = window.getSelection()?.toString() || '';
        const selection = termSel || domSel;
        if (selection) {
          try { void navigator.clipboard.writeText(stripAnsi(selection)); } catch { }
          return false; // prevent default so we copy our cleaned text
        }
        return true;
      }
      if (event.key.toLowerCase() === 'v') {
        return false; // Allow browser paste
      }
    }
    return true; // let xterm handle the rest
  }, []);

  const listeners = useMemo(() => ({
    onData: handleData,
    customKeyEventHandler: handleCustomKeyEvent,
  }), [handleData, handleCustomKeyEvent]);

  // Now safely use the XTerm hook since we know the library is loaded
  const xtermResult = useXTerm({
    options: terminalOptions,
    listeners: listeners,
  });

  const xtermRef = xtermResult.ref;
  const terminal = xtermResult.instance as XTermTerminal | null;

  useEffect(() => {
    termInstanceRef.current = terminal;
  }, [terminal]);

  // Expose methods to parent component
  useImperativeHandle(ref, () => ({
    writeToTerminal: (text: string) => {
      if (terminal) {
        terminal.write(text);
      }
    },
    clearTerminal: () => {
      if (terminal) {
        terminal.clear();
        terminal.write('$ ');
      }
    },
    focus: () => {
      if (terminal) {
        terminal.focus();
      }
    },
    scrollToBottom: () => {
      if (terminal?.scrollToBottom) {
        terminal.scrollToBottom();
      } else if (terminal) {
        // Enhanced fallback scrolling for better reliability
        requestAnimationFrame(() => {
          if (terminal.scrollToBottom) {
            terminal.scrollToBottom();
          } else {
            // Force scroll by setting scrollTop to max value
            const terminalElement = xtermRef.current?.querySelector('.xterm-screen');
            if (terminalElement) {
              terminalElement.scrollTop = terminalElement.scrollHeight;
            }
          }
        });
      }
    }
  }), [terminal]);

  // Update terminal options when theme changes
  useEffect(() => {
    if (terminal) {
      // Apply new theme options to existing terminal
      Object.assign(terminal.options, terminalOptions);
      // Force a refresh to apply the new theme
      terminal.refresh(0, terminal.rows - 1);
    }
  }, [terminal, terminalOptions]);

  // Write output to terminal when it changes
  useEffect(() => {
    if (terminal && output !== lastOutputRef.current) {
      const newOutput = output.slice(lastOutputRef.current.length);
      if (newOutput) {
        terminal.write(newOutput);
        // Enhanced autoscroll to bottom on new output with better timing
        const scrollToBottom = () => {
          if (terminal.scrollToBottom) {
            terminal.scrollToBottom();
          } else {
            // Enhanced fallback: use multiple attempts to ensure scroll works
            const terminalElement = xtermRef.current?.querySelector('.xterm-screen');
            if (terminalElement) {
              terminalElement.scrollTop = terminalElement.scrollHeight;
            }
          }
        };
        
        // Immediate scroll attempt
        scrollToBottom();
        
        // Delayed scroll to handle async rendering
        requestAnimationFrame(() => {
          scrollToBottom();
          // Additional delay for complex output
          setTimeout(() => scrollToBottom(), 50);
        });
        
        lastOutputRef.current = output;
      }
    }
  }, [output, terminal]);

  // Initialize terminal when ready
  useEffect(() => {
    if (terminal && isReady) {
      if (!lastOutputRef.current) {
        terminal.write('Welcome to Baby Cursor Terminal\r\n$ ');
        if (output) {
          terminal.write(output);
          lastOutputRef.current = output;
        }
        // Enhanced autoscroll after initialization
        const scrollToBottom = () => {
          if (terminal.scrollToBottom) {
            terminal.scrollToBottom();
          } else {
            const terminalElement = xtermRef.current?.querySelector('.xterm-screen');
            if (terminalElement) {
              terminalElement.scrollTop = terminalElement.scrollHeight;
            }
          }
        };
        
        scrollToBottom();
        requestAnimationFrame(() => scrollToBottom());
      }
    }
  }, [terminal, isReady, output]);

  return (
    <div className={`flex flex-col h-full ${className}`}>
      {/* Header */}
      <div
        className={`flex-shrink-0 px-3 py-2 border-b flex items-center justify-between ${onToggle ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''
          }`}
        style={{
          backgroundColor: theme === 'dark' ? '#1e1e1e' : '#f5f5f5',
          borderBottomColor: theme === 'dark' ? '#3e3e3e' : '#e1e4e8'
        }}
        onClick={onToggle}
        title={onToggle ? 'Click to toggle terminal' : undefined}
      >
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-red-500"></div>
          <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
          <div className="w-3 h-3 rounded-full bg-green-500"></div>
          <span className="ml-2 text-sm font-medium" style={{
            color: theme === 'dark' ? '#cccccc' : '#333333'
          }}>
            Terminal
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 flex items-center justify-center">
            {isReady ? (
              <div className="w-2 h-2 rounded-full bg-green-500"></div>
            ) : (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            )}
          </div>
          <span className="text-xs" style={{
            color: theme === 'dark' ? '#888888' : '#666666'
          }}>
            {isReady ? 'Ready' : 'Starting...'}
          </span>
          {onToggle && (
            <span className="text-xs ml-2 opacity-60" style={{
              color: theme === 'dark' ? '#888888' : '#666666'
            }}>
              ✕
            </span>
          )}
        </div>
      </div>

      {/* Terminal */}
      <div
        ref={xtermRef}
        className="flex-1 relative p-3"
        style={{
          backgroundColor: theme === 'dark' ? '#1a1a1a' : '#ffffff',
          paddingBottom: bottomPadding,
          // Add minimum height to ensure bottom spacing is always visible
          minHeight: `${bottomPadding + 100}px`
        }}
      >
        {/* Bottom spacer for better visibility */}
        <div 
          style={{ 
            height: `${bottomPadding}px`, 
            width: '100%',
            position: 'absolute',
            bottom: 0,
            left: 0,
            pointerEvents: 'none'
          }} 
        />
        
        {/* Keyboard shortcuts hint */}
        {isReady && (
          <div className="absolute bottom-5 right-5 text-xs opacity-50 pointer-events-none z-10" style={{
            color: theme === 'dark' ? '#666666' : '#999999'
          }}>
            Ctrl+C: Interrupt • Ctrl+Z: Suspend • Ctrl+D: EOF
          </div>
        )}
      </div>
    </div>
  );
});

XTerminalWithHooks.displayName = 'XTerminalWithHooks';

// Main Terminal component that handles library loading
const Terminal = forwardRef<TerminalRef, TerminalProps>(({
  output = '',
  onSendInput,
  onSendControlKey,
  isReady = false,
  className = "",
  onToggle
}, ref) => {
  const { theme } = useTheme();
  const [isClient, setIsClient] = useState(false);
  const [isXTermLoaded, setIsXTermLoaded] = useState(false);

  // Check if we're on the client side
  useEffect(() => {
    setIsClient(true);
  }, []);

  // Load XTerm library
  useEffect(() => {
    if (isClient) {
      import('react-xtermjs').then(() => {
        setIsXTermLoaded(true);
      }).catch((error) => {
        console.warn('Failed to load react-xtermjs:', error);
        setIsXTermLoaded(false);
      });
    }
  }, [isClient]);

  // Show loading state during SSR or while loading XTerm
  if (!isClient || !isXTermLoaded) {
    return (
      <div className={`flex flex-col h-full ${className}`}>
        {/* Header */}
        <div
          className={`flex-shrink-0 px-3 py-2 border-b flex items-center justify-between ${onToggle ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''
            }`}
          style={{
            backgroundColor: theme === 'dark' ? '#1e1e1e' : '#f5f5f5',
            borderBottomColor: theme === 'dark' ? '#3e3e3e' : '#e1e4e8'
          }}
          onClick={onToggle}
          title={onToggle ? 'Click to toggle terminal' : undefined}
        >
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-500"></div>
            <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
            <div className="w-3 h-3 rounded-full bg-green-500"></div>
            <span className="ml-2 text-sm font-medium" style={{
              color: theme === 'dark' ? '#cccccc' : '#333333'
            }}>
              Terminal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            <span className="text-xs" style={{
              color: theme === 'dark' ? '#888888' : '#666666'
            }}>
              Loading...
            </span>
            {onToggle && (
              <span className="text-xs ml-2 opacity-60" style={{
                color: theme === 'dark' ? '#888888' : '#666666'
              }}>
                ✕
              </span>
            )}
          </div>
        </div>

        {/* Loading content */}
        <div
          className="flex-1 flex items-center justify-center"
          style={{
            backgroundColor: theme === 'dark' ? '#1a1a1a' : '#ffffff',
            color: theme === 'dark' ? '#cccccc' : '#333333',
            paddingBottom: 64,
            minHeight: '164px'
          }}
        >
          <div className="text-center">
            <div className="animate-spin w-8 h-8 border-2 border-current border-t-transparent rounded-full mx-auto mb-2"></div>
            <div className="text-sm">Loading terminal...</div>
          </div>
        </div>
      </div>
    );
  }

  // Render the XTerm terminal component on client side
  return (
    <XTerminalWithHooks
      ref={ref}
      output={output}
      onSendInput={onSendInput}
      onSendControlKey={onSendControlKey}
      isReady={isReady}
      className={className}
      onToggle={onToggle}
      theme={theme}
    />
  );
});

Terminal.displayName = 'Terminal';

export default Terminal;