"use client";

import React, { useEffect, useRef, useMemo } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import dynamic from 'next/dynamic';

// Define the expected props interface for react-xtermjs
interface XTermProps {
  options?: Record<string, unknown>;
  listeners?: {
    onReady?: (terminal: TerminalInstance) => void;
    onData?: (data: string) => void;
  };
  className?: string;
}

// Dynamically import XTerm to avoid SSR issues
const XTerm = dynamic(() => import('react-xtermjs').then((mod) => ({ default: mod.XTerm })), { ssr: false }) as React.ComponentType<XTermProps>;

interface XTerminalProps {
  onSendInput?: (input: string) => Promise<void>;
  onSendControlKey?: (key: 'C' | 'Z' | 'D') => Promise<void>;
  isReady?: boolean;
  className?: string;
  onToggle?: () => void;
}

interface TerminalInstance {
  writeln: (text: string) => void;
  write: (text: string) => void;
  onData: (handler: (data: string) => void) => void;
  focus: () => void;
  refresh?: (start: number, end: number) => void;
  options?: Record<string, unknown>;
  rows?: number;
  scrollToBottom?: () => void;
}

export default function XTerminal({
  onSendInput,
  onSendControlKey,
  isReady = false,
  className = "",
  onToggle
}: XTerminalProps) {
  const { theme } = useTheme();
  const xtermRef = useRef<TerminalInstance | null>(null);
  // Remove unused setTerminalOutput to fix warning
  // const [terminalOutput, setTerminalOutput] = useState('');

  const terminalOptions = useMemo(() => ({
    cursorBlink: true,
    cursorStyle: 'block' as const,
    fontSize: 14,
    fontFamily: 'var(--font-geist-mono), "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    scrollOnUserInput: true,
    theme: {
      background: theme === 'dark' ? '#1a1a1a' : '#ffffff',
      foreground: theme === 'dark' ? '#cccccc' : '#24292e',
      cursor: theme === 'dark' ? '#cccccc' : '#24292e',
      selection: theme === 'dark' ? '#3e3e3e' : '#d0d7de',
      black: theme === 'dark' ? '#2d3748' : '#000000',
      red: theme === 'dark' ? '#f56565' : '#d73a49',
      green: theme === 'dark' ? '#68d391' : '#2da44e',
      yellow: theme === 'dark' ? '#fbd38d' : '#b08800',
      blue: theme === 'dark' ? '#63b3ed' : '#0969da',
      magenta: theme === 'dark' ? '#d53f8c' : '#8250df',
      cyan: theme === 'dark' ? '#4fd1c7' : '#1b7c83',
      white: theme === 'dark' ? '#e2e8f0' : '#6e7781',
      brightBlack: theme === 'dark' ? '#4a5568' : '#57606a',
      brightRed: theme === 'dark' ? '#fed7d7' : '#e5534b',
      brightGreen: theme === 'dark' ? '#c6f6d5' : '#2ea44f',
      brightYellow: theme === 'dark' ? '#fef5e7' : '#dbab09',
      brightBlue: theme === 'dark' ? '#bee3f8' : '#005cc5',
      brightMagenta: theme === 'dark' ? '#fbb6ce' : '#8a63d2',
      brightCyan: theme === 'dark' ? '#b2f5ea' : '#228d97',
      brightWhite: theme === 'dark' ? '#f7fafc' : '#24292e'
    },
    cols: 80,
    rows: 24,
    scrollback: 1000,
    allowTransparency: false
  }), [theme]);

  // Handle terminal ready  
  const handleTerminalReady = (terminal: TerminalInstance) => {
    xtermRef.current = terminal;

    if (isReady) {
      terminal.writeln('\x1b[32m✓ WebContainer runtime is ready!\x1b[0m');
      terminal.writeln('\x1b[90mTry running some commands:\x1b[0m');
      terminal.writeln('\x1b[94m  node --version\x1b[0m');
      terminal.writeln('\x1b[94m  pnpm --version\x1b[0m');
      terminal.writeln('\x1b[94m  ls -la\x1b[0m');
      terminal.write('\x1b[0m');
    } else {
      terminal.writeln('\x1b[33mInitializing WebContainer runtime...\x1b[0m');
      terminal.writeln('\x1b[33mThis may take a few seconds on first load.\x1b[0m');
    }

    // Handle data input from terminal
    terminal.onData((data: string) => {
      if (!isReady || !onSendInput) return;

      // Handle control sequences
      if (data === '\u0003') { // Ctrl+C
        onSendControlKey?.('C');
        return;
      }
      if (data === '\u001a') { // Ctrl+Z
        onSendControlKey?.('Z');
        return;
      }
      if (data === '\u0004') { // Ctrl+D
        onSendControlKey?.('D');
        return;
      }

      // Send data to WebContainer
      onSendInput(data);
    });

    // Focus the terminal
    terminal.focus();

    // Best-effort autoscroll after ready
    if (terminal.scrollToBottom) {
      terminal.scrollToBottom();
    } else if (typeof window !== 'undefined') {
      requestAnimationFrame(() => terminal.scrollToBottom?.());
    }
  };

  // Note: Terminal output handling is managed directly through WebContainer integration

  // Update terminal theme when it changes
  useEffect(() => {
    if (xtermRef.current) {
      // Apply new theme options to existing terminal
      if (xtermRef.current.options) {
        Object.assign(xtermRef.current.options, terminalOptions);
      }
      // Force a refresh to apply the new theme
      if (xtermRef.current.refresh && xtermRef.current.rows) {
        xtermRef.current.refresh(0, xtermRef.current.rows - 1);
      }
    }
  }, [terminalOptions]);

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

      {/* XTerm Terminal */}
      <div className="flex-1 relative">
        {typeof window !== 'undefined' && (
          <XTerm
            options={terminalOptions}
            listeners={{
              onReady: handleTerminalReady
            }}
            className="w-full h-full"
          />
        )}

        {/* Keyboard shortcuts hint */}
        {isReady && (
          <div className="absolute bottom-2 right-2 text-xs opacity-50 pointer-events-none" style={{
            color: theme === 'dark' ? '#666666' : '#999999'
          }}>
            Ctrl+C: Interrupt • Ctrl+Z: Suspend • Ctrl+D: EOF
          </div>
        )}
      </div>
    </div>
  );
}