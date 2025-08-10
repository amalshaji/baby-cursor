"use client";

import { WebContainer } from '@webcontainer/api';
import { useState, useEffect, useRef } from 'react';

interface FileSystemEntry {
  name: string;
  type: 'file' | 'directory';
  size?: number;
  modified?: Date;
}

interface UseWebContainerReturn {
  webcontainer: WebContainer | null;
  isReady: boolean;
  error: string | null;
  serverUrl: string | null;
  serverReadyCount: number; // increments each time a server becomes ready
  terminal: {
    input: WritableStreamDefaultWriter<string> | null;
    output: string;
  };
  clearTerminalOutput: () => void;
  resetFileSystem: () => Promise<void>;
  writeFilesBulk: (files: { path: string; content: string }[]) => Promise<void>;
  replaceFileSystemWith: (files: { path: string; content: string }[]) => Promise<void>;
  runCommandAndWait: (command: string, options?: { onChunk?: (data: string) => void }) => Promise<number>;
  runCommandsSequentially: (
    commands: string[],
    options?: {
      onStepStart?: (index: number, cmd: string) => void;
      onStepComplete?: (index: number, cmd: string, exitCode: number) => void;
      onChunk?: (data: string) => void;
    }
  ) => Promise<{ exitCode: number; failedIndex: number | null }>;
  executeCommand: (command: string) => Promise<void>;
  sendInput: (input: string) => Promise<void>;
  sendControlKey: (key: 'C' | 'Z' | 'D') => Promise<void>;
  setOutputCallback: (callback: (data: string) => void) => void;
  writeFile: (path: string, content: string) => Promise<void>;
  readFile: (path: string) => Promise<string>;
  listDirectory: (path?: string) => Promise<FileSystemEntry[]>;
  deleteFile: (path: string) => Promise<void>;
  createDirectory: (path: string) => Promise<void>;
  watchFileSystem: (listener: (event: 'rename' | 'change', filename: string) => void) => () => void;
  installDependencies: () => Promise<void>;
}

// Global singleton instance
let globalWebContainer: WebContainer | null = null;
let globalTerminalInput: WritableStreamDefaultWriter<string> | null = null;
let globalTerminalOutput: string = '';
let globalIsReady: boolean = false;
let globalError: string | null = null;
let globalServerUrl: string | null = null;
let globalServerReadyCount = 0;
// Removed unused globalCurrentProcess variable
let globalOutputCallback: ((data: string) => void) | null = null;
type FsEventListener = (event: 'rename' | 'change', filename: string) => void;
let globalFileSystemCallback: FsEventListener | null = null;
let globalFsWatcher: { close(): void } | null = null;
let isBooting = false;
let bootPromise: Promise<WebContainer> | null = null;

// State listeners for synchronization across instances
const listeners: Set<() => void> = new Set();

function notifyListeners() {
  listeners.forEach(listener => listener());
}

export function useWebContainer(): UseWebContainerReturn {
  const [, forceUpdate] = useState({});
  const terminalInputRef = useRef<WritableStreamDefaultWriter<string> | null>(globalTerminalInput);

  // Subscribe to global state changes
  useEffect(() => {
    const updateState = () => {
      terminalInputRef.current = globalTerminalInput;
      forceUpdate({}); // Force re-render to reflect global state changes
    };

    listeners.add(updateState);
    return () => {
      listeners.delete(updateState);
    };
  }, []);

  // Initialize WebContainer
  useEffect(() => {
    async function initWebContainer() {
      try {
        // Check if the browser supports WebContainers
        if (typeof window === 'undefined') {
          throw new Error('WebContainer can only run in the browser');
        }

        // Check for required browser features
        if (!window.SharedArrayBuffer) {
          throw new Error('SharedArrayBuffer is not available. This browser may not support WebContainers.');
        }

        if (!window.crossOriginIsolated) {
          throw new Error('Cross-origin isolation is required. Please restart the server and try again.');
        }

        console.log('Browser environment check passed');
        console.log('Cross-origin isolated:', window.crossOriginIsolated);
        console.log('SharedArrayBuffer available:', !!window.SharedArrayBuffer);

        // Use singleton pattern to prevent multiple instances
        if (globalWebContainer && globalIsReady) {
          console.log('Using existing WebContainer instance');
          return; // State is already synchronized via listeners
        }

        // If already booting, wait for the existing boot process
        if (isBooting && bootPromise) {
          console.log('WebContainer is already booting, waiting...');
          await bootPromise;
          return; // State will be updated via listeners
        }

        // Start booting process
        isBooting = true;
        console.log('Initializing WebContainer...');

        bootPromise = WebContainer.boot();
        const wc = await bootPromise;

        globalWebContainer = wc;
        globalIsReady = true;
        globalError = null;
        isBooting = false;

        console.log('WebContainer initialized successfully');

        // Listen for server-ready events and store the URL
        wc.on('server-ready', (port, url) => {
          console.log(`🚀 Server ready on port ${port}: ${url}`);
          globalServerUrl = url;
          globalServerReadyCount += 1;
          notifyListeners();
        });

        // Set up terminal with bash-like shell
        const shellProcess = await wc.spawn('jsh', [], {
          terminal: {
            cols: 80,
            rows: 24
          }
        });

        // Track shell process (removed unused globalCurrentProcess)
        const input = shellProcess.input.getWriter();
        globalTerminalInput = input;

        // Handle terminal output
        shellProcess.output.pipeTo(new WritableStream({
          write(data) {
            globalTerminalOutput += data;
            // Send to XTerm if callback is set
            if (globalOutputCallback) {
              globalOutputCallback(data);
            }
            notifyListeners();
          }
        }));

        // Create initial package.json
        await wc.fs.writeFile('/package.json', JSON.stringify({
          name: 'webcontainer-app',
          version: '1.0.0',
          description: 'WebContainer environment',
          main: 'index.js',
          scripts: {
            start: 'node index.js',
            dev: 'node index.js'
          },
          dependencies: {}
        }, null, 2));

        // Notify all listeners that WebContainer is ready
        notifyListeners();

      } catch (err) {
        console.error('Failed to initialize WebContainer:', err);
        isBooting = false;
        bootPromise = null;
        globalError = err instanceof Error ? err.message : 'Failed to initialize WebContainer';
        globalIsReady = false;
        notifyListeners();
      }
    }

    // Check if WebContainer is supported
    if (typeof window !== 'undefined') {
      initWebContainer();
    }

    return () => {
      // Don't close the terminal input here as it's shared across instances
    };
  }, []);

  const executeCommand = async (command: string): Promise<void> => {
    if (!globalWebContainer || !globalTerminalInput || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      await globalTerminalInput.write(`${command}\n`);
    } catch (err) {
      console.error('Failed to execute command:', err);
      throw err;
    }
  };

  const runCommandAndWait = async (command: string, options?: { onChunk?: (data: string) => void }): Promise<number> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    // Echo the command to the terminal output for visibility
    globalTerminalOutput += `\n$ ${command}\n`;
    notifyListeners();

    // Use a shell to support operators like &&, |, redirects, envs, etc.
    const proc = await globalWebContainer.spawn('jsh', ['-lc', command]);

    proc.output.pipeTo(new WritableStream({
      write(data) {
        globalTerminalOutput += data;
        if (options?.onChunk) options.onChunk(data);
        notifyListeners();
      }
    }));

    // Check if this is likely a long-running server command
    const serverKeywords = ['dev', 'start', 'serve', 'server', 'watch', 'run dev', 'run start'];
    const isServerCommand = serverKeywords.some(keyword =>
      command.toLowerCase().includes(keyword)
    );

    if (isServerCommand) {
      // For server commands, wait for a reasonable time or until the process exits
      const serverTimeout = 10000; // 10 seconds
      const timeoutPromise = new Promise<number>((resolve) => {
        setTimeout(() => {
          resolve(0); // Consider it successful if no errors in 10 seconds
        }, serverTimeout);
      });

      const code = await Promise.race([proc.exit, timeoutPromise]);
      return code;
    } else {
      // For non-server commands, wait for completion as normal
      const code = await proc.exit;
      // Light prompt separator
      globalTerminalOutput += `$ `;
      notifyListeners();
      return code;
    }
  };

  const runCommandsSequentially = async (
    commands: string[],
    options?: { onStepStart?: (index: number, cmd: string) => void; onStepComplete?: (index: number, cmd: string, exitCode: number) => void; onChunk?: (data: string) => void }
  ): Promise<{ exitCode: number; failedIndex: number | null }> => {
    let exitCode = 0;
    for (let i = 0; i < commands.length; i++) {
      const cmd = commands[i];
      options?.onStepStart?.(i, cmd);
      exitCode = await runCommandAndWait(cmd, { onChunk: options?.onChunk });
      options?.onStepComplete?.(i, cmd, exitCode);
      if (exitCode !== 0) {
        return { exitCode, failedIndex: i };
      }
    }
    return { exitCode: 0, failedIndex: null };
  };

  const sendInput = async (input: string): Promise<void> => {
    if (!globalWebContainer || !globalTerminalInput || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      await globalTerminalInput.write(input);
    } catch (err) {
      console.error('Failed to send input:', err);
      throw err;
    }
  };

  const sendControlKey = async (key: 'C' | 'Z' | 'D'): Promise<void> => {
    if (!globalWebContainer || !globalTerminalInput || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      let controlCode: string;
      switch (key) {
        case 'C': // Ctrl+C (SIGINT)
          controlCode = '\x03';
          break;
        case 'Z': // Ctrl+Z (SIGTSTP)
          controlCode = '\x1a';
          break;
        case 'D': // Ctrl+D (EOF)
          controlCode = '\x04';
          break;
        default:
          throw new Error(`Unsupported control key: ${key}`);
      }
      await globalTerminalInput.write(controlCode);
    } catch (err) {
      console.error('Failed to send control key:', err);
      throw err;
    }
  };

  const setOutputCallback = (callback: (data: string) => void) => {
    globalOutputCallback = callback;
  };

  const clearTerminalOutput = () => {
    globalTerminalOutput = '';
    notifyListeners();
  };

  const writeFile = async (path: string, content: string): Promise<void> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      await globalWebContainer.fs.writeFile(path, content);

      // Optimistic notify filesystem watchers after successful write
      if (globalFileSystemCallback) {
        try {
          globalFileSystemCallback('change', path);
        } catch (err) {
          console.warn('Failed to notify filesystem watcher:', err);
        }
      }
    } catch (err) {
      console.error('Failed to write file:', err);
      throw err;
    }
  };

  const readFile = async (path: string): Promise<string> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      return await globalWebContainer.fs.readFile(path, 'utf-8');
    } catch (err) {
      console.error('Failed to read file:', err);
      throw err;
    }
  };

  const ensureDirForPath = async (path: string) => {
    const parts = path.split('/');
    if (parts.length <= 2) return;
    const dirPath = parts.slice(0, -1).join('/');
    try {
      await globalWebContainer!.fs.mkdir(dirPath, { recursive: true });
    } catch {
      // ignore
    }
  };

  const writeFilesBulk = async (files: { path: string; content: string }[]): Promise<void> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }
    for (const f of files) {
      await ensureDirForPath(f.path);
      await globalWebContainer.fs.writeFile(f.path, f.content);
    }
    if (globalFileSystemCallback) {
      for (const f of files) {
        try { globalFileSystemCallback('change', f.path); } catch { }
      }
    }
  };

  const resetFileSystem = async (): Promise<void> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }
    try {
      const entries = await globalWebContainer.fs.readdir('/', { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = `/${entry.name}`;
        await globalWebContainer.fs.rm(fullPath, { recursive: true });
      }
    } catch (err) {
      console.error('Failed to reset filesystem:', err);
      throw err;
    }
  };

  const replaceFileSystemWith = async (files: { path: string; content: string }[]): Promise<void> => {
    await resetFileSystem();
    await writeFilesBulk(files);
  };

  const listDirectory = async (path: string = '/'): Promise<FileSystemEntry[]> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      const entries = await globalWebContainer.fs.readdir(path, { withFileTypes: true });
      const fileEntries: FileSystemEntry[] = [];

      for (const entry of entries) {
        // Skip entries that don't have proper name or type methods
        try {
          const name = entry.name;
          const isFile = entry.isFile();
          const isDirectory = entry.isDirectory();

          // Only add entries that are clearly files or directories
          if (name && (isFile || isDirectory)) {
            fileEntries.push({
              name: name,
              type: isFile ? 'file' : 'directory',
              size: undefined, // Not available in WebContainer API
              modified: undefined // Not available in WebContainer API
            });
          }
        } catch (entryErr) {
          // Skip problematic entries that can't be processed
          console.debug('Skipping problematic directory entry:', entryErr);
          continue;
        }
      }

      return fileEntries.filter(entry => {
        if (!entry.name || entry.name.length === 0) return false;
        // Always include directories so they can appear in the sidebar, even if blacklisted
        if (entry.type === 'directory') return true;
        // For files, filter out hidden/system and temp files
        if (entry.name.startsWith('.')) return false;
        if (['__pycache__', '.git'].includes(entry.name)) return false;
        if (entry.name.endsWith('.tmp') || entry.name.endsWith('.temp')) return false;
        return true;
      });
    } catch (err) {
      console.error('Failed to list directory:', err);
      throw err;
    }
  };

  const deleteFile = async (path: string): Promise<void> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      // Use rm with recursive option to remove files or directories
      await globalWebContainer.fs.rm(path, { recursive: true });

      // Notify filesystem watchers
      if (globalFileSystemCallback) {
        globalFileSystemCallback('rename', path);
      }
    } catch (error) {
      console.error('Failed to delete file:', error);
      throw new Error(`Could not delete ${path}: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  };

  const createDirectory = async (path: string): Promise<void> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      await globalWebContainer.fs.mkdir(path, { recursive: true });

      // Notify filesystem watchers
      if (globalFileSystemCallback) {
        globalFileSystemCallback('change', path);
      }
    } catch (err) {
      console.error('Failed to create directory:', err);
      throw err;
    }
  };

  const watchFileSystem = (listener: FsEventListener) => {
    globalFileSystemCallback = listener;
    if (!globalWebContainer || !globalIsReady) {
      return () => {
        // no-op unsubscribe when not ready
      };
    }
    // Close any existing watcher to avoid duplicates
    try {
      if (globalFsWatcher) {
        globalFsWatcher.close();
      }
    } catch {
      // ignore
    }

    try {
      // Recursive watch from root
      globalFsWatcher = globalWebContainer.fs.watch('/', { recursive: true }, (event, filename) => {
        const name = typeof filename === 'string'
          ? filename
          : new TextDecoder('utf8').decode(filename as unknown as Uint8Array);
        if (globalFileSystemCallback) {
          globalFileSystemCallback(event, name);
        }
      });
    } catch (err) {
      console.error('Failed to start WebContainer fs.watch:', err);
    }

    return () => {
      try {
        if (globalFsWatcher) {
          globalFsWatcher.close();
          globalFsWatcher = null;
        }
      } catch {
        // ignore
      }
      if (globalFileSystemCallback === listener) {
        globalFileSystemCallback = null;
      }
    };
  };

  const installDependencies = async (): Promise<void> => {
    if (!globalWebContainer || !globalIsReady) {
      throw new Error('WebContainer not ready');
    }

    try {
      globalTerminalOutput += '\n📦 Installing dependencies...\n';
      notifyListeners();

      const installProcess = await globalWebContainer.spawn('pnpm', ['install']);

      installProcess.output.pipeTo(new WritableStream({
        write(data) {
          globalTerminalOutput += data;
          notifyListeners();
        }
      }));

      const exitCode = await installProcess.exit;
      if (exitCode !== 0) {
        throw new Error(`pnpm install failed with exit code ${exitCode}`);
      }
    } catch (err) {
      console.error('Failed to install dependencies:', err);
      throw err;
    }
  };

  return {
    webcontainer: globalWebContainer,
    isReady: globalIsReady,
    error: globalError,
    serverUrl: globalServerUrl,
    serverReadyCount: globalServerReadyCount,
    terminal: {
      input: globalTerminalInput,
      output: globalTerminalOutput
    },
    clearTerminalOutput,
    resetFileSystem,
    writeFilesBulk,
    replaceFileSystemWith,
    runCommandAndWait,
    runCommandsSequentially,
    executeCommand,
    sendInput,
    sendControlKey,
    setOutputCallback,
    writeFile,
    readFile,
    listDirectory,
    deleteFile,
    createDirectory,
    watchFileSystem,
    installDependencies
  };
}