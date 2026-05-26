"use client";

import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import { Reasoning } from "@/components/ai-elements/reasoning";
import { Tool, ToolOutput } from "@/components/ai-elements/tool";
import {
  WebPreview,
  WebPreviewBody,
  WebPreviewConsole,
  WebPreviewNavigation,
  WebPreviewNavigationButton,
  WebPreviewUrl,
} from "@/components/ai-elements/web-preview";
// dialogs moved into components/dialogs

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import * as Mention from "@diceui/mention";
import {
  ArrowDownToLine,
  Eye,
  FileCode2,
  FileJson,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderPlus,
  Github,
  LoaderCircle,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeft,
  PanelLeftClose,
  RotateCw,
  SendHorizontal,
  Square,
  TerminalIcon,
  Undo2,
} from "lucide-react";
import Image from "next/image";
import { useVirtualizer } from "@tanstack/react-virtual";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { toast } from "sonner";

import CodeEditor, { type CodeEditorRef } from "./components/CodeEditor";
import FolderTree from "./components/FolderTree";
import TerminalPane from "./components/TerminalPane";
import ThemeSwitcher from "./components/ThemeSwitcher";
import WaveformVisualizer from "./components/WaveformVisualizer";
import ConfirmDialog, {
  type ConfirmState,
} from "./components/dialogs/ConfirmDialog";
import ErrorDialog, { type ErrorState } from "./components/dialogs/ErrorDialog";
import ProjectsDialog from "./components/dialogs/ProjectsDialog";
import { useTheme } from "./contexts/ThemeContext";
import { useAIGeneration } from "./hooks/useAIGeneration";
import { useChatActivityStore } from "./hooks/useChatActivityStore";
import { useChatHistoryStore } from "./hooks/useChatHistoryStore";
import { useKeyboardRecording } from "./hooks/useKeyboardRecording";
import { useProjects } from "./hooks/useProjects";

import { useSpeechRecording } from "./hooks/useSpeechRecording";
import { useWebContainer } from "./hooks/useWebContainer";
import { applyHunkAction } from "./lib/diff-ops";
import {
  calculateDiffCounts,
  getLanguageFromFileName,
} from "./lib/editor-utils";
import { filterOutIgnoredPaths, isIgnoredPath } from "./lib/path-filters";
import { scratchTemplateFiles } from "./lib/project-templates";
import type {
  AgentActivity,
  File,
  FileEditActivity,
  FileUpdate,
  FolderTreeItem,
  SuggestedCommand,
} from "./types";
import type { ChatActivityMessage } from "./hooks/useChatActivityStore";
// Structured outputs now; no need to parse markdown sections
import { stripAnsi } from "./lib/ansi";
import { getVisibleChatMessages } from "./lib/chat-performance";
import { markFileDeleted, truncateMessagesAfter } from "./lib/projects-db";
import { getToolDisplayName } from "./lib/tool-display";

// moved to ./lib/editor-utils

// ActivityPill moved to ./components/ActivityPill

const FILE_EXPLORER_MIN_WIDTH = 280;
const FILE_EXPLORER_DEFAULT_WIDTH = 300;
const GENERATION_HARD_TIMEOUT_MS = 180_000;

export default function Home() {
  const { theme } = useTheme();
  const [files, setFiles] = useState<File[]>([
    {
      id: "1",
      name: "calculator.js",
      content: `// Simple Calculator
function calculate(a, b, operation) {
  switch (operation) {
    case 'add': return a + b;
    case 'subtract': return a - b;
    case 'multiply': return a * b;
    case 'divide': return b !== 0 ? a / b : 'Error: Division by zero';
    default: return 'Error: Invalid operation';
  }
}

// Usage examples
console.log('Calculator Results:');
console.log('10 + 5 =', calculate(10, 5, 'add'));
console.log('10 - 5 =', calculate(10, 5, 'subtract'));
console.log('10 * 5 =', calculate(10, 5, 'multiply'));
console.log('10 / 5 =', calculate(10, 5, 'divide'));
console.log('10 / 0 =', calculate(10, 0, 'divide'));`,
      language: "javascript",
      isActive: true,
      timestamp: new Date(),
      path: "/calculator.js",
      lastAcceptedContent: `// Simple Calculator
function calculate(a, b, operation) {
  switch (operation) {
    case 'add': return a + b;
    case 'subtract': return a - b;
    case 'multiply': return a * b;
    case 'divide': return b !== 0 ? a / b : 'Error: Division by zero';
    default: return 'Error: Invalid operation';
  }
}

// Usage examples
console.log('Calculator Results:');
console.log('10 + 5 =', calculate(10, 5, 'add'));
console.log('10 - 5 =', calculate(10, 5, 'subtract'));
console.log('10 * 5 =', calculate(10, 5, 'multiply'));
console.log('10 / 5 =', calculate(10, 5, 'divide'));
console.log('10 / 0 =', calculate(10, 0, 'divide'));`,
    },
  ]);
  const [folderTree, setFolderTree] = useState<FolderTreeItem[]>([]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set()
  );
  const [discoveredDirectories, setDiscoveredDirectories] = useState<
    Set<string>
  >(new Set());
  const [leftSidebarWidth, setLeftSidebarWidth] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("baby-cursor-left-sidebar-width");
      const savedWidth = saved
        ? parseInt(saved, 10)
        : FILE_EXPLORER_DEFAULT_WIDTH;
      return Math.max(FILE_EXPLORER_MIN_WIDTH, savedWidth);
    }
    return FILE_EXPLORER_DEFAULT_WIDTH;
  });
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("baby-cursor-sidebar-width");
      if (saved) return parseInt(saved, 10);
      // Derive a sane default based on viewport width: ~28% clamped between 320 and 480px
      const vw = Math.round(window.innerWidth * 0.28);
      const minDefault = 340;
      const maxDefault = 460;
      return Math.max(minDefault, Math.min(maxDefault, vw));
    }
    return 360;
  });
  const [isResizing, setIsResizing] = useState(false);
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [terminalHeight, setTerminalHeight] = useState(200);
  const [isResizingTerminal, setIsResizingTerminal] = useState(false);
  const [responseType, setResponseType] = useState<string>("explanation");
  // Pending edits per-file (allows multi-file pending diffs that persist across navigation)
  const [pendingFileEdits, setPendingFileEdits] = useState<
    Array<{
      path: string;
      pendingCode?: string | null;
      pendingInlineCode?: string | null;
      diffBase?: string | null;
      pendingBatchId?: string | null;
      prevExisted?: boolean;
      hunkCount?: number;
    }>
  >([]);

  // Helpers for per-file pending edits
  const getPendingForPath = useCallback(
    (path?: string | null) =>
      path ? pendingFileEdits.find((p) => p.path === path) : undefined,
    [pendingFileEdits]
  );

  const setPendingForPath = (
    path: string,
    patch: {
      pendingCode?: string | null;
      pendingInlineCode?: string | null;
      diffBase?: string | null;
      pendingBatchId?: string | null;
      prevExisted?: boolean;
      hunkCount?: number;
    }
  ) => {
    setPendingFileEdits((prev) => {
      const existing = prev.find((p) => p.path === path);
      if (existing) {
        return prev.map((p) => (p.path === path ? { ...p, ...patch } : p));
      }
      return [...prev, { path, ...patch }];
    });
  };

  const clearPendingForPath = (path?: string | null) => {
    if (!path) return;
    setPendingFileEdits((prev) => prev.filter((p) => p.path !== path));
  };
  // Multi-file pending updates and batch id for grouping LLM updates
  const [pendingFileUpdates, setPendingFileUpdates] = useState<FileUpdate[]>(
    []
  );
  const [pendingFileUpdatesBatchId, setPendingFileUpdatesBatchId] = useState<
    string | null
  >(null);
  // UI: show/hide left file explorer pane
  const [showFileExplorer, setShowFileExplorer] = useState(true);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = window.matchMedia("(max-width: 900px)");
    const collapseForNarrowViewport = () => {
      if (query.matches) {
        setShowFileExplorer(false);
      }
    };
    collapseForNarrowViewport();
    query.addEventListener("change", collapseForNarrowViewport);
    return () =>
      query.removeEventListener("change", collapseForNarrowViewport);
  }, []);
  const selectedModel = "gpt-oss-120b";
  const [instruction, setInstruction] = useState("");
  const instructionUpdateTimeout = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  // Key to force Mention component reset
  const [mentionResetKey, setMentionResetKey] = useState(0);
  const [suggestedCommands, setSuggestedCommands] = useState<
    SuggestedCommand[]
  >([]);
  const [canShowCommands, setCanShowCommands] = useState<boolean>(false);
  const [isExecutingCommands, setIsExecutingCommands] = useState(false);
  const [shouldRunCommandsWhenReady, setShouldRunCommandsWhenReady] =
    useState(false);
  const [pendingSummary, setPendingSummary] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [projectGuard, setProjectGuard] = useState<
    "checking" | "valid" | "missing"
  >("checking");
  const [isAIGenerating, setIsAIGenerating] = useState(false);
  const activeGenerationAbortRef = useRef<AbortController | null>(null);
  const activeGenerationRunRef = useRef(0);
  const generationHardTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const [commandStatuses, setCommandStatuses] = useState<
    ("pending" | "running" | "done" | "error")[]
  >([]);
  const [queuedSingleCommandIndex, setQueuedSingleCommandIndex] = useState<
    number | null
  >(null);

  // Gate chat persistence during project switches to avoid cross-project writes
  const chatPersistProjectGateRef = React.useRef<string | null>(null);
  // Persist chatHistory in IndexedDB messages store
  const [confirmDialog, setConfirmDialog] = useState<ConfirmState>(null);
  const [errorDialog, setErrorDialog] = useState<ErrorState>(null);

  const openConfirm = (
    title: string,
    description: string,
    onConfirm: () => void
  ) => {
    let handled = false;
    const once = () => {
      if (handled) return;
      handled = true;
      try {
        onConfirm();
      } finally {
        setConfirmDialog(null);
      }
    };
    setConfirmDialog({ open: true, title, description, onConfirm: once });
  };

  const displayPath = useCallback(
    (path?: string | null) =>
      path && path.startsWith("/") ? path.slice(1) : path || "",
    []
  );

  const mentionData = useMemo<
    Array<{
      id: string;
      mentionValue: string;
      fileName: string;
      parentPath: string;
      language: string;
    }>
  >(() => {
    const byPath = new Map<
      string,
      {
        id: string;
        mentionValue: string;
        fileName: string;
        parentPath: string;
        language: string;
      }
    >();
    for (const f of files) {
      const mentionValue = displayPath(f.path);
      const slash = mentionValue.lastIndexOf("/");
      const fileName = slash >= 0 ? mentionValue.slice(slash + 1) : mentionValue;
      const parentPath = slash >= 0 ? mentionValue.slice(0, slash) : "";
      byPath.set(f.path, {
        id: f.path,
        mentionValue,
        fileName,
        parentPath: parentPath || "root",
        language: f.language || getLanguageFromFileName(f.name),
      });
    }
    return Array.from(byPath.values()).sort((a, b) => {
      const byName = a.fileName.localeCompare(b.fileName);
      if (byName !== 0) return byName;
      return a.mentionValue.localeCompare(b.mentionValue);
    });
  }, [files, displayPath]);

  const [hasUsedInstructions, setHasUsedInstructions] = useState(false);
  const [activeSidebarTab, setActiveSidebarTab] = useState<
    "assistant" | "preview"
  >("assistant");
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const listOuterRef = useRef<HTMLDivElement>(null);
  const composerWrapRef = useRef<HTMLDivElement>(null);
  const didInitialChatScrollRef = useRef(false);
  const [chatBottomInset, setChatBottomInset] = useState(64);
  const [isChatAtEnd, setIsChatAtEnd] = useState(true);

  useEffect(() => {
    const composer = composerWrapRef.current;
    if (!composer) return;

    const updateBottomInset = () => {
      const nextHeight = Math.ceil(composer.getBoundingClientRect().height);
      setChatBottomInset(
        Math.max(56, Math.min(96, Math.round(nextHeight * 0.55)))
      );
    };

    const observer = new ResizeObserver(updateBottomInset);
    observer.observe(composer);
    updateBottomInset();

    return () => observer.disconnect();
  }, []);

  const instructionRef = useRef<HTMLTextAreaElement>(null);
  const leftSidebarRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const resizeRef = useRef<HTMLDivElement>(null);
  const terminalResizeRef = useRef<HTMLDivElement>(null);
  const codeEditorRef = useRef<CodeEditorRef | null>(null);

  // WebContainer integration
  const {
    webcontainer,
    isReady,
    error,
    serverUrl,
    serverReadyCount,
    terminal,
    sendInput,
    sendControlKey,
    runCommandsSequentially,
    runCommandAndWait,
    writeFile,
    readFile,
    listDirectory,
    createDirectory,
    watchFileSystem,
    clearTerminalOutput,
    replaceFileSystemWith,
  } = useWebContainer();

  // AI generation integration
  const { generate: aiGenerate } = useAIGeneration();
  const {
    addMessage: addChatHistoryMessage,
    setMessages: setChatHistoryMessages,
  } = useChatHistoryStore();
  const {
    messages: activityMessages,
    addMessage: addActivityMessage,
    clearMessages: clearActivityMessages,
    loadFromDatabase: loadActivityFromDatabase,
    saveToDatabase: saveActivityToDatabase,
  } = useChatActivityStore();

  const clearGenerationHardTimeout = useCallback(() => {
    if (generationHardTimeoutRef.current) {
      clearTimeout(generationHardTimeoutRef.current);
      generationHardTimeoutRef.current = null;
    }
  }, []);

  const addGenerationStatusMessage = useCallback(
    (content: string) => {
      const errorMessage: ChatActivityMessage = {
        id: `error-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: "assistant",
        content,
        timestamp: new Date(),
        assistantType: "error",
        error: {
          message: content,
          details: "Generation did not complete",
        },
      };
      addActivityMessage(errorMessage);
    },
    [addActivityMessage]
  );

  const stopActiveGeneration = useCallback(
    (reason: "manual" | "timeout" = "manual") => {
      const controller = activeGenerationAbortRef.current;
      if (controller && !controller.signal.aborted) {
        controller.abort(
          reason === "timeout"
            ? new Error("Generation took too long and was stopped.")
            : new Error("Generation stopped.")
        );
      }

      activeGenerationRunRef.current += 1;
      activeGenerationAbortRef.current = null;
      clearGenerationHardTimeout();
      setIsAIGenerating(false);
      addGenerationStatusMessage(
        reason === "timeout"
          ? "Generation took too long, so I stopped this run. Please try again."
          : "Generation stopped."
      );
    },
    [addGenerationStatusMessage, clearGenerationHardTimeout]
  );

  useEffect(() => {
    return () => {
      activeGenerationAbortRef.current?.abort(new Error("Generation stopped."));
      clearGenerationHardTimeout();
    };
  }, [clearGenerationHardTimeout]);

  // Helper function to show pending summary
  const showPendingSummary = useCallback(() => {
    if (pendingSummary) {
      const summaryMessage = {
        id: `summary-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: "assistant" as const,
        content: pendingSummary,
        timestamp: new Date(),
        assistantType: "summary" as const,
        activityType: "summary" as const,
      };
      addActivityMessage(summaryMessage);
      setPendingSummary(null);
    }
  }, [pendingSummary, addActivityMessage]);

  // Log activity store messages on change (throttled for performance)
  useEffect(() => {
    console.log(
      "Activity store messages changed:",
      activityMessages.length,
      "messages"
    );
  }, [activityMessages.length]);

  // Memoize expensive message filtering computation
  const filteredMessages = useMemo(() => {
    return getVisibleChatMessages(activityMessages);
  }, [activityMessages]);
  const chatVirtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: filteredMessages.length,
    getScrollElement: () => listOuterRef.current,
    estimateSize: (index) =>
      filteredMessages[index]?.type === "user" ? 82 : 58,
    getItemKey: (index) => filteredMessages[index]?.id ?? index,
    anchorTo: "end",
    followOnAppend: isAIGenerating ? true : "smooth",
    scrollEndThreshold: 88,
    overscan: 8,
    paddingEnd: chatBottomInset,
    useAnimationFrameWithResizeObserver: true,
    onChange: (instance) => {
      const nextIsAtEnd = instance.isAtEnd(88);
      setIsChatAtEnd((current) =>
        current === nextIsAtEnd ? current : nextIsAtEnd
      );
    },
  });
  const virtualMessages = chatVirtualizer.getVirtualItems();
  const scrollChatToEnd = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      chatVirtualizer.scrollToEnd({ behavior });
      setIsChatAtEnd(true);
    },
    [chatVirtualizer]
  );

  // Project routing & state
  const {
    projectId,
    loadProjectFiles,
    saveFile,
    deleteFileInProject,
    getProjectById,
  } = useProjects();
  const [activeProjectMeta, setActiveProjectMeta] = useState<{
    name: string;
    description?: string;
  } | null>(null);
  const [projectsDialogOpen, setProjectsDialogOpen] = useState(false);

  // Utility function to build folder tree from files and discovered directories
  const buildFolderTree = (
    fileList: File[],
    directories: Set<string>
  ): FolderTreeItem[] => {
    const tree: FolderTreeItem[] = [];
    const pathMap = new Map<string, FolderTreeItem>();

    // First, create folder structure from discovered directories
    directories.forEach((dirPath) => {
      const pathParts = dirPath.split("/").filter((part) => part !== "");
      let currentPath = "";
      let currentLevel = tree;

      pathParts.forEach((part) => {
        currentPath = currentPath ? `${currentPath}/${part}` : `/${part}`;

        let existingItem = pathMap.get(currentPath);

        if (!existingItem) {
          const newItem: FolderTreeItem = {
            name: part,
            path: currentPath,
            type: "folder",
            isExpanded: expandedFolders.has(currentPath),
            children: [],
            file: undefined,
          };

          pathMap.set(currentPath, newItem);
          currentLevel.push(newItem);
          existingItem = newItem;
        }

        currentLevel = existingItem.children!;
      });
    });

    // Then, add files to the tree structure
    fileList.forEach((file) => {
      const pathParts = file.path.split("/").filter((part) => part !== "");
      let currentPath = "";
      let currentLevel = tree;

      pathParts.forEach((part, index) => {
        currentPath = currentPath ? `${currentPath}/${part}` : `/${part}`;
        const isFile = index === pathParts.length - 1;

        let existingItem = pathMap.get(currentPath);

        if (!existingItem) {
          const newItem: FolderTreeItem = {
            name: part,
            path: currentPath,
            type: isFile ? "file" : "folder",
            isExpanded: expandedFolders.has(currentPath),
            children: isFile ? undefined : [],
            file: isFile ? file : undefined,
          };

          pathMap.set(currentPath, newItem);
          currentLevel.push(newItem);
          existingItem = newItem;
        } else if (isFile) {
          existingItem.file = file;
        }

        if (!isFile) {
          currentLevel = existingItem.children!;
        }
      });
    });

    return tree.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === "folder" ? -1 : 1; // Folders first
      }
      return a.name.localeCompare(b.name);
    });
  };

  // Update folder tree whenever files or directories change and broadcast to layout sidebar
  React.useEffect(() => {
    const tree = buildFolderTree(files, discoveredDirectories);
    setFolderTree(tree);
    try {
      window.dispatchEvent(
        new CustomEvent("app:folder-tree", { detail: { items: tree } })
      );
      const active = files.find((f) => f.isActive);
      if (active) {
        window.dispatchEvent(
          new CustomEvent("app:active-file", { detail: { path: active.path } })
        );
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, discoveredDirectories, expandedFolders]);

  // Listen for sidebar actions (selection and file ops)
  React.useEffect(() => {
    const handleSelectFile = (e: Event) => {
      const ce = e as CustomEvent<{ path?: string }>;
      const path = ce.detail?.path;
      if (!path) return;
      const file = filesRef.current.find((f) => f.path === path);
      if (file) selectFile(file.id);
    };
    const handleCreateFile = (e: Event) => {
      const ce = e as CustomEvent<{ folderPath?: string; name?: string }>;
      if (!ce.detail?.name) return;
      void createNewFile(ce.detail.folderPath, ce.detail.name);
    };
    const handleCreateFolder = (e: Event) => {
      const ce = e as CustomEvent<{ folderPath?: string }>;
      const target = ce.detail?.folderPath;
      if (!target) return;
      (async () => {
        const normalized = target.startsWith("/") ? target : `/${target}`;
        try {
          if (webcontainer && isReady) {
            await createDirectory(normalized);
          }
          setExpandedFolders((prev) => new Set([...prev, normalized]));
        } catch {}
      })();
    };
    const handleDeleteFile = (e: Event) => {
      const ce = e as CustomEvent<{ path?: string }>;
      const path = ce.detail?.path;
      if (!path) return;
      const file = filesRef.current.find((f) => f.path === path);
      if (file) void deleteFile(file.id);
    };
    const handleDeleteFolder = (e: Event) => {
      const ce = e as CustomEvent<{ folderPath?: string }>;
      const folderPath = ce.detail?.folderPath;
      if (folderPath) void deleteFolder(folderPath);
    };
    window.addEventListener("app:select-file", handleSelectFile);
    window.addEventListener("app:create-file", handleCreateFile);
    window.addEventListener("app:create-folder", handleCreateFolder);
    window.addEventListener("app:delete-file", handleDeleteFile);
    window.addEventListener("app:delete-folder", handleDeleteFolder);
    return () => {
      window.removeEventListener("app:select-file", handleSelectFile);
      window.removeEventListener("app:create-file", handleCreateFile);
      window.removeEventListener("app:create-folder", handleCreateFolder);
      window.removeEventListener("app:delete-file", handleDeleteFile);
      window.removeEventListener("app:delete-folder", handleDeleteFolder);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, webcontainer]);

  // Folder management functions
  const toggleFolderExpansion = (folderPath: string) => {
    setExpandedFolders((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(folderPath)) {
        newSet.delete(folderPath);
      } else {
        newSet.add(folderPath);
      }
      return newSet;
    });
  };

  const createNewFolder = async (basePath?: string) => {
    const base =
      typeof basePath === "string" && basePath !== "/"
        ? basePath.replace(/\/$/, "")
        : "";
    const folderPath = prompt(
      base
        ? `Enter folder name inside ${base}:`
        : "Enter folder path (e.g., 'src' or 'src/components'):"
    );
    if (!folderPath) return;
    const normalizedPath = base
      ? `${base}/${folderPath.replace(/^\/+/, "")}`
      : folderPath.startsWith("/")
      ? folderPath
      : `/${folderPath}`;
    openConfirm(`Create folder at ${normalizedPath}?`, "", async () => {
      try {
        if (webcontainer && isReady) {
          // Use shell via runCommandAndWait so WC owns the operation
          await runCommandAndWait(`mkdir -p ${JSON.stringify(normalizedPath)}`);
        }
        setExpandedFolders((prev) => new Set([...prev, normalizedPath]));
      } catch (err) {
        console.error("Failed to create folder:", err);
        toast.error("Failed to create folder");
      }
    });
  };

  // Helper function to check if a folder is a system/dependency folder
  const isSystemFolder = (folderName: string): boolean => {
    return [
      "node_modules",
      "dist",
      "build",
      ".next",
      ".git",
      "__pycache__",
    ].includes(folderName);
  };

  useLayoutEffect(() => {
    if (filteredMessages.length === 0) {
      didInitialChatScrollRef.current = false;
      setIsChatAtEnd(true);
      return;
    }

    if (didInitialChatScrollRef.current) return;
    chatVirtualizer.scrollToEnd({ behavior: "auto" });
    didInitialChatScrollRef.current = true;
    setIsChatAtEnd(true);
  }, [chatVirtualizer, filteredMessages.length]);

  useEffect(() => {
    didInitialChatScrollRef.current = false;
  }, [projectId]);

  // Auto-focus instructions editor after first use
  useEffect(() => {
    if (hasUsedInstructions && instructionRef.current && !isAIGenerating) {
      instructionRef.current.focus();
    }
  }, [hasUsedInstructions, isAIGenerating]);

  // Add keyboard shortcut to toggle terminal (Ctrl+` or Cmd+`)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "`" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setShowTerminal((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Handle sidebar resizing
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing || !sidebarRef.current) return;

      // Sidebar is fixed to the viewport; use the documentElement rect to compute boundaries
      const containerRect = document.documentElement.getBoundingClientRect();
      if (!containerRect) return;

      const newWidth = containerRect.right - e.clientX;
      const minWidth = 240;
      // Keep at least some space for the main editor area
      const minMainWidth = 320;
      // Ensure sidebar never exceeds container width minus the minimum main width
      const maxWidth = Math.max(minWidth, containerRect.width - minMainWidth);

      // Also ensure sidebar does not exceed viewport width - minMainWidth
      const viewportMax = Math.max(minWidth, window.innerWidth - minMainWidth);
      const finalMax = Math.min(maxWidth, viewportMax);

      setSidebarWidth(Math.max(minWidth, Math.min(finalMax, newWidth)));
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.cursor = "default";
      document.body.style.userSelect = "auto";
    };

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "ew-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  // Ensure sidebar never exceeds container on viewport resize
  useEffect(() => {
    const clampWidth = () => {
      if (!sidebarRef.current) return;
      // Sidebar is fixed; use viewport size to clamp
      const containerRect = document.documentElement.getBoundingClientRect();
      if (!containerRect) return;
      const minWidth = 240;
      const minMainWidth = 320;
      const maxWidth = Math.max(minWidth, containerRect.width - minMainWidth);
      const viewportMax = Math.max(minWidth, window.innerWidth - minMainWidth);
      const finalMax = Math.min(maxWidth, viewportMax);
      setSidebarWidth((prev) => Math.min(prev, finalMax));
    };
    clampWidth();
    window.addEventListener("resize", clampWidth);
    return () => window.removeEventListener("resize", clampWidth);
  }, []);

  const handleResizeStart = () => {
    setIsResizing(true);
  };

  // Handle left sidebar resizing
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingLeft || !leftSidebarRef.current) return;

      const containerRect =
        leftSidebarRef.current.parentElement?.getBoundingClientRect();
      if (!containerRect) return;

      const newWidth = e.clientX - containerRect.left;
      const minWidth = FILE_EXPLORER_MIN_WIDTH;
      const rightWidth = sidebarRef.current
        ? sidebarRef.current.getBoundingClientRect().width
        : 0;
      const maxWidth = Math.max(0, containerRect.width - rightWidth); // fill remaining space

      setLeftSidebarWidth(Math.max(minWidth, Math.min(maxWidth, newWidth)));
    };

    const handleMouseUp = () => {
      setIsResizingLeft(false);
      document.body.style.cursor = "default";
      document.body.style.userSelect = "auto";
    };

    if (isResizingLeft) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "ew-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizingLeft]);

  const handleLeftResizeStart = () => {
    setIsResizingLeft(true);
  };

  // Handle terminal resizing
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingTerminal) return;

      const newHeight = window.innerHeight - e.clientY;
      const minHeight = 150;
      const maxHeight = window.innerHeight * 0.6;

      setTerminalHeight(Math.max(minHeight, Math.min(maxHeight, newHeight)));
    };

    const handleMouseUp = () => {
      setIsResizingTerminal(false);
      document.body.style.cursor = "default";
      document.body.style.userSelect = "auto";
    };

    if (isResizingTerminal) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "ns-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizingTerminal]);

  const handleTerminalResizeStart = () => {
    setIsResizingTerminal(true);
  };

  // Memoize active file to prevent unnecessary re-renders
  const activeFile = useMemo(() => {
    return files.find((f) => f.isActive) || files[0];
  }, [files]);

  // Memoize dirty paths to prevent unnecessary re-renders
  const dirtyPaths = useMemo(() => {
    return new Set(pendingFileEdits.map((p) => p.path));
  }, [pendingFileEdits]);
  const activePendingEdit = useMemo(() => {
    if (!activeFile?.path) return undefined;
    return pendingFileEdits.find((pending) => pending.path === activeFile.path);
  }, [activeFile?.path, pendingFileEdits]);
  const activeLineCount = useMemo(() => {
    if (!activeFile?.content) return 0;
    return activeFile.content.split(/\r\n|\r|\n/).length;
  }, [activeFile?.content]);
  const activeHasPendingChanges =
    !!activeFile?.path && dirtyPaths.has(activeFile.path);

  // Sync state management
  const syncingFromWebContainer = useRef(false);
  const syncToWebContainerTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const userInteractionRef = useRef<number>(0);
  const filesRef = useRef<File[]>([]);
  const wcChangedPathsRef = useRef<Set<string>>(new Set());

  // Keep a ref to the latest files to avoid stale closures in intervals/timeouts
  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // Debounced sync FROM local TO WebContainer (on typing/changes)
  const syncToWebContainer = async () => {
    if (!webcontainer || !isReady) return;

    try {
      const filesToSync = [];

      for (const file of files) {
        try {
          const existingContent = await readFile(file.path);
          if (existingContent !== file.content) {
            filesToSync.push(file);
          }
        } catch {
          // File doesn't exist, needs to be created
          filesToSync.push(file);
        }
      }

      if (filesToSync.length > 0) {
        for (const file of filesToSync) {
          // Ensure directory exists before writing file
          const pathParts = file.path.split("/");
          if (pathParts.length > 2) {
            // More than just /filename
            const dirPath = pathParts.slice(0, -1).join("/");
            try {
              await createDirectory(dirPath);
            } catch (createErr) {
              // Directory might already exist, ignore error
              console.debug(
                `Directory ${dirPath} might already exist:`,
                createErr
              );
            }
          }

          await writeFile(file.path, file.content);
        }
        console.log(
          "📝 Synced to WebContainer:",
          filesToSync.map((f) => f.path)
        );
      }
    } catch (syncErr) {
      console.error("Failed to sync to WebContainer:", syncErr);
    }
  };

  // Debounced sync to WebContainer on file changes
  useEffect(() => {
    // Clear existing timeout
    if (syncToWebContainerTimeoutRef.current) {
      clearTimeout(syncToWebContainerTimeoutRef.current);
    }

    // Set up new debounced sync
    syncToWebContainerTimeoutRef.current = setTimeout(() => {
      syncToWebContainer();
    }, 500); // 500ms debounce

    return () => {
      if (syncToWebContainerTimeoutRef.current) {
        clearTimeout(syncToWebContainerTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, webcontainer, isReady]);

  // Recursive function to scan directories and build file list with paths
  const scanDirectoryRecursively = async (
    dirPath: string = "/",
    files: File[],
    existingFiles: File[],
    directories: Set<string>
  ): Promise<File[]> => {
    try {
      const entries = await listDirectory(dirPath);

      for (const entry of entries) {
        const fullPath =
          dirPath === "/" ? `/${entry.name}` : `${dirPath}/${entry.name}`;
        // Skip ignored paths early to avoid heavy scans (e.g., node_modules, .next)
        if (isIgnoredPath(fullPath)) continue;

        if (entry.type === "file") {
          try {
            const content = await readFile(fullPath);
            const language = getLanguageFromFileName(entry.name);
            const existingFile = existingFiles.find((f) => f.path === fullPath);

            if (existingFile) {
              // Update existing file only if content has changed, but preserve isActive state
              if (existingFile.content !== content) {
                files.push({
                  ...existingFile,
                  content,
                  timestamp: new Date(),
                  isActive: existingFile.isActive,
                });
              } else {
                files.push(existingFile);
              }
            } else {
              // Add new file - use full path as stable unique id; NEVER make it active during sync
              files.push({
                id: fullPath,
                name: entry.name,
                content,
                language,
                isActive: false,
                timestamp: new Date(),
                path: fullPath,
                lastAcceptedContent: content,
              });
            }
          } catch (err) {
            // Handle file read errors gracefully
            if (err instanceof Error) {
              if (
                err.message.includes("ENOENT") ||
                err.message.includes("no such file")
              ) {
                console.debug(
                  `File ${fullPath} was listed but couldn't be read (likely deleted or temporary file)`
                );
                continue;
              }
              console.warn(
                `Could not read file ${fullPath} from WebContainer:`,
                err.message
              );
            } else {
              console.warn(
                `Could not read file ${fullPath} from WebContainer:`,
                err
              );
            }
            // Try to preserve existing file if it exists
            const existingFile = existingFiles.find((f) => f.path === fullPath);
            if (existingFile) {
              files.push(existingFile);
            }
          }
        } else if (entry.type === "directory") {
          // Track discovered directories so they appear in the sidebar
          directories.add(fullPath);
          // Recursively scan subdirectories
          await scanDirectoryRecursively(
            fullPath,
            files,
            existingFiles,
            directories
          );
        }
      }
    } catch (err) {
      console.error(`Failed to scan directory ${dirPath}:`, err);
    }

    return files;
  };

  // Event-driven sync FROM WebContainer TO local (fs.watch)
  const syncFromWebContainer = async () => {
    if (!webcontainer || !isReady || syncingFromWebContainer.current) return;

    // Don't sync if user is actively interacting (typing/selecting)
    const timeSinceUserInteraction = Date.now() - userInteractionRef.current;
    if (timeSinceUserInteraction < 2000) {
      console.debug(
        `⏭️ Skipping WebContainer->local sync - user active (${timeSinceUserInteraction}ms ago)`
      );
      return;
    }

    console.log(
      `🔄 Syncing WebContainer->local, user last active: ${timeSinceUserInteraction}ms ago`
    );
    syncingFromWebContainer.current = true;
    try {
      // Use the latest files snapshot to avoid stale state
      const currentFiles = filesRef.current;
      const currentActiveFile = currentFiles.find((f) => f.isActive);
      const currentActiveFilePath = currentActiveFile?.path;

      // Recursively scan all directories
      const newFiles: File[] = [];
      const newDirectories = new Set<string>();
      await scanDirectoryRecursively(
        "/",
        newFiles,
        currentFiles,
        newDirectories
      );

      // Update discovered directories
      setDiscoveredDirectories(newDirectories);

      // Ensure active file selection is properly maintained
      const hasActiveFile = newFiles.some((f) => f.isActive);

      if (!hasActiveFile && newFiles.length > 0 && currentActiveFilePath) {
        // Try to restore previously active file if it still exists
        const previousActive = newFiles.find(
          (f) => f.path === currentActiveFilePath
        );
        if (previousActive) {
          previousActive.isActive = true;
        } else if (currentFiles.length === 0) {
          // Only make first file active if we're starting from zero files (not during normal sync)
          newFiles[0].isActive = true;
        }
      } else if (
        !hasActiveFile &&
        newFiles.length > 0 &&
        currentFiles.length === 0
      ) {
        // Only auto-select when transitioning from no files to having files
        newFiles[0].isActive = true;
      }

      // Ensure exactly one file is active (fix any edge cases)
      const activeFiles = newFiles.filter((f) => f.isActive);
      if (activeFiles.length > 1) {
        // Multiple files marked as active - keep only the first one that matches current selection
        const preferredActive = currentActiveFilePath
          ? activeFiles.find((f) => f.path === currentActiveFilePath)
          : activeFiles[0];

        newFiles.forEach((f) => {
          f.isActive = f === preferredActive;
        });
      }

      // More sophisticated change detection
      const hasChanges =
        newFiles.length !== currentFiles.length ||
        newFiles.some((newFile) => {
          const existing = currentFiles.find((f) => f.path === newFile.path);
          if (!existing) return true; // New file

          // Check for content changes
          return newFile.content !== existing.content;
        }) ||
        currentFiles.some((existingFile) => {
          // Check if any existing file was deleted
          return !newFiles.some(
            (newFile) => newFile.path === existingFile.path
          );
        });

      if (hasChanges) {
        const activeBeforeSync = currentActiveFilePath;
        const activeAfterSync = newFiles.find((f) => f.isActive)?.path;

        // Double-check that we're not changing selection unexpectedly
        if (
          activeBeforeSync &&
          activeAfterSync &&
          activeBeforeSync !== activeAfterSync
        ) {
          console.warn("⚠️ Selection changed during sync!", {
            before: activeBeforeSync,
            after: activeAfterSync,
            timeSinceUserInteraction: Date.now() - userInteractionRef.current,
          });

          // Force restore the previous selection if it was very recent
          const timeSinceUserInteraction =
            Date.now() - userInteractionRef.current;
          if (timeSinceUserInteraction < 1000) {
            const fileToRestore = newFiles.find(
              (f) => f.path === activeBeforeSync
            );
            if (fileToRestore) {
              newFiles.forEach((f) => (f.isActive = f === fileToRestore));
              console.log("🔧 Restored previous selection during sync");
            }
          }
        }

        console.log(`📥 WebContainer->local sync completed:`, {
          before: currentFiles.map((f) => ({
            path: f.path,
            size: f.content.length,
            active: f.isActive,
          })),
          after: newFiles.map((f) => ({
            path: f.path,
            size: f.content.length,
            active: f.isActive,
          })),
          activeSelection: { before: activeBeforeSync, after: activeAfterSync },
          userInteractionDelay: Date.now() - userInteractionRef.current,
        });

        setFiles(newFiles);
      }
    } catch (err) {
      console.error("Failed to sync from WebContainer:", err);
    } finally {
      syncingFromWebContainer.current = false;
    }
  };

  // Subscribe to WebContainer fs changes and debounce sync
  useEffect(() => {
    if (!webcontainer || !isReady) return;

    // Initial sync shortly after ready
    const initialTimeout = setTimeout(async () => {
      await syncFromWebContainer();
      // Reconcile DB with current WC snapshot to remove any stale files (e.g., old /index.js)
      // Safety: only delete when the parent directory actually exists in WC to avoid
      // accidental removal caused by transient write/scan issues.
      try {
        if (projectId) {
          const currentPaths = new Set(filesRef.current.map((f) => f.path));
          const dbFiles = await loadProjectFiles(projectId);
          const stale = dbFiles.filter((df) => !currentPaths.has(df.path));
          if (stale.length > 0) {
            // Build a fresh directory set from WC
            const tmpFiles: File[] = [];
            const tmpDirs = new Set<string>();
            await scanDirectoryRecursively("/", tmpFiles, [], tmpDirs);
            const toDelete = stale.filter((df) => {
              const parent = df.path.includes("/")
                ? df.path.substring(0, df.path.lastIndexOf("/")) || "/"
                : "/";
              return tmpDirs.has(parent);
            });
            if (toDelete.length > 0) {
              await Promise.all(
                toDelete.map((df) => deleteFileInProject(projectId, df.path))
              ).catch(() => undefined);
            }
          }
        }
      } catch (err) {
        console.warn("DB reconcile failed:", err);
      }
    }, 500);

    const debounceRef: { timer: NodeJS.Timeout | null } = { timer: null };
    const unsubscribe = watchFileSystem?.(async (event, filename) => {
      // Normalize to absolute path
      const absPath = filename.startsWith("/") ? filename : `/${filename}`;
      const ignored = isIgnoredPath(absPath);
      // Track for DB flush only if not ignored
      if (!ignored && projectId) {
        wcChangedPathsRef.current.add(absPath);
      }
      // Debounce bursty events
      if (debounceRef.timer) clearTimeout(debounceRef.timer);
      debounceRef.timer = setTimeout(() => {
        // Skip syncing if the user just typed to avoid flicker
        syncFromWebContainer();
        // Flush DB writes for changed paths
        (async () => {
          const paths = Array.from(wcChangedPathsRef.current);
          wcChangedPathsRef.current.clear();
          if (!projectId) return;
          for (const p of paths) {
            try {
              const content = await readFile(p);
              await saveFile(projectId, p, content);
            } catch {
              await deleteFileInProject(projectId, p);
            }
          }
        })();
      }, 300);
      // Optionally log
      console.debug(`fs.watch: ${event} ${absPath}`);
    });

    return () => {
      clearTimeout(initialTimeout);
      if (debounceRef.timer) clearTimeout(debounceRef.timer);
      if (typeof unsubscribe === "function") unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webcontainer, isReady, projectId]);

  // Auto-switch to preview tab when server becomes available (but allow manual override)
  useEffect(() => {
    if (serverUrl && activeSidebarTab === "assistant") {
      setActiveSidebarTab("preview");
    } else if (!serverUrl && activeSidebarTab === "preview") {
      setActiveSidebarTab("assistant");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverUrl]); // Remove activeSidebarTab dependency to prevent interference with manual switching

  // Auto-refresh preview iframe whenever a new server-ready event fires
  useEffect(() => {
    if (!serverUrl) return;
    const iframe = document.querySelector(
      'iframe[title="Server Preview"]'
    ) as HTMLIFrameElement | null;
    if (iframe) {
      iframe.src = iframe.src;
    }
  }, [serverReadyCount, serverUrl]);

  // On first load or when project id changes, validate and show Manage Projects when missing/invalid
  useEffect(() => {
    if (typeof window === "undefined") return;
    (async () => {
      if (!projectId) {
        setProjectsDialogOpen(true);
        setIsBootstrapping(false);
        setProjectGuard("missing");
        return;
      }
      try {
        const rec = await getProjectById(projectId);
        if (!rec) {
          toast.error("Project not found. Please select or create a project.");
          setProjectsDialogOpen(true);
          setIsBootstrapping(false);
          setProjectGuard("missing");
        } else {
          setProjectGuard("valid");
        }
      } catch {
        // If DB check fails for any reason, allow user to pick a project
        setProjectsDialogOpen(true);
        setIsBootstrapping(false);
        setProjectGuard("missing");
      }
    })();
  }, [projectId, getProjectById]);

  // Load active project metadata for display
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!projectId) {
        setActiveProjectMeta(null);
        return;
      }
      const rec = await getProjectById(projectId);
      if (!cancelled) {
        setActiveProjectMeta(
          rec ? { name: rec.name, description: rec.description } : null
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, getProjectById]);

  // Handle project switches: reset state, load DB/template into WebContainer, then start syncing
  useEffect(() => {
    if (!projectId || !webcontainer || !isReady || projectGuard !== "valid")
      return;
    let cancelled = false;
    (async () => {
      setIsBootstrapping(true);
      try {
        // Reset UI state
        setFiles([]);
        setDiscoveredDirectories(new Set());
        setPendingFileEdits([]);
        setPendingFileUpdates([]);
        setSuggestedCommands([]);

        clearTerminalOutput();

        // Load project files from DB
        const dbFiles = await loadProjectFiles(projectId);
        // Logging: show DB snapshot on load
        try {
          console.log("📦 DB snapshot on load:", {
            projectId,
            count: dbFiles.length,
            files: dbFiles
              .map((f) => ({ path: f.path, size: f.content?.length ?? 0 }))
              .slice(0, 50),
          });
        } catch {}
        // Filter ignored paths (e.g., node_modules) defensively
        const filesToWrite = filterOutIgnoredPaths(
          dbFiles
            .filter((f) => !isIgnoredPath(f.path))
            .map((f) => ({ path: f.path, content: f.content }))
        );
        // Avoid writing any file whose path is a parent of other files (e.g., '/src' vs '/src/App.tsx').
        // Additionally, coerce any folder marker files like '/src' (with empty content) into directories.
        const pathSet = new Set(filesToWrite.map((f) => f.path));
        const directoryLikePaths = new Set<string>();
        for (const p of pathSet) {
          const prefix = p.endsWith("/") ? p : p + "/";
          for (const q of pathSet) {
            if (q !== p && q.startsWith(prefix)) {
              directoryLikePaths.add(p);
              break;
            }
          }
        }
        const seedFiles =
          filesToWrite.length > 0
            ? filesToWrite.filter((f) => !directoryLikePaths.has(f.path))
            : scratchTemplateFiles;

        // Ensure directories exist for any parent folders before writing files, in case DB missed explicit folder creation
        const parentDirs = new Set<string>();
        for (const f of seedFiles) {
          const parts = f.path.split("/").slice(0, -1);
          let cur = "";
          for (const part of parts) {
            if (!part) continue;
            cur = cur ? `${cur}/${part}` : `/${part}`;
            parentDirs.add(cur);
          }
        }
        for (const dir of parentDirs) {
          try {
            await createDirectory(dir);
          } catch {
            /* ignore */
          }
        }

        if (cancelled) return;
        await replaceFileSystemWith(seedFiles);

        // Logging after replacing FS
        try {
          console.log("🔁 WebContainer replaced from DB:", {
            projectId,
            wrote: seedFiles.map((f) => f.path).slice(0, 50),
            wroteCount: seedFiles.length,
          });
        } catch {}

        if (cancelled) return;
        // Trigger an initial sync into UI
        await new Promise((res) => setTimeout(res, 300));
        await syncFromWebContainer();
      } finally {
        if (!cancelled) setIsBootstrapping(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, webcontainer, isReady, projectGuard]);

  // Load chat messages from stores on mount and whenever project changes
  useEffect(() => {
    (async () => {
      try {
        if (!projectId) {
          // Clear activity messages for new project
          setSuggestedCommands([]);
          setCanShowCommands(false);
          chatPersistProjectGateRef.current = null;
          return;
        }
        // Reset chat-related state before loading the new project's messages
        // Clear activity messages for new project
        setSuggestedCommands([]);
        setCanShowCommands(false);
        // Temporarily disable persistence while loading
        chatPersistProjectGateRef.current = null;

        // Load messages from database into stores
        await loadActivityFromDatabase(projectId);

        // Re-enable persistence for this project after messages are loaded
        chatPersistProjectGateRef.current = projectId;
      } catch (error) {
        console.error("Failed to load chat messages:", error);
      }
    })();
  }, [projectId, loadActivityFromDatabase]);

  // Persist chat messages when they change (only when length changes to avoid excessive persistence)
  useEffect(() => {
    if (activityMessages.length === 0) return;

    const timeoutId = setTimeout(async () => {
      if (!projectId) return;
      // Skip persisting if we're in the middle of a project switch or gate is not set
      if (chatPersistProjectGateRef.current !== projectId) return;
      try {
        // Save activity messages to database using store method
        await saveActivityToDatabase(projectId);
      } catch (e) {
        console.error("Failed to persist chat message:", e);
      }
    }, 100); // Debounce by 100ms to avoid excessive saves

    return () => clearTimeout(timeoutId);
  }, [
    projectId,
    activityMessages,
    saveActivityToDatabase,
  ]);

  // Keep chat history store in sync with activity messages for model context
  useEffect(() => {
    const historyMessages = activityMessages
      .filter((message) => {
        if (message.type === "user") return true;
        if (message.type !== "assistant") return false;
        if (message.assistantType === "error") return true;
        if (
          message.assistantType === "summary" ||
          message.activityType === "summary"
        )
          return true;
        if (message.activityType === "message") return true;
        return false;
      })
      .map((message) => ({
        id: message.id,
        type: message.type,
        content:
          typeof message.content === "string"
            ? message.content
            : JSON.stringify(message.content),
        timestamp: message.timestamp,
      }));
    setChatHistoryMessages(historyMessages);
  }, [activityMessages, setChatHistoryMessages]);

  // Save sidebar width to localStorage
  useEffect(() => {
    localStorage.setItem("baby-cursor-sidebar-width", sidebarWidth.toString());
  }, [sidebarWidth]);

  // Keep the file explorer wide enough for common filenames.
  useEffect(() => {
    setLeftSidebarWidth((width) => Math.max(FILE_EXPLORER_MIN_WIDTH, width));
  }, []);

  // Save left sidebar width to localStorage
  useEffect(() => {
    localStorage.setItem(
      "baby-cursor-left-sidebar-width",
      leftSidebarWidth.toString()
    );
  }, [leftSidebarWidth]);

  // Removed: createCheckpoint

  const rollbackToMessage = (messageId: string) => {
    openConfirm(
      "Restore to this point?",
      "This will delete all messages after this point and restore files to their previous state.",
      async () => {
        try {
          if (!projectId) return;

          // Get all messages to find which ones are after the rollback point
          // Use the activity store messages since they're already loaded
          const allMessages = activityMessages;
          const rollbackIndex = allMessages.findIndex(
            (m) => m.id === messageId
          );

          if (rollbackIndex === -1) {
            console.error("Rollback message not found");
            return;
          }

          // Messages to be removed (including the rollback point and everything after)
          const messagesToRemove = allMessages.slice(rollbackIndex);

          // Find the user message (should be the message at the rollback point or before it)
          const rollbackMessage = allMessages[rollbackIndex];

          // The user message might be the rollback message itself (if user clicked rollback on their own message)
          // or it might be the previous message (if user clicked rollback on an assistant response)
          let userMessageToRestore: ChatActivityMessage | undefined;

          if (rollbackMessage?.type === "user") {
            // User clicked rollback on their own message
            userMessageToRestore = rollbackMessage;
          } else {
            // User clicked rollback on assistant response, find the preceding user message
            for (let i = rollbackIndex - 1; i >= 0; i--) {
              if (allMessages[i].type === "user") {
                userMessageToRestore = allMessages[i];
                break;
              }
            }
          }

          console.log(
            "🔄 Rollback Debug - Messages to remove:",
            messagesToRemove.length
          );
          console.log(
            "🔄 Rollback Debug - Messages to remove:",
            messagesToRemove.map((m) => ({
              id: m.id,
              type: m.assistantType,
              activities: m.activities?.length || 0,
            }))
          );

          // Find all file activities that will be removed and need to be reverted
          const filePathsToRevert = new Set<string>();
          const fileContentsToRevert = new Map<string, string>();

          for (const msg of messagesToRemove) {
            console.log(`🔄 Checking message ${msg.id}:`, {
              assistantType: msg.assistantType,
              hasActivities: !!msg.activities,
              activitiesCount: msg.activities?.length || 0,
              activities: msg.activities?.map((a) => ({
                id: a.id,
                type: a.type,
                status: a.data?.status,
                filePath: a.data?.filePath,
              })),
            });

            if (msg.assistantType === "activity" && msg.activities) {
              for (const activity of msg.activities) {
                console.log(`🔄 Activity check:`, {
                  type: activity.type,
                  status: activity.data?.status,
                  filePath: activity.data?.filePath,
                });

                if (activity.type === "file_edit") {
                  // Check for any file_edit activity, not just completed ones
                  // Since rollback should revert any changes that were made
                  const filePath = activity.data.filePath;
                  console.log(
                    "🔄 Found file edit activity to revert (any status):",
                    filePath,
                    "status:",
                    activity.data?.status
                  );
                  filePathsToRevert.add(filePath as string);
                }
              }
            }
          }

          console.log("🔄 Current pending file edits:", pendingFileEdits);
          console.log(
            "🔄 Current files state:",
            files.map((f) => ({
              path: f.path,
              hasLastAccepted: f.lastAcceptedContent !== undefined,
            }))
          );

          // Also check for any pending file edits that belong to batches being rolled back
          // Look at pendingFileEdits to see if any have batch IDs that correspond to messages being removed
          const currentPendingPaths = new Set<string>();
          for (const pending of pendingFileEdits) {
            if (pending.pendingBatchId) {
              // Check if this batch ID belongs to a message being removed
              const batchBelongsToRemovedMessage = messagesToRemove.some(
                (msg) =>
                  msg.assistantType === "activity" &&
                  msg.activities?.some((a) =>
                    a.id.includes(pending.pendingBatchId || "")
                  )
              );
              if (batchBelongsToRemovedMessage) {
                console.log(
                  "🔄 Found pending file in removed batch:",
                  pending.path
                );
                currentPendingPaths.add(pending.path);
              }
            }
          }

          // Add pending paths to files that need reverting
          for (const path of currentPendingPaths) {
            filePathsToRevert.add(path);
          }

          // Also check if any current files have been modified since the rollback point
          // by looking at files that have content different from lastAcceptedContent
          for (const file of files) {
            if (
              file.lastAcceptedContent !== undefined &&
              file.content !== file.lastAcceptedContent
            ) {
              console.log(
                `🔄 Found modified file that differs from lastAcceptedContent: ${file.path}`
              );
              filePathsToRevert.add(file.path);
            }
          }

          console.log(
            "🔄 Total files to revert:",
            Array.from(filePathsToRevert)
          );

          // For each file that needs to be reverted, restore to lastAcceptedContent or diffBase
          for (const filePath of filePathsToRevert) {
            const currentFile = files.find((f) => f.path === filePath);
            const pendingEntry = pendingFileEdits.find(
              (p) => p.path === filePath
            );

            console.log(`🔄 Processing file ${filePath}:`, {
              hasCurrentFile: !!currentFile,
              hasPendingEntry: !!pendingEntry,
              lastAcceptedContent: currentFile?.lastAcceptedContent,
              diffBase: pendingEntry?.diffBase,
            });

            if (currentFile) {
              // Priority: lastAcceptedContent > diffBase from pending > remove if newly created
              let revertContent: string | null = null;

              if (currentFile.lastAcceptedContent !== undefined) {
                // File had previous accepted content - restore to that
                revertContent = currentFile.lastAcceptedContent;
                console.log(`🔄 Reverting ${filePath} to lastAcceptedContent`);
              } else if (
                pendingEntry?.diffBase !== undefined &&
                pendingEntry.diffBase !== null
              ) {
                // File has a diffBase from pending edits - restore to that
                revertContent = pendingEntry.diffBase;
                console.log(`🔄 Reverting ${filePath} to diffBase`);
              } else {
                // File was newly created, mark for deletion
                revertContent = "";
                console.log(
                  `🔄 Marking ${filePath} for deletion (newly created)`
                );
              }

              fileContentsToRevert.set(filePath, revertContent);
            } else if (pendingEntry) {
              // File exists in pending but not in current files (might be a new file being created)
              if (
                pendingEntry.diffBase !== undefined &&
                pendingEntry.diffBase !== null
              ) {
                fileContentsToRevert.set(filePath, pendingEntry.diffBase);
                console.log(
                  `🔄 Reverting pending-only ${filePath} to diffBase`
                );
              } else {
                // New file being created, mark for deletion
                fileContentsToRevert.set(filePath, "");
                console.log(`🔄 Marking pending-only ${filePath} for deletion`);
              }
            }
          }

          console.log(
            "🔄 Files to revert with content:",
            Array.from(fileContentsToRevert.entries()).map(
              ([path, content]) => ({
                path,
                contentLength: content.length,
                isDelete: content === "",
              })
            )
          );

          // Find the user message that triggered this response (should be the first message in messagesToRemove)
          console.log(
            "🔄 Messages to remove for user message detection:",
            messagesToRemove.map((m) => ({
              id: m.id,
              type: m.type,
              content: m.content?.substring(0, 50) + "...",
              assistantType: m.assistantType,
            }))
          );

          console.log(
            "🔄 User message to restore:",
            userMessageToRestore
              ? {
                  id: userMessageToRestore.id,
                  content:
                    userMessageToRestore.content?.substring(0, 100) + "...",
                }
              : "None found"
          );

          // Find the message before the user message to use as truncation point
          let truncateAfterMessageId: string | null = null;
          if (userMessageToRestore) {
            const userMessageIndex = allMessages.findIndex(
              (m) => m.id === userMessageToRestore.id
            );
            if (userMessageIndex > 0) {
              // Use the message before the user message as truncation point
              truncateAfterMessageId = allMessages[userMessageIndex - 1].id;
            }
            // If userMessageIndex is 0, we'll truncate all messages (null)
          }

          console.log(
            "🔄 Truncating after message ID:",
            truncateAfterMessageId
          );

          // Truncate messages in the database
          await truncateMessagesAfter(projectId, truncateAfterMessageId);

          // Reload messages from database into stores after rollback
          await loadActivityFromDatabase(projectId);

          // Restore the user message to the instruction input if found
          if (userMessageToRestore && userMessageToRestore.content) {
            console.log(
              "🔄 Restoring user message to instruction input:",
              userMessageToRestore.content
            );
            setInstruction(userMessageToRestore.content);
          } else {
            console.log("🔄 No user message found to restore");
          }

          // Clear pending states
          setPendingFileEdits([]);
          setPendingFileUpdates([]);
          setPendingFileUpdatesBatchId(null);
          setPendingSummary(null);

          setSuggestedCommands([]);
          setCommandStatuses([]);
          setCanShowCommands(false);
          setQueuedSingleCommandIndex(null);
          setIsExecutingCommands(false);

          // Revert file contents
          if (fileContentsToRevert.size > 0) {
            // Update files in UI
            setFiles((prev) =>
              prev
                .map((f) => {
                  if (fileContentsToRevert.has(f.path)) {
                    const revertedContent =
                      fileContentsToRevert.get(f.path) || "";
                    return {
                      ...f,
                      content: revertedContent,
                      timestamp: new Date(),
                    };
                  }
                  return f;
                })
                .filter((f) => {
                  // Remove files that were newly created (empty reverted content)
                  return !(
                    fileContentsToRevert.has(f.path) &&
                    fileContentsToRevert.get(f.path) === ""
                  );
                })
            );

            // Update WebContainer and database
            console.log("🔄 Starting WebContainer and database updates...");
            for (const [filePath, content] of fileContentsToRevert) {
              try {
                if (content === "") {
                  // Delete the file
                  console.log(`🔄 Deleting file: ${filePath}`);
                  if (webcontainer && isReady) {
                    await webcontainer.fs.rm(filePath).catch(() => {});
                    console.log(`✅ Deleted from WebContainer: ${filePath}`);
                  }
                  if (projectId) {
                    await markFileDeleted(projectId, filePath);
                    console.log(`✅ Marked as deleted in DB: ${filePath}`);
                  }
                } else {
                  // Restore the file content
                  console.log(
                    `🔄 Restoring file: ${filePath} (${content.length} chars)`
                  );
                  if (webcontainer && isReady) {
                    await writeFile(filePath, content);
                    console.log(`✅ Restored to WebContainer: ${filePath}`);
                  }
                  if (projectId) {
                    await saveFile(projectId, filePath, content);
                    console.log(`✅ Saved to DB: ${filePath}`);
                  }
                }
              } catch (e) {
                console.error("❌ Failed to revert file:", filePath, e);
              }
            }
            console.log("🔄 WebContainer and database updates completed");
          } else {
            console.log("🔄 No files to revert");
          }
        } catch (e) {
          console.error("Failed to rollback messages:", e);
        }
      }
    );
  };

  // moved to lib/parse-response

  const runSuggestedCommands = React.useCallback(async () => {
    if (!suggestedCommands.length) return;
    if (!webcontainer || !isReady) return; // defer via effect

    // TODO: Update commands activity status to accepted in activity store
    // For now, skip updating activity status

    try {
      setIsExecutingCommands(true);
      // Ensure terminal is open for visibility
      setShowTerminal(true);
      const commands = suggestedCommands.map((c) => c.command);
      setCommandStatuses(commands.map(() => "pending"));
      let commandOutput = "";
      const result = await runCommandsSequentially(commands, {
        onStepStart: (i, cmd) => {
          console.log(`Running command ${i + 1}/${commands.length}:`, cmd);
          setCommandStatuses((prev) =>
            prev.map((s, idx) => (idx === i ? "running" : s))
          );
        },
        onStepComplete: (i, _cmd, exitCode) => {
          setCommandStatuses((prev) =>
            prev.map((s, idx) =>
              idx === i ? (exitCode === 0 ? "done" : "error") : s
            )
          );
        },
        onChunk: (data) => {
          commandOutput += data;
        },
      });
      if (result.failedIndex !== null) {
        const failedCommand = commands[result.failedIndex];

        setErrorDialog({
          open: true,
          title: "Command Failed",
          description: `Command failed (step ${result.failedIndex + 1}):`,
          command: failedCommand,
          output: stripAnsi(commandOutput),
        });
      }
    } catch (err) {
      console.error("Failed to run commands:", err);
    } finally {
      setIsExecutingCommands(false);
      // Show pending summary after commands are executed
      showPendingSummary();
    }
  }, [
    suggestedCommands,
    webcontainer,
    isReady,
    runCommandsSequentially,
    showPendingSummary,
  ]);

  // Keep statuses in sync with command list length
  useEffect(() => {
    setCommandStatuses((prev) => {
      if (prev.length === suggestedCommands.length) return prev;
      return suggestedCommands.map(() => "pending");
    });
  }, [suggestedCommands]);

  const runSingleCommand = React.useCallback(
    async (index: number) => {
      if (!suggestedCommands[index]) return;
      // If runtime not ready, queue this command to run when ready
      if (!webcontainer || !isReady) {
        setQueuedSingleCommandIndex(index);
        setShouldRunCommandsWhenReady(true);
        return;
      }

      try {
        setShowTerminal(true);
        // mark as running
        setCommandStatuses((prev) =>
          prev.map((s, idx) => (idx === index ? "running" : s))
        );
        const cmd = suggestedCommands[index].command;
        const code = await runCommandAndWait(cmd);
        setCommandStatuses((prev) =>
          prev.map((s, idx) =>
            idx === index ? (code === 0 ? "done" : "error") : s
          )
        );
      } catch (e) {
        setCommandStatuses((prev) =>
          prev.map((s, idx) => (idx === index ? "error" : s))
        );
        console.error("Failed to run command:", e);
      }
    },
    [suggestedCommands, webcontainer, isReady, runCommandAndWait]
  );

  useEffect(() => {
    if (queuedSingleCommandIndex !== null && isReady) {
      const idx = queuedSingleCommandIndex;
      setQueuedSingleCommandIndex(null);
      void runSingleCommand(idx);
    }
  }, [queuedSingleCommandIndex, isReady, runSingleCommand]);

  // If user accepted while runtime wasn't ready, run once it becomes ready
  useEffect(() => {
    if (shouldRunCommandsWhenReady && isReady) {
      setShouldRunCommandsWhenReady(false);
      void runSuggestedCommands();
    }
  }, [shouldRunCommandsWhenReady, isReady, runSuggestedCommands]);

  const handleGenerationSuccess = async (result: {
    type: "generation" | "explanation" | "execution" | "unsupported";
    code: string | null;
    explanation: string | null;
    commands: SuggestedCommand[] | null;
    files: FileUpdate[] | null;
    agent: { agent_completed: boolean };
  }) => {
    const { type, code, explanation, commands, files: filesUpdates } = result;

    const generatedThisResponse = type === "generation" && !!code;
    if (generatedThisResponse && code) {
      setResponseType(type);
      if (activeFile) {
        setPendingForPath(activeFile.path, {
          pendingCode: code,
          diffBase: activeFile.content,
          // mark whether this path existed before so reject can delete it if necessary
          prevExisted: true,
        });
        setFiles((prev) =>
          prev.map((f) =>
            f.id === activeFile.id ? { ...f, content: code } : f
          )
        );
        // Immediately persist the single-file generation to disk and DB
        (async () => {
          try {
            const normPath = activeFile.path;
            const dirParts = normPath.split("/").slice(0, -1).filter(Boolean);
            if (dirParts.length > 0) {
              const dirPath = "/" + dirParts.join("/");
              if (webcontainer && isReady) {
                try {
                  await createDirectory(dirPath);
                } catch {}
              }
            }

            if (webcontainer && isReady) {
              await writeFile(activeFile.path, code);
            }
            if (projectId) {
              try {
                await saveFile(projectId, activeFile.path, code);
              } catch {}
            }
          } catch (e) {
            console.error(
              "Failed to persist generated single-file content:",
              e
            );
          }
        })();
      }
    } else if (type === "explanation" || type === "unsupported") {
      // clear only the pending file updates collection
      setPendingFileUpdates([]);
      setSuggestedCommands([]);
      setCanShowCommands(false);
      setResponseType("explanation");
      if (explanation) {
        const summaryMessage = {
          id: `summary-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          type: "assistant" as const,
          content: explanation,
          timestamp: new Date(),
          assistantType: "summary" as const,
          activityType: "summary" as const,
        };
        addActivityMessage(summaryMessage);
      }
    }

    if (type === "generation" && filesUpdates && filesUpdates.length > 0) {
      // Generate a stable batch id for this set of file updates so Accept/Reject
      // can operate on the whole batch as a unit.
      const batchId = `batch-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}`;

      setPendingFileUpdates(filesUpdates);
      setPendingFileUpdatesBatchId(batchId);
      // For each file update, create a per-file pending entry so the diff/dirty
      // indicator is present when the user navigates to that file.
      for (const fu of filesUpdates) {
        const normPath = fu.path.startsWith("/") ? fu.path : `/${fu.path}`;
        const existingFile = files.find((f) => f.path === normPath);

        // Register pending entry (keeps diffBase for potential rollback)
        setPendingForPath(normPath, {
          pendingCode: fu.content ?? "",
          diffBase: existingFile?.content ?? "",
          pendingBatchId: batchId,
          // mark whether this path existed before so reject can delete it if necessary
          prevExisted: existingFile != null,
        });

        // Immediately write the LLM-updated content to the WebContainer and project DB
        (async () => {
          try {
            const dirParts = normPath.split("/").slice(0, -1).filter(Boolean);
            if (dirParts.length > 0) {
              const dirPath = "/" + dirParts.join("/");
              if (webcontainer && isReady) {
                try {
                  await createDirectory(dirPath);
                } catch {}
              }
            }

            if (webcontainer && isReady) {
              await writeFile(normPath, fu.content ?? "");
            }

            if (projectId) {
              try {
                await saveFile(projectId, normPath, fu.content ?? "");
              } catch {}
            }

            // Update local UI files list to reflect LLM content immediately.
            // Preserve lastAcceptedContent so Accept/Reject semantics still work.
            setFiles((prev) => {
              const existing = prev.find((f) => f.path === normPath);
              if (existing) {
                return prev.map((f) =>
                  f.path === normPath
                    ? {
                        ...f,
                        content: fu.content ?? "",
                        // keep lastAcceptedContent as-is (previous accepted state)
                        timestamp: new Date(),
                      }
                    : f
                );
              }

              const name = normPath.split("/").pop() || "untitled";
              const language = getLanguageFromFileName(name);
              const newFile: File = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                name,
                content: fu.content ?? "",
                language,
                isActive: false,
                timestamp: new Date(),
                path: normPath,
                lastAcceptedContent: "",
              };
              return [...prev, newFile];
            });
          } catch (e) {
            console.error(
              "Failed to write LLM file update to disk:",
              fu.path,
              e
            );
          }
        })();
      }
      setResponseType("generation");

      const fileActivities: AgentActivity[] = filesUpdates.map((fu) => {
        const existingFile = files.find((f) => f.path === fu.path);
        const oldContent = existingFile?.content || "";
        const diffCount = calculateDiffCounts(
          oldContent,
          fu.content ?? "",
          fu.path
        );
        const fileName = fu.path.split("/").pop() || "untitled";

        return {
          id: `file-edit-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          type: "file_edit" as const,
          timestamp: new Date(),
          data: {
            type: "file_edit",
            filePath: fu.path,
            fileName,
            diffCount,
            status: "pending",
          } as FileEditActivity,
        };
      });

      if (fileActivities.length > 0) {
        // TODO: Convert file activities to individual activity messages
        // For now, skip adding file activities to activity store
      }
    }

    setSuggestedCommands(
      type === "generation" || type === "execution" ? commands || [] : []
    );
    if ((type === "generation" || type === "execution") && explanation) {
      setPendingSummary(explanation);
    }
    if (
      (type === "generation" || type === "execution") &&
      commands &&
      commands.length > 0
    ) {
      // TODO: Convert commands to activity store format
      // For now, skip adding commands to activity store
    }
    setCanShowCommands(type === "generation");
  };

  const handleSubmit = async (customInstruction?: string) => {
    const currentInstruction = customInstruction || instruction.trim();
    if (!currentInstruction) return;
    setIsChatAtEnd(true);

    // TODO: Default-skip any pending commands in activity store
    // For now, skip command rejection logic
    setSuggestedCommands([]);
    setCommandStatuses([]);
    setCanShowCommands(false);
    setQueuedSingleCommandIndex(null);
    setIsExecutingCommands(false);

    // No checkpoints; messages are persisted incrementally

    // Add user message to activity store
    const userMessage = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type: "user" as const,
      content: currentInstruction,
      timestamp: new Date(),
    };

    addActivityMessage(userMessage);
    const generationRunId = activeGenerationRunRef.current + 1;
    activeGenerationRunRef.current = generationRunId;
    const abortController = new AbortController();
    activeGenerationAbortRef.current = abortController;
    clearGenerationHardTimeout();
    generationHardTimeoutRef.current = setTimeout(() => {
      if (
        activeGenerationRunRef.current === generationRunId &&
        activeGenerationAbortRef.current === abortController
      ) {
        stopActiveGeneration("timeout");
      }
    }, GENERATION_HARD_TIMEOUT_MS);

    setIsAIGenerating(true);
    requestAnimationFrame(() => {
      scrollChatToEnd("auto");
    });

    // Add user message to the AI hook's chat history store for context
    const hookUserMessage = {
      id: userMessage.id, // Use the same ID as the activity message
      type: "user" as const,
      content: currentInstruction,
      timestamp: userMessage.timestamp, // Use the same timestamp
    };
    addChatHistoryMessage(hookUserMessage);

    setInstruction("");
    // Reset the Mention component to clear its internal state
    setMentionResetKey((prev) => prev + 1);
    // Manually clear the textarea
    if (instructionRef.current) {
      instructionRef.current.value = "";
    }
    // Don't reset responseType or pendingCode to preserve editor state
    setHasUsedInstructions(true);

    try {
      // Use the AI generation hook instead of fetch
      const result = await aiGenerate({
        model: selectedModel,
        abortSignal: abortController.signal,
      });

      if (
        activeGenerationRunRef.current !== generationRunId ||
        activeGenerationAbortRef.current !== abortController
      ) {
        return;
      }

      await handleGenerationSuccess(result);
    } catch (error) {
      if (
        activeGenerationRunRef.current !== generationRunId ||
        activeGenerationAbortRef.current !== abortController
      ) {
        return;
      }

      console.error("Error:", error);
      const isAbortOrTimeout =
        error instanceof Error &&
        (error.name === "AbortError" || error.name === "TimeoutError");
      const message =
        error instanceof Error ? error.message : "Unknown error occurred";

      // Create error message and add to chat
      const errorMessage: ChatActivityMessage = {
        id: `error-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: "assistant",
        content: isAbortOrTimeout
          ? message || "Generation stopped before it completed."
          : message,
        timestamp: new Date(),
        assistantType: "error",
        error: {
          message: isAbortOrTimeout
            ? message || "Generation stopped before it completed."
            : message,
          details: isAbortOrTimeout
            ? "The generation was interrupted"
            : "An unexpected error occurred during generation",
        },
      };
      addActivityMessage(errorMessage);
    } finally {
      if (
        activeGenerationRunRef.current === generationRunId &&
        activeGenerationAbortRef.current === abortController
      ) {
        activeGenerationAbortRef.current = null;
        clearGenerationHardTimeout();
        setIsAIGenerating(false);
      }
    }
  };

  const handleHunkAction = (
    filePath: string,
    hunkIndex: number,
    action: "accept" | "reject"
  ) => {
    const pending = getPendingForPath(filePath);
    if (!pending?.pendingCode) return;

    const currentFile = files.find((f) => f.path === filePath);
    const fileName = currentFile?.name || filePath.split("/").pop() || "file.ts";
    const baseContent =
      pending.diffBase ??
      currentFile?.lastAcceptedContent ??
      currentFile?.content ??
      "";

    try {
      const result = applyHunkAction({
        fileName,
        baseContent,
        pendingContent: pending.pendingCode,
        hunkIndex,
        action,
      });

      setFiles((prev) =>
        prev.map((f) =>
          f.path === filePath
            ? {
                ...f,
                content: result.nextPendingContent,
                ...(action === "accept" && !result.hasChanges
                  ? { lastAcceptedContent: result.nextPendingContent }
                  : {}),
                timestamp: new Date(),
              }
            : f
        )
      );

      (async () => {
        try {
          if (webcontainer && isReady) {
            await writeFile(filePath, result.nextPendingContent);
          }
          if (projectId) {
            try {
              await saveFile(projectId, filePath, result.nextPendingContent);
            } catch {}
          }
        } catch (persistError) {
          console.error("Failed to persist hunk action update:", persistError);
        }
      })();

      if (result.hasChanges) {
        setPendingForPath(filePath, {
          pendingCode: result.nextPendingContent,
          diffBase: result.nextBaseContent,
          hunkCount: result.remainingHunks,
        });
      } else {
        clearPendingForPath(filePath);
      }

      const normalized = filePath.startsWith("/") ? filePath : `/${filePath}`;
      const nextBatchUpdates = pendingFileUpdates
        .map((fu) => {
          const fuPath = fu.path.startsWith("/") ? fu.path : `/${fu.path}`;
          if (fuPath !== normalized) return fu;
          return { ...fu, content: result.nextPendingContent };
        })
        .filter((fu) => {
          if (result.hasChanges) return true;
          const fuPath = fu.path.startsWith("/") ? fu.path : `/${fu.path}`;
          return fuPath !== normalized;
        });

      setPendingFileUpdates(nextBatchUpdates);
      if (pendingFileUpdatesBatchId && nextBatchUpdates.length === 0) {
        setPendingFileUpdatesBatchId(null);
      }
    } catch (error) {
      console.error(
        `Failed to ${action} hunk ${hunkIndex} for ${filePath}:`,
        error
      );
      toast.error(`Couldn't ${action} this change hunk. Try again.`);
    }
  };

  const handleAcceptHunk = (filePath: string, hunkIndex: number) => {
    handleHunkAction(filePath, hunkIndex, "accept");
  };

  const handleRejectHunk = (filePath: string, hunkIndex: number) => {
    handleHunkAction(filePath, hunkIndex, "reject");
  };

  const handleAcceptCode = async () => {
    // If there's a batch pending, accept/apply the whole batch
    if (pendingFileUpdatesBatchId) {
      // Collect all paths that belong to the current batch from two sources:
      // 1) pendingFileUpdates (original LLM response)
      // 2) pendingFileEdits entries that have pendingBatchId === pendingFileUpdatesBatchId
      const batchId = pendingFileUpdatesBatchId;
      const paths = new Set<string>();
      for (const fu of pendingFileUpdates) {
        const norm = fu.path.startsWith("/") ? fu.path : `/${fu.path}`;
        paths.add(norm);
      }
      for (const p of pendingFileEdits) {
        if (p.pendingBatchId === batchId) paths.add(p.path);
      }

      // Apply each path: prefer pendingFileEdits content (pendingCode or pendingInlineCode), then pendingFileUpdates content
      for (const path of Array.from(paths)) {
        try {
          // Determine accepted content
          const pendingEntry = getPendingForPath(path);
          const fu = pendingFileUpdates.find((x) => {
            const xp = x.path.startsWith("/") ? x.path : `/${x.path}`;
            return xp === path;
          });
          const acceptedContent =
            pendingEntry?.pendingCode ??
            pendingEntry?.pendingInlineCode ??
            fu?.content ??
            "";

          // Ensure directories exist then write
          const dirParts = path.split("/").slice(0, -1).filter(Boolean);
          if (dirParts.length > 0) {
            const dirPath = "/" + dirParts.join("/");
            if (webcontainer && isReady) {
              try {
                await createDirectory(dirPath);
              } catch {}
            }
          }
          if (webcontainer && isReady) {
            await writeFile(path, acceptedContent);
          }
          if (projectId) {
            try {
              await saveFile(projectId, path, acceptedContent);
            } catch {}
          }

          // Update local files and set lastAcceptedContent to diffBase (previous content)
          setFiles((prev) => {
            const existing = prev.find((f) => f.path === path);
            if (existing) {
              return prev.map((f) =>
                f.path === path
                  ? {
                      ...f,
                      content: acceptedContent,
                      // Use diffBase as the previous content for rollback, fallback to current lastAcceptedContent or current content
                      lastAcceptedContent:
                        pendingEntry?.diffBase ??
                        f.lastAcceptedContent ??
                        f.content,
                      timestamp: new Date(),
                    }
                  : f
              );
            }
            const name = path.split("/").pop() || "untitled";
            const language = getLanguageFromFileName(name);
            const newFile: File = {
              id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
              name,
              content: acceptedContent,
              language,
              isActive: false,
              timestamp: new Date(),
              path,
              // For new files, use diffBase if available (empty string for truly new files)
              lastAcceptedContent: pendingEntry?.diffBase ?? "",
            };
            return [...prev, newFile];
          });

          // Clear pending entry for this path
          clearPendingForPath(path);
        } catch (e) {
          console.error("Failed to apply file update", path, e);
        }
      }

      // TODO: Update activity status to completed in activity store
      // For now, skip updating activity status

      // Clear pending file updates and batch id
      setPendingFileUpdates([]);
      setPendingFileUpdatesBatchId(null);
      return;
    }

    // Fallback: single-file accept (active editor)
    const pending = getPendingForPath(activeFile?.path);
    if (
      pending &&
      (pending.pendingCode || pending.pendingInlineCode) &&
      activeFile
    ) {
      const accepted =
        pending.pendingCode ?? pending.pendingInlineCode ?? activeFile.content;
      // Promote accepted content to last accepted and set current content
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id
            ? { ...f, lastAcceptedContent: accepted, content: accepted }
            : f
        )
      );
      // Persist to disk/DB too (mirror behavior of batch accept)
      (async () => {
        try {
          const normPath = activeFile.path;
          const dirParts = normPath.split("/").slice(0, -1).filter(Boolean);
          if (dirParts.length > 0) {
            const dirPath = "/" + dirParts.join("/");
            if (webcontainer && isReady) {
              try {
                await createDirectory(dirPath);
              } catch {}
            }
          }
          if (webcontainer && isReady) {
            await writeFile(activeFile.path, accepted);
          }
          if (projectId) {
            try {
              await saveFile(projectId, activeFile.path, accepted);
            } catch {}
          }
        } catch (e) {
          console.error("Failed to persist accepted single-file content:", e);
        }
      })();
      // Clear pending for this file
      clearPendingForPath(activeFile?.path);
    }
  };

  const handleUndoCode = () => {
    // Handle single-file revert
    const pending = getPendingForPath(activeFile?.path);
    if (pending && pending.pendingCode && activeFile) {
      const currentActive = activeFile;
      const target =
        currentActive.lastAcceptedContent ??
        pending.diffBase ??
        currentActive.content;
      setFiles((prev) =>
        prev.map((f) =>
          f.id === currentActive.id ? { ...f, content: target } : f
        )
      );
      clearPendingForPath(activeFile?.path);
    }

    // Handle multi-file revert
    if (pendingFileUpdatesBatchId) {
      // TODO: Reject the whole batch in activity store
      // For now, skip updating activity status
      // Collect all paths belonging to the batch (from pendingFileUpdates and pendingFileEdits)
      const batchId = pendingFileUpdatesBatchId;
      const paths = new Set<string>();
      for (const fu of pendingFileUpdates) {
        const norm = fu.path.startsWith("/") ? fu.path : `/${fu.path}`;
        paths.add(norm);
      }
      for (const p of pendingFileEdits) {
        if (p.pendingBatchId === batchId) paths.add(p.path);
      }

      // For each path, restore previous content (diffBase or lastAcceptedContent)
      for (const path of Array.from(paths)) {
        const pending = getPendingForPath(path);
        const restoreContent =
          pending?.diffBase ??
          files.find((f) => f.path === path)?.lastAcceptedContent ??
          "";

        (async () => {
          try {
            if (webcontainer && isReady) {
              await writeFile(path, restoreContent);
            }
            if (projectId) {
              try {
                await saveFile(projectId, path, restoreContent);
              } catch {}
            }
          } catch (e) {
            console.error("Failed to restore file on reject:", path, e);
          }
        })();

        setFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? { ...f, content: restoreContent, timestamp: new Date() }
              : f
          )
        );

        clearPendingForPath(path);
      }

      setPendingFileUpdates([]);
      setPendingFileUpdatesBatchId(null);
    } else if (pendingFileUpdates.length > 0) {
      // TODO: Backwards compatible rejection in activity store
      // For now, skip updating activity status
      setPendingFileUpdates([]);
    }

    setResponseType("explanation");
  };

  const handleNewChat = async () => {
    // Accept any pending merge/diff before clearing history
    const pending = getPendingForPath(activeFile?.path);
    if (pending && pending.pendingCode && activeFile) {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id ? { ...f, content: pending.pendingCode! } : f
        )
      );
    }
    // Clear per-file pending edits and pending file updates
    setPendingFileEdits([]);
    setPendingFileUpdates([]);
    setPendingSummary(null);

    setResponseType("explanation");
    setSuggestedCommands([]);
    setCommandStatuses([]);
    setCanShowCommands(false);
    setQueuedSingleCommandIndex(null);
    setIsExecutingCommands(false);
    // Also clear persisted messages for new chat and reset in-memory chat state
    try {
      if (projectId) {
        // Disable persistence gate while we clear and update UI to avoid races
        chatPersistProjectGateRef.current = null;
        await truncateMessagesAfter(projectId, null);
        // Clear in-memory chat state for the new chat
        clearActivityMessages();
        setChatHistoryMessages([]);
        // Re-enable persistence gate for this project
        chatPersistProjectGateRef.current = projectId;
      }
    } catch (e) {
      console.error("Failed clearing messages for new chat:", e);
    }
  };

  const handleSamplePrompt = (prompt: string) => {
    setInstruction(prompt);
    handleSubmit(prompt);
  };

  const handleAcceptInlineEdit = () => {
    const pending = getPendingForPath(activeFile?.path);
    if (pending && pending.pendingInlineCode && activeFile) {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id
            ? {
                ...f,
                lastAcceptedContent: pending.pendingInlineCode!,
                content: pending.pendingInlineCode!,
              }
            : f
        )
      );
      // Clear inline pending for this file
      setPendingForPath(activeFile!.path, { pendingInlineCode: null });
    }
  };

  const handleRejectInlineEdit = () => {
    if (activeFile)
      setPendingForPath(activeFile.path, { pendingInlineCode: null });
  };

  const handleInlineEdit = async (
    selectedText: string,
    instruction: string
  ): Promise<string | null> => {
    // Validate inputs
    if (!instruction.trim()) {
      console.error("Instruction is required for inline edit");
      return null;
    }

    // Get source code (can be empty)
    const sourceCodeToSend = activeFile?.content || "";

    try {
      // Create a contextual message for inline edit
      const contextualInstruction = `Please perform an inline edit on the file "${activeFile?.name}" at path "${activeFile?.path}".

Selected text to modify:
\`\`\`
${selectedText}
\`\`\`

Instruction: ${instruction}

Current file content:
\`\`\`
${sourceCodeToSend}
\`\`\`

Please modify only the selected text according to the instruction and return the updated code for the entire file.`;

      // Add the inline edit instruction to activity store
      const inlineEditMessage = {
        id: `inline-edit-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: "user" as const,
        content: contextualInstruction,
        timestamp: new Date(),
      };
      addActivityMessage(inlineEditMessage);
      addChatHistoryMessage(inlineEditMessage);

      // Use the AI generation hook
      const result = await aiGenerate({
        model: selectedModel,
      });

      const { type, code, files: filesUpdates } = result;

      if (type === "generation" && code) {
        // store inline pending code for the active file
        if (activeFile)
          setPendingForPath(activeFile.path, {
            pendingInlineCode: code,
            // store the previous content so inline reject can restore it
            diffBase: activeFile.content,
            prevExisted: true,
          });
        // Also persist inline single-file generation to disk so files reflect LLM change immediately
        if (activeFile) {
          (async () => {
            try {
              const normPath = activeFile.path;
              const dirParts = normPath.split("/").slice(0, -1).filter(Boolean);
              if (dirParts.length > 0) {
                const dirPath = "/" + dirParts.join("/");
                if (webcontainer && isReady) {
                  try {
                    await createDirectory(dirPath);
                  } catch {}
                }
              }
              if (webcontainer && isReady) {
                await writeFile(normPath, code);
              }
              if (projectId) {
                try {
                  await saveFile(projectId, normPath, code);
                } catch {}
              }
              setFiles((prev) =>
                prev.map((f) =>
                  f.path === normPath
                    ? { ...f, content: code, timestamp: new Date() }
                    : f
                )
              );
            } catch (e) {
              console.error(
                "Failed to persist inline single-file generation:",
                e
              );
            }
          })();
        }
        return code;
      }
      if (filesUpdates && filesUpdates.length > 0) {
        // Treat inline multi-file updates as a pending batch - do not apply immediately
        const batchId = `batch-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2)}`;
        setPendingFileUpdates(filesUpdates);
        setPendingFileUpdatesBatchId(batchId);
        // Register per-file pending entries so diffs show when files are opened
        for (const fu of filesUpdates) {
          const normPath = fu.path.startsWith("/") ? fu.path : `/${fu.path}`;
          const existingFile = files.find((f) => f.path === normPath);

          // Register per-file pending entries so diffs show when files are opened
          setPendingForPath(normPath, {
            pendingCode: fu.content ?? "",
            diffBase: existingFile?.content ?? "",
            pendingBatchId: batchId,
            // mark whether this path existed before so reject can delete it if necessary
            prevExisted: existingFile != null,
          });

          // Immediately write the changes to disk (WebContainer + DB) so files on disk reflect the LLM update
          (async () => {
            try {
              const dirParts = normPath.split("/").slice(0, -1).filter(Boolean);
              if (dirParts.length > 0) {
                const dirPath = "/" + dirParts.join("/");
                if (webcontainer && isReady) {
                  try {
                    await createDirectory(dirPath);
                  } catch {}
                }
              }

              if (webcontainer && isReady) {
                await writeFile(normPath, fu.content ?? "");
              }

              if (projectId) {
                try {
                  await saveFile(projectId, normPath, fu.content ?? "");
                } catch {}
              }

              setFiles((prev) => {
                const existing = prev.find((f) => f.path === normPath);
                if (existing) {
                  return prev.map((f) =>
                    f.path === normPath
                      ? {
                          ...f,
                          content: fu.content ?? "",
                          timestamp: new Date(),
                        }
                      : f
                  );
                }
                const name = normPath.split("/").pop() || "untitled";
                const language = getLanguageFromFileName(name);
                const newFile: File = {
                  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                  name,
                  content: fu.content ?? "",
                  language,
                  isActive: false,
                  timestamp: new Date(),
                  path: normPath,
                  lastAcceptedContent: "",
                };
                return [...prev, newFile];
              });
            } catch (e) {
              console.error(
                "Failed to write inline LLM file update to disk:",
                fu.path,
                e
              );
            }
          })();
        }

        // Create activity messages for these pending file edits
        const fileActivities: AgentActivity[] = filesUpdates.map((fu) => {
          const normPath = fu.path.startsWith("/") ? fu.path : `/${fu.path}`;
          const existingFile = files.find((f) => f.path === normPath);
          const oldContent = existingFile?.content || "";
          const diffCount = calculateDiffCounts(
            oldContent,
            fu.content ?? "",
            fu.path
          );
          const fileName = normPath.split("/").pop() || "untitled";

          return {
            id: `file-edit-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2)}`,
            type: "file_edit" as const,
            timestamp: new Date(),
            data: {
              type: "file_edit",
              filePath: normPath,
              fileName,
              diffCount,
              status: "pending",
            } as FileEditActivity,
          };
        });

        if (fileActivities.length > 0) {
          // TODO: Convert file activities to individual activity messages
          // For now, skip adding file activities to activity store
        }
      }
      return null;
    } catch (error) {
      console.error("Error with inline edit:", error);
      // For inline edits, we don't add to chat history since they're not part of the conversation
      // Just log and return null to fail silently
      return null;
    }
    return null;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey && e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleTranscriptionComplete = (transcribedText: string) => {
    // Get the actual current text from the textarea element, not React state
    // This handles cases where user manually deleted text that hasn't synced to state yet
    const currentText = instructionRef.current?.value?.trim() || "";
    const newInstruction = currentText
      ? `${currentText} ${transcribedText}`
      : transcribedText;

    setInstruction(newInstruction);

    // Update the textarea value directly to sync with the state and focus it
    if (instructionRef.current) {
      instructionRef.current.value = newInstruction;
      // Focus the textarea and position cursor at the end
      instructionRef.current.focus();
      instructionRef.current.setSelectionRange(
        newInstruction.length,
        newInstruction.length
      );
    }
  };

  // Speech recording functionality
  const {
    state: speechState,
    startRecording,
    stopRecording,
    cancelRecording,
    isSupported: speechSupported,
  } = useSpeechRecording();

  const {
    isKeyboardRecording,
    speechState: keyboardState,
    keyboardShortcut,
  } = useKeyboardRecording({
    onTranscriptionComplete: handleTranscriptionComplete,
    disabled: isAIGenerating,
  });

  // Combined recording states
  const isRecording = speechState.isRecording || isKeyboardRecording;
  const isTranscribing =
    speechState.isTranscribing || keyboardState.isTranscribing;
  const currentRecordingState = isKeyboardRecording
    ? keyboardState
    : speechState;
  const recordingError = speechState.error || keyboardState.error;

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // File management functions
  const createNewFile = async (folderPath?: string, providedName?: string) => {
    const fileName = providedName ?? prompt("Enter file name:", "untitled.js");
    if (!fileName) return;
    const language = getLanguageFromFileName(fileName);
    const defaultContent = `// ${fileName}\n`;
    const fullPath =
      folderPath && folderPath !== "/"
        ? `${folderPath.replace(/\/$/, "")}/${fileName}`
        : `/${fileName}`;
    try {
      if (webcontainer && isReady) {
        await runCommandAndWait(
          `bash -lc "printf %s ${JSON.stringify(
            defaultContent
          )} > ${JSON.stringify(fullPath)}"`
        );
      }
      if (projectId) {
        try {
          await saveFile(projectId, fullPath, defaultContent);
        } catch {}
      }
      const newFile: File = {
        id: fullPath,
        name: fileName,
        content: defaultContent,
        language,
        isActive: false,
        timestamp: new Date(),
        path: fullPath,
      };
      setFiles((prev) => {
        const updated = prev.map((f) => ({ ...f, isActive: false }));
        return [...updated, { ...newFile, isActive: true }];
      });
      if (folderPath && folderPath !== "/") {
        setExpandedFolders((prev) => new Set([...prev, folderPath]));
      }
    } catch (err) {
      console.error("Failed to create file:", err);
      toast.error("Failed to create file");
    }
  };

  const deleteFile = async (filePathOrId: string) => {
    console.log("deleteFile", filePathOrId);
    const willDelete = files.some(
      (f) => f.id === filePathOrId || f.path === filePathOrId
    );
    const remaining = willDelete ? files.length - 1 : files.length;
    if (remaining < 1) {
      toast.error("Cannot delete the last file");
      return;
    }

    console.log("files", files);
    const fileToDelete = files.find(
      (f) => f.id === filePathOrId || f.path === filePathOrId
    );
    console.log("fileToDelete", fileToDelete);
    if (!fileToDelete) return;
    openConfirm(
      `Delete ${displayPath(fileToDelete.path)}?`,
      "This action cannot be undone.",
      async () => {
        try {
          if (webcontainer && isReady) {
            await runCommandAndWait(`rm ${JSON.stringify(fileToDelete.path)}`);
          }
          if (projectId) {
            try {
              await deleteFileInProject(projectId, fileToDelete.path);
            } catch (err) {
              console.error("Failed to delete file in project:", err);
              toast.error("Failed to delete file in project");
            }
          }
          setFiles((prev) => {
            const filtered = prev.filter(
              (f) => f.id !== fileToDelete.id && f.path !== fileToDelete.path
            );
            if (fileToDelete.isActive && filtered.length > 0) {
              filtered[0].isActive = true;
            }
            return filtered;
          });
        } catch (err) {
          console.error("Failed to delete file:", err);
          toast.error("Failed to delete file from filesystem");
        }
      }
    );
  };

  const deleteFolder = async (folderPath: string) => {
    const filesInFolder = files.filter(
      (f) => f.path.startsWith(folderPath + "/") || f.path === folderPath
    );

    if (filesInFolder.length === 0) {
      openConfirm(
        `Delete empty folder ${displayPath(folderPath)}?`,
        "",
        async () => {
        try {
          if (webcontainer && isReady) {
            await runCommandAndWait(`rm -rf ${JSON.stringify(folderPath)}`);
          }
          if (projectId) {
            try {
              const folderPrefix = folderPath.endsWith("/")
                ? folderPath
                : `${folderPath}/`;
              await Promise.all(
                files
                  .filter(
                    (f) =>
                      f.path.startsWith(folderPrefix) || f.path === folderPath
                  )
                  .map((f) => deleteFileInProject(projectId, f.path))
              );
            } catch (err) {
              console.error("Failed to delete files in folder:", err);
              toast.error("Failed to delete files in folder");
            }
          }
          setExpandedFolders((prev) => {
            const newSet = new Set(prev);
            newSet.delete(folderPath);
            return newSet;
          });
        } catch (err) {
          console.error("Failed to delete folder:", err);
          toast.error("Failed to delete folder");
        }
      });
    } else {
      openConfirm(
        `Delete folder ${displayPath(folderPath)}?`,
        `This will delete ${filesInFolder.length} file(s) inside.`,
        async () => {
          try {
            if (webcontainer && isReady) {
              await runCommandAndWait(`rm -rf ${JSON.stringify(folderPath)}`);
            }
            if (projectId) {
              try {
                await Promise.all(
                  filesInFolder.map((f) =>
                    deleteFileInProject(projectId, f.path)
                  )
                );
              } catch {}
            }
            setFiles((prev) => {
              const filtered = prev.filter(
                (f) =>
                  !f.path.startsWith(folderPath + "/") && f.path !== folderPath
              );
              const deletedActiveFile = filesInFolder.some((f) => f.isActive);
              if (deletedActiveFile && filtered.length > 0) {
                filtered[0].isActive = true;
              }
              return filtered;
            });
            setExpandedFolders((prev) => {
              const newSet = new Set(prev);
              newSet.delete(folderPath);
              return newSet;
            });
          } catch (err) {
            console.error("Failed to delete folder:", err);
            toast.error("Failed to delete folder");
          }
        }
      );
    }
  };

  // Debounce file selection to prevent performance issues with rapid switching
  const fileSelectionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const selectFile = useCallback((filePathOrId: string) => {
    console.log("🎯 User selecting file:", filePathOrId);

    // Mark user interaction to prevent sync interference
    userInteractionRef.current = Date.now();

    // Log for debugging
    console.log(
      "🛡️ User interaction timestamp set:",
      userInteractionRef.current
    );

    // Clear previous timeout
    if (fileSelectionTimeoutRef.current) {
      clearTimeout(fileSelectionTimeoutRef.current);
    }

    // Debounce the actual file selection to prevent rapid switching issues
    fileSelectionTimeoutRef.current = setTimeout(() => {
      setFiles((prev) => {
        // Only update if selection actually changed to prevent unnecessary re-renders
        const currentActiveFile = prev.find((f) => f.isActive);
        const targetFile = prev.find(
          (f) => f.id === filePathOrId || f.path === filePathOrId
        );

        if (currentActiveFile === targetFile) {
          return prev; // No change needed
        }

        return prev.map((f) => ({
          ...f,
          isActive: f.id === filePathOrId || f.path === filePathOrId,
        }));
      });
    }, 50); // 50ms debounce - responsive but prevents rapid switching
  }, []);

  // Cleanup file selection timeout on unmount
  useEffect(() => {
    return () => {
      if (fileSelectionTimeoutRef.current) {
        clearTimeout(fileSelectionTimeoutRef.current);
      }
    };
  }, []);

  const renameFile = (filePathOrId: string) => {
    const file = files.find(
      (f) => f.id === filePathOrId || f.path === filePathOrId
    );
    if (!file) return;

    const newName = prompt("Enter new name:", file.name);
    if (!newName || newName === file.name) return;

    const language = getLanguageFromFileName(newName);
    setFiles((prev) =>
      prev.map((f) =>
        f.id === filePathOrId || f.path === filePathOrId
          ? { ...f, name: newName, language }
          : f
      )
    );
  };

  // moved to ./lib/editor-utils

  const updateFileContent = async (content: string | undefined) => {
    if (!activeFile || content === undefined) return;

    // Mark user interaction to prevent sync interference during typing
    userInteractionRef.current = Date.now();

    // Update local state immediately for responsive UI
    const updatedFiles = files.map((f) =>
      f.id === activeFile.id ? { ...f, content, timestamp: new Date() } : f
    );
    setFiles(updatedFiles);

    // The debounced sync to WebContainer will happen automatically via useEffect
  };

  const handleSendInput = async (input: string) => {
    try {
      await sendInput(input);
    } catch (err) {
      console.error("Failed to send input:", err);
    }
  };

  const handleSendControlKey = async (key: "C" | "Z" | "D") => {
    try {
      await sendControlKey(key);
    } catch (err) {
      console.error("Failed to send control key:", err);
    }
  };

  const samplePrompts = [
    "Create a new React component",
    "Create a web server with Express and HTML",
    "Write a function to fetch data from GitHub API",
    "Explain this code",
  ];
  const getMentionIcon = (language: string) => {
    if (language === "json") {
      return <FileJson className="h-3.5 w-3.5 text-amber-500" />;
    }
    if (language === "markdown" || language === "plaintext") {
      return <FileText className="h-3.5 w-3.5 text-slate-500" />;
    }
    return <FileCode2 className="h-3.5 w-3.5 text-blue-500" />;
  };

  return (
    <div
      className="relative h-screen w-full flex overflow-hidden ai-shell"
      style={{ backgroundColor: "var(--background)" }}
    >
      {(!isReady || isBootstrapping || projectGuard !== "valid") && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center"
          style={{
            backgroundColor: "var(--background)",
            color: "var(--foreground)",
          }}
        >
          {(() => {
            const phrases = [
              "Feeding the baby containers…",
              "Teaching tiny terminals to babble…",
              "Gathering crayons for your code…",
            ];
            const phrase =
              phrases[Math.floor(Date.now() / 3000) % phrases.length];
            return (
              <div className="ai-boot-card flex flex-col gap-3 rounded-md border px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="ai-boot-mark">
                    <Image
                      src="/icon.svg"
                      alt="Baby Cursor"
                      width={22}
                      height={22}
                      priority
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">
                      {(!isReady && "Starting runtime") ||
                        (isBootstrapping && "Setting up project") ||
                        (projectGuard !== "valid" && "Preparing projects")}
                    </div>
                    <div className="truncate text-xs opacity-70">{phrase}</div>
                  </div>
                </div>
                <div className="ai-boot-row">
                  <span className="ai-traffic-lights" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span className="flex items-center gap-2">
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    <span>
                      {(!isReady && "Starting runtime") ||
                        (isBootstrapping && "Booting environment") ||
                        "Preparing..."}
                    </span>
                  </span>
                </div>
              </div>
            );
          })()}
        </div>
      )}
      {/* File Explorer */}
      {projectGuard === "valid" && showFileExplorer && (
        <div
          ref={leftSidebarRef}
          className="h-full border-r flex flex-col relative ai-panel ai-file-panel"
          style={{
            backgroundColor: "var(--sidebar-bg)",
            borderRightColor: "var(--sidebar-border)",
            width: `${leftSidebarWidth}px`,
          }}
        >
          <div
            className={`absolute top-0 right-0 w-1 h-full cursor-ew-resize transition-all z-10 ${
              isResizingLeft
                ? "bg-[var(--sidebar-border)] opacity-100"
                : "hover:bg-[var(--sidebar-border)] hover:opacity-80"
            } ai-resize-handle ai-file-resize`}
            onMouseDown={handleLeftResizeStart}
            title="Drag to resize file explorer"
          />
          <div
            className="flex-shrink-0 h-8 px-2 border-b flex items-center justify-between"
            style={{
              backgroundColor: "var(--sidebar-header-bg)",
              borderBottomColor: "var(--sidebar-border)",
            }}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="h-6 w-6 rounded-sm flex items-center justify-center hover:bg-[var(--sidebar-hover-bg)]"
                title="New file"
                style={{ color: "var(--sidebar-text-secondary)" }}
                onClick={() => createNewFile()}
              >
                <FilePlus2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                className="h-6 w-6 rounded-sm flex items-center justify-center hover:bg-[var(--sidebar-hover-bg)]"
                title="New folder"
                style={{ color: "var(--sidebar-text-secondary)" }}
                onClick={() => createNewFolder()}
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="text-[10px] font-semibold uppercase tracking-[0.08em]"
                style={{ color: "var(--sidebar-text-secondary)" }}
              >
                Workspace
              </span>
              <span
                className="rounded-sm border px-1.5 py-0.5 text-[10px] leading-none"
                style={{
                  borderColor: "var(--sidebar-border)",
                  color: "var(--sidebar-text-secondary)",
                }}
              >
                {files.length}
              </span>
            </div>
          </div>
          {/* File Explorer Header */}
          <div
            className="flex-shrink-0 px-3 py-1.5 border-b flex items-center justify-between"
            style={{
              backgroundColor: "var(--sidebar-header-bg)",
              borderBottomColor: "var(--sidebar-border)",
            }}
          >
            <div
              className="text-[11px] font-semibold tracking-wide uppercase"
              style={{ color: "var(--sidebar-text)" }}
            >
              Explorer
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowFileExplorer(false)}
                type="button"
                className="p-1.5 text-xs rounded-sm transition-colors hover:bg-[var(--sidebar-hover-bg)]"
                title="Hide Explorer"
                style={{ color: "var(--sidebar-text)" }}
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Folder Tree */}
          <div className="flex-1 overflow-hidden p-2">
            <FolderTree
              items={folderTree}
              theme={theme}
              isSystemFolder={isSystemFolder}
              toggleFolderExpansion={toggleFolderExpansion}
              selectFile={selectFile}
              createNewFile={createNewFile}
              createNewFolder={createNewFolder}
              deleteFolder={deleteFolder}
              deleteFile={deleteFile}
              renameFile={renameFile}
              dirtyPaths={dirtyPaths}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className="relative flex-1 h-full flex flex-col overflow-hidden min-w-0 ai-main-panel"
        style={{
          maxWidth: `calc(100% - ${sidebarWidth}px - ${
            showFileExplorer ? leftSidebarWidth : 0
          }px)`,
        }}
      >
        {/* Editor Section */}
        <div
          className={`flex min-h-0 flex-col overflow-hidden ai-editor-shell ${
            showTerminal ? "flex-1" : "h-full"
          }`}
        >
          {/* Editor Header */}
          <div
            className="flex-shrink-0 border-b ai-toolbar"
            style={{
              backgroundColor: "var(--sidebar-header-bg)",
              borderBottomColor: "var(--sidebar-border)",
            }}
          >
            <div
              className="h-8 px-2 border-b flex items-center justify-between gap-2"
              style={{ borderBottomColor: "var(--sidebar-border)" }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {!showFileExplorer && (
                  <button
                    type="button"
                    className="h-6 w-6 rounded-sm flex items-center justify-center hover:bg-[var(--sidebar-hover-bg)]"
                    onClick={() => setShowFileExplorer(true)}
                    title="Show explorer"
                    style={{ color: "var(--sidebar-text-secondary)" }}
                  >
                    <PanelLeft className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="ai-editor-tab h-6 min-w-0 rounded-sm border px-2.5 text-[11px]">
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--sidebar-text-secondary)]" />
                  <span className="truncate">
                    {activeFile?.name || "Untitled"}
                  </span>
                  {activeHasPendingChanges && (
                    <span
                      className="ml-1 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: "var(--ai-warning)" }}
                    />
                  )}
                </div>
                {syncingFromWebContainer.current && (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[var(--sidebar-text-secondary)]" />
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="h-6 w-6 rounded-sm flex items-center justify-center hover:bg-[var(--sidebar-hover-bg)]"
                  onClick={() => setShowTerminal(!showTerminal)}
                  title="Toggle terminal (Ctrl+`)"
                  style={{ color: "var(--sidebar-text-secondary)" }}
                >
                  <TerminalIcon className="h-3.5 w-3.5" />
                </button>
                <a
                  href="https://github.com/amalshaji/baby-cursor"
                  target="_blank"
                  rel="noreferrer"
                  title="Open repository"
                  className="h-6 w-6 rounded-sm flex items-center justify-center hover:bg-[var(--sidebar-hover-bg)]"
                  style={{ color: "var(--sidebar-text-secondary)" }}
                >
                  <Github className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
            <div className="ai-editor-meta-row h-8 px-3 flex items-center justify-between gap-3">
              <div
                className="ai-editor-path min-w-0 truncate font-mono text-[11px]"
                style={{ color: "var(--sidebar-text-secondary)" }}
              >
                {displayPath(activeFile?.path)}{" "}
                {activeFile?.path ? ">" : ""}
                {" "}
                <span style={{ color: "var(--sidebar-text)" }}>
                  {activeFile?.name}
                </span>
              </div>
              <div className="ai-editor-status-group flex shrink-0 items-center gap-1.5">
                {activeFile?.language && (
                  <span className="ai-status-chip">
                    {activeFile.language.toUpperCase()}
                  </span>
                )}
                <span className="ai-status-chip">{activeLineCount} lines</span>
                {activePendingEdit?.hunkCount ? (
                  <span className="ai-status-chip ai-status-chip-warning">
                    {activePendingEdit.hunkCount} hunks
                  </span>
                ) : null}
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4 flex items-center justify-center">
                    {isReady ? (
                      <div className="w-2 h-2 rounded-full bg-green-500"></div>
                    ) : error ? (
                      <div className="w-2 h-2 rounded-full bg-red-500"></div>
                    ) : (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    )}
                  </div>
                  <span
                    className="text-[10px]"
                    style={{ color: "var(--sidebar-text-secondary)" }}
                  >
                    {isReady ? "Ready" : error ? "Error" : "Starting"}
                  </span>
                </div>
                {activeProjectMeta && (
                  <span
                    className="ai-project-chip text-[10px] px-1.5 py-0.5 rounded-sm border"
                    style={{
                      color: "var(--sidebar-text-secondary)",
                      borderColor: "var(--sidebar-border)",
                    }}
                  >
                    {activeProjectMeta.name}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Code Editor */}
          <div className="flex-1 ai-editor-surface">
            {activeFile ? (
              (() => {
                const pending = getPendingForPath(activeFile.path);
                const editorPendingCode = pending?.pendingCode ?? null;
                const editorPendingInline = pending?.pendingInlineCode ?? null;
                const editorDiffBase = pending?.diffBase ?? null;
                return (
                  <CodeEditor
                    ref={codeEditorRef}
                    language={activeFile.language}
                    path={activeFile.path}
                    height="100%"
                    theme={theme === "light" ? "light" : "dark"}
                    bottomPadding={terminalHeight + 48}
                    onChange={updateFileContent}
                    value={activeFile.content}
                    pendingCode={editorPendingCode}
                    showDiff={
                      !!editorPendingCode && responseType === "generation"
                    }
                    diffBase={editorDiffBase}
                    diffRenderer="pierre"
                    onAcceptHunk={(hunkIndex) =>
                      handleAcceptHunk(activeFile.path, hunkIndex)
                    }
                    onRejectHunk={(hunkIndex) =>
                      handleRejectHunk(activeFile.path, hunkIndex)
                    }
                    onInlineEdit={handleInlineEdit}
                    pendingInlineCode={editorPendingInline}
                    onAcceptInlineEdit={handleAcceptInlineEdit}
                    onRejectInlineEdit={handleRejectInlineEdit}
                  />
                );
              })()
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                No file selected
              </div>
            )}
          </div>
        </div>

        <TerminalPane
          show={showTerminal}
          height={terminalHeight}
          onResizeStart={handleTerminalResizeStart}
          resizeHandleRef={terminalResizeRef}
          output={terminal.output}
          isReady={isReady}
          onSendInput={handleSendInput}
          onSendControlKey={handleSendControlKey}
          onToggle={() => setShowTerminal(false)}
          bottomPadding={40}
        />
      </div>

      <ProjectsDialog
        open={projectsDialogOpen}
        onClose={() => setProjectsDialogOpen(false)}
        disableClose={projectGuard !== "valid"}
      />

      {/* Chat Sidebar */}
      <div
        ref={sidebarRef}
        className="h-full border-l flex flex-col relative sidebar ai-panel ai-chat-panel"
        style={{
          width: `${sidebarWidth}px`,
          backgroundColor: "var(--sidebar-bg)",
          borderLeftColor: "var(--sidebar-border)",
          position: "fixed",
          right: 0,
          top: 0,
          bottom: 0,
          height: "100vh",
          zIndex: 30,
        }}
      >
        {/* Resize Handle */}
        <div
          ref={resizeRef}
            className={`absolute left-0 top-0 w-1 h-full cursor-ew-resize transition-all z-10 ${
              isResizing
                ? "bg-[var(--sidebar-border)] opacity-100"
                : "hover:bg-[var(--sidebar-border)] hover:opacity-80"
          } ai-resize-handle ai-chat-resize`}
          onMouseDown={handleResizeStart}
          title="Drag to resize sidebar"
        />
        {/* Header with controls */}
        <div
          className="flex-shrink-0 border-b sidebar-header ai-toolbar"
          style={{
            backgroundColor: "var(--sidebar-header-bg)",
            borderBottomColor: "var(--sidebar-border)",
          }}
        >
          <div className="ai-chat-header-row px-3 py-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div
                className="truncate text-[12px] font-semibold"
                style={{ color: "var(--sidebar-text)" }}
              >
                Baby Cursor
              </div>
              <div
                className="truncate font-mono text-[10px]"
                style={{ color: "var(--sidebar-text-secondary)" }}
              >
                {selectedModel} / {activeProjectMeta?.name ?? "workspace"}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <ThemeSwitcher />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={() => setProjectsDialogOpen(true)}
                    className="h-7 w-7 p-0"
                    size="sm"
                    variant="outline"
                    aria-label="Manage projects"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Manage Projects</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={handleNewChat}
                    className="h-7 w-7 p-0"
                    size="sm"
                    variant="default"
                    aria-label="New chat"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>New Chat</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div
          className="flex-shrink-0 border-b"
          style={{ borderBottomColor: "var(--sidebar-border)" }}
        >
          <div className="ai-tab-nav flex">
              <Button
                onClick={() => setActiveSidebarTab("assistant")}
                variant="ghost"
                className={`ai-tab-button flex-1 justify-center border-b-2 rounded-none text-xs ${
                  activeSidebarTab === "assistant"
                    ? "ai-tab-button-active border-[var(--ai-accent)]"
                    : "border-transparent"
                }`}
              >
              <MessageSquarePlus className="h-3.5 w-3.5 mr-1.5" />
              Agent
            </Button>
              <Button
                onClick={() => setActiveSidebarTab("preview")}
                disabled={!serverUrl}
                variant="ghost"
                className={`ai-tab-button flex-1 justify-center border-b-2 rounded-none text-xs disabled:opacity-50 disabled:cursor-not-allowed ${
                  activeSidebarTab === "preview"
                    ? "ai-tab-button-active border-[var(--ai-accent)]"
                    : "border-transparent"
                }`}
                title={!serverUrl ? "No server running" : "View live preview"}
              >
              <Eye className="h-4 w-4 mr-2" />
              Preview
            </Button>
          </div>
        </div>

        {/* Chat limit warning - only show when at limit and no header buttons */}
        {activityMessages.length >= 50 && activeSidebarTab === "assistant" && (
          <div className="flex-shrink-0 p-3 bg-orange-50 dark:bg-[#1a1a1a] border-b border-orange-600/50">
            <div className="text-orange-600 dark:text-orange-400 text-xs">
              Activity limit reached - consider starting a new chat for better
              performance
            </div>
          </div>
        )}

        {/* Baby Cursor Tab Content */}
        {activeSidebarTab === "assistant" && (
          <React.Fragment>
            {/* Activity Messages as Chat History */}
            <div ref={chatContainerRef} className="flex-1 px-2 py-1.5 overflow-hidden ai-chat-surface ai-chat-scroll">
              {activityMessages.length === 0 ? (
                <div className="ai-empty-state">
                  <div className="ai-empty-title">Ready for edits</div>
                  <div className="ai-empty-copy">
                    Describe the change and Baby Cursor will work through the
                    files.
                  </div>
                </div>
              ) : (
                <>
                  <div
                    ref={listOuterRef}
                    className="ai-chat-virtual-scroll h-full overflow-y-auto pr-1"
                    style={{
                      scrollBehavior: isAIGenerating ? "auto" : "smooth",
                    }}
                  >
                    <div
                      className="ai-chat-transcript pb-1"
                      style={{
                        height: `${chatVirtualizer.getTotalSize()}px`,
                        position: "relative",
                        width: "100%",
                      }}
                    >
                      {virtualMessages.map((virtualMessage) => {
                      const index = virtualMessage.index;
                      const message = filteredMessages[index];
                      if (!message) return null;
                      const prev = filteredMessages[index - 1];
                      const showHeader =
                        message.type === "user" ||
                        !prev ||
                        prev.type === "user";
                      const messageContent =
                        typeof message.content === "string"
                          ? message.content
                          : JSON.stringify(message.content);
                      const contentForRender = messageContent;
                      const isStreamingActivity =
                        isAIGenerating &&
                        index === filteredMessages.length - 1;
                      return (
                        <div
                          key={virtualMessage.key}
                          ref={chatVirtualizer.measureElement}
                          data-index={virtualMessage.index}
                          className="ai-chat-virtual-row"
                          style={{
                            left: 0,
                            position: "absolute",
                            top: 0,
                            transform: `translateY(${virtualMessage.start}px)`,
                            width: "100%",
                          }}
                        >
                          <div
                            className={`ai-message-frame-${message.type} flex flex-col py-1.5`}
                          >
                            {message.type === "user" ? (
                              <Message from="user" className="ai-message ai-message-user mb-2">
                                <div className="ai-message-meta ai-user-meta mb-1.5 flex items-center gap-1.5 self-end">
                                  <span className="text-[11px] font-medium">
                                    You
                                  </span>
                                  <span className="text-[10px]">
                                    •
                                  </span>
                                  <span className="text-[10px]">
                                    {message.timestamp.toLocaleTimeString()}
                                  </span>
                                </div>
                                <MessageContent className="ai-chat-bubble ai-user-bubble p-2.5">
                                  <div className="flex items-center gap-2">
                                    <div className="text-[12px] leading-5 flex-1">
                                      {messageContent}
                                    </div>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          onClick={() =>
                                            rollbackToMessage(message.id)
                                          }
                                          variant="ghost"
                                          size="sm"
                                          className="ai-rollback-button h-6 w-6 p-0"
                                        >
                                          <Undo2 className="h-3 w-3" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        Restore to here
                                      </TooltipContent>
                                    </Tooltip>
                                  </div>
                                </MessageContent>
                              </Message>
                            ) : (
                              <Message from="assistant" className="ai-message ai-message-assistant">
                                {showHeader ? (
                                  <div className="ai-message-meta ai-assistant-meta mb-1.5 flex items-center gap-1.5">
                                    <span className="text-[11px] font-medium">
                                      Baby Cursor
                                    </span>
                                    <span className="text-[10px]">
                                      •
                                    </span>
                                    <span className="text-[10px]">
                                      {message.timestamp.toLocaleTimeString()}
                                    </span>
                                  </div>
                                ) : null}

                                {message.assistantType === "activity" ? (
                                  <div className="ai-activity-stack mb-1 w-full">
                                    {message.activityType === "reasoning" ? (
                                      <Reasoning
                                        defaultOpen={false}
                                        isStreaming={
                                          isStreamingActivity
                                        }
                                        className="ai-reasoning-shell"
                                      >
                                        <MessageResponse
                                          className="ai-response-reasoning"
                                          smooth={isStreamingActivity}
                                        >
                                          {messageContent}
                                        </MessageResponse>
                                      </Reasoning>
                                    ) : message.activityType === "message" ? (
                                      <MessageResponse
                                        className="ai-response-normal"
                                        smooth={isStreamingActivity}
                                      >
                                        {messageContent}
                                      </MessageResponse>
                                    ) : message.activityType === "tool_call" ? (
                                      (() => {
                                        const rawToolName = String(
                                          message.activityData?.toolName || "tool"
                                        );
                                        const isRunning =
                                          message.activityData?.isDone === false;
                                        const input = message.activityData?.input;
                                        const displayToolName =
                                          messageContent &&
                                          messageContent.trim() &&
                                          messageContent.trim() !== rawToolName
                                            ? messageContent.trim()
                                            : getToolDisplayName(rawToolName, input);

                                        let command = "";
                                        if (rawToolName === "runCommand" && input) {
                                          try {
                                            const parsedInput =
                                              typeof input === "string"
                                                ? JSON.parse(input)
                                                : input;
                                            command = String(
                                              (
                                                parsedInput as {
                                                  command?: string;
                                                }
                                              )?.command || ""
                                            );
                                          } catch {}
                                        }

                                        return (
                                          <div className="ai-tool-call-row rounded-md px-2.5 py-2">
                                            <div className="flex items-center gap-2 text-xs">
                                              {isRunning ? (
                                                <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[var(--sidebar-text-secondary)]" />
                                              ) : (
                                                <span className="ai-tool-call-dot inline-block h-2 w-2 rounded-full" />
                                              )}
                                              <span className="text-[var(--sidebar-text)]">
                                                {displayToolName}
                                              </span>
                                            </div>
                                            {command ? (
                                              <div className="mt-1 text-[10px] text-[var(--sidebar-text-secondary)]">
                                                Command:{" "}
                                                <span className="ai-inline-command rounded px-1 font-mono">
                                                  {command.length > 50
                                                    ? `${command.substring(0, 50)}...`
                                                    : command}
                                                </span>
                                              </div>
                                            ) : null}
                                          </div>
                                        );
                                      })()
                                    ) : message.activityType === "tool_result" ? (
                                      (() => {
                                        const rawToolName = String(
                                          message.activityData?.toolName || "tool"
                                        );
                                        const input = message.activityData?.input;
                                        const displayToolName =
                                          messageContent &&
                                          messageContent.trim() &&
                                          messageContent.trim() !== rawToolName
                                            ? messageContent.trim()
                                            : getToolDisplayName(rawToolName, input);
                                        const success =
                                          message.activityData?.success !== false;
                                        return (
                                          <Tool
                                            status={
                                              success
                                                ? "output-available"
                                                : "output-error"
                                            }
                                            toolName={displayToolName}
                                          >
                                            <ToolOutput>
                                              <MessageResponse className="ai-response-tool">
                                                {messageContent}
                                              </MessageResponse>
                                            </ToolOutput>
                                          </Tool>
                                        );
                                      })()
                                    ) : (
                                      <MessageResponse className="ai-response-normal">
                                        {messageContent}
                                      </MessageResponse>
                                    )}
                                  </div>
                                ) : message.assistantType === "error" ? (
                                  <div className="ai-error-message rounded-md border p-3">
                                    <div className="text-[12px]">
                                      {messageContent}
                                    </div>
                                  </div>
                                ) : (
                                  <MessageContent className="ai-assistant-bubble rounded-md">
                                    {message.assistantType === "summary" &&
                                    message.activityType === "summary" ? (
                                      <div
                                        className="ai-summary-label mb-2 flex items-center gap-2 pb-1.5"
                                      >
                                        <span
                                          className="text-[11px] font-medium uppercase"
                                        >
                                          Summarizing the changes
                                        </span>
                                      </div>
                                    ) : null}
                                    <MessageResponse className="ai-response-normal">
                                      {contentForRender}
                                    </MessageResponse>
                                  </MessageContent>
                                )}
                              </Message>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Suggested Commands - Hidden when using new activity display */}
                  {false && canShowCommands && suggestedCommands.length > 0 && (
                    <div
                      className="border rounded-md p-3"
                      style={{
                        backgroundColor:
                          theme === "dark" ? "#1a1a1a" : "#ffffff",
                        borderColor: theme === "dark" ? "#3e3e3e" : "#e5e7eb",
                      }}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-900 dark:text-[#cccccc]">
                            Commands
                          </span>
                          <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                            Suggested by baby cursor
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-6 px-2 text-xs"
                            onClick={() => setSuggestedCommands([])}
                          >
                            Reject
                          </Button>
                          <Button
                            onClick={() => {
                              if (!isReady) {
                                setShouldRunCommandsWhenReady(true);
                                setShowTerminal(true);
                              } else {
                                void runSuggestedCommands();
                              }
                            }}
                            disabled={isExecutingCommands}
                            size="sm"
                            className="h-6 px-2 text-xs"
                          >
                            {isExecutingCommands
                              ? "Running…"
                              : isReady
                              ? "Accept & Run"
                              : "Accept & Queue"}
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {suggestedCommands.map((c, idx) => (
                          <div
                            key={`${idx}-${c.command}`}
                            className="p-2 rounded border"
                            style={{
                              backgroundColor:
                                theme === "dark" ? "#252526" : "#ffffff",
                              borderColor:
                                theme === "dark" ? "#3e3e3e" : "#e5e7eb",
                            }}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2">
                                {commandStatuses[idx] === "running" && (
                                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                )}
                                {commandStatuses[idx] === "done" && (
                                  <span
                                    title="Done"
                                    className="w-2 h-2 rounded-full bg-green-500"
                                  ></span>
                                )}
                                {commandStatuses[idx] === "error" && (
                                  <span
                                    title="Error"
                                    className="w-2 h-2 rounded-full bg-red-500"
                                  ></span>
                                )}
                                {(!commandStatuses[idx] ||
                                  commandStatuses[idx] === "pending") && (
                                  <span
                                    title="Pending"
                                    className="w-2 h-2 rounded-full bg-gray-400"
                                  ></span>
                                )}
                                <div className="text-xs text-gray-600 dark:text-[#9a9a9a]">
                                  {c.label}
                                </div>
                              </div>
                              <Button
                                onClick={() => runSingleCommand(idx)}
                                disabled={
                                  isExecutingCommands ||
                                  commandStatuses[idx] === "running"
                                }
                                variant="outline"
                                size="sm"
                                className="ml-2 text-[10px]"
                                title="Run this command"
                              >
                                Run
                              </Button>
                            </div>
                            <pre className="text-xs overflow-x-auto">
                              <code
                                style={{
                                  fontFamily:
                                    'var(--font-geist-mono), "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
                                }}
                              >
                                {c.command}
                              </code>
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  </div>
                  {!isChatAtEnd ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="ai-latest-button"
                      onClick={() => scrollChatToEnd("smooth")}
                      aria-label="Jump to latest message"
                    >
                      <ArrowDownToLine className="h-3 w-3" />
                      <span>Latest</span>
                    </Button>
                  ) : null}
                </>
              )}
            </div>
            {/* Batch Accept/Reject UI */}
            {pendingFileUpdatesBatchId && (
              <div className="flex-shrink-0 px-4 pb-4 ai-pending-changes-wrap">
                  <div
                    className="p-3 border rounded-md"
                    style={{
                      backgroundColor: "var(--sidebar-message-bg)",
                      borderColor: "var(--sidebar-border)",
                  }}
                >
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
                    <span
                      className="text-sm font-medium"
                      style={{ color: "var(--sidebar-text)" }}
                    >
                      Pending Changes
                    </span>
                  </div>

                  <div className="mb-3">
                    {(() => {
                      // Primary source: pendingFileUpdates (set synchronously with all files)
                      const allBatchFiles = new Set<string>();

                      // Add files from pendingFileUpdates (this is the authoritative source)
                      pendingFileUpdates.forEach((fu) => {
                        const normPath = fu.path.startsWith("/")
                          ? fu.path
                          : `/${fu.path}`;
                        allBatchFiles.add(normPath);
                      });

                      // Also add any files from pendingFileEdits with the same batch ID
                      // (in case some files were added later or modified)
                      const batchFiles = pendingFileEdits.filter(
                        (p) => p.pendingBatchId === pendingFileUpdatesBatchId
                      );
                      batchFiles.forEach((f) => allBatchFiles.add(f.path));

                      const filesArray = Array.from(allBatchFiles);

                      return (
                        <>
                      <div
                        className="text-[13px] mb-2"
                        style={{ color: "var(--sidebar-text)" }}
                      >
                            {filesArray.length} file
                            {filesArray.length !== 1 ? "s" : ""} will be
                            modified:
                          </div>
                          <div className="space-y-1">
                            {filesArray.map((filePath, idx) => (
                              <div
                                key={idx}
                                className="text-[11px] px-2 py-1 rounded-md border"
                                style={{
                                  backgroundColor:
                                    theme === "dark" ? "#2a2a2a" : "#f5f5f5",
                                  borderColor: "var(--sidebar-border)",
                                  color: "var(--sidebar-text-secondary)",
                                }}
                              >
                                {displayPath(String(filePath))}
                              </div>
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={handleAcceptCode}
                      className="h-7 px-3 text-[11px]"
                    >
                      Accept All Changes
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={handleUndoCode}
                      className="h-7 px-3 text-[11px]"
                    >
                      Reject All Changes
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Sample Prompts - Show when no messages */}
            {activityMessages.length === 0 && (
              <div className="flex-shrink-0 px-4 pb-2 ai-suggestions-wrap">
                <div
                  className="ai-suggestions-label text-xs mb-2"
                  style={{ color: "var(--sidebar-text-secondary)" }}
                >
                  Suggested edits
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {samplePrompts.map((prompt, index) => (
                    <button
                      key={index}
                      onClick={() => handleSamplePrompt(prompt)}
                      className="ai-suggestion-pill px-3 py-1 text-[11px] rounded-md transition-colors border"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* Instructions Input - Moved to bottom */}
            <div
              ref={composerWrapRef}
              className="flex-shrink-0 p-2.5 border-t ai-composer-wrap"
              style={{ borderTopColor: "var(--sidebar-border)" }}
            >
              <div className="sidebar-input ai-composer-shell rounded-md border p-2">
                <div className="flex items-start gap-2 mb-1">
                  <div className="flex-1">
                    <Mention.Root
                      key={mentionResetKey}
                      className="w-full **:data-tag:rounded **:data-tag:bg-blue-200 **:data-tag:py-px **:data-tag:text-blue-950 dark:**:data-tag:bg-blue-800 dark:**:data-tag:text-blue-50"
                      onInputValueChange={(value) => {
                        if (instructionUpdateTimeout.current) {
                          clearTimeout(instructionUpdateTimeout.current);
                        }
                        instructionUpdateTimeout.current = setTimeout(() => {
                          setInstruction(value);
                        }, 120);
                      }}
                    >
                      <Mention.Input
                        placeholder="Tell Baby Cursor what to change..."
                        disabled={isAIGenerating}
                      className="sidebar-textarea ai-composer-input w-full h-11 bg-transparent text-[12px] leading-5 resize-none border-none outline-none"
                        onKeyDown={handleKeyDown}
                        asChild
                      >
                        <textarea ref={instructionRef} />
                      </Mention.Input>
                      <Mention.Portal>
                        <Mention.Content className="data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 relative z-50 min-w-[320px] max-w-[440px] overflow-hidden rounded-md border border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] p-1 shadow-md data-[state=closed]:animate-out data-[state=open]:animate-in">
                          {mentionData.length === 0 ? (
                            <div className="px-2 py-1.5 text-[11px] text-[var(--sidebar-text-secondary)]">
                              No files in this project
                            </div>
                          ) : (
                            mentionData.map((file) => (
                              <Mention.Item
                                key={file.id}
                                value={file.mentionValue}
                                label={file.mentionValue}
                                className="relative flex w-full cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 outline-hidden data-disabled:pointer-events-none data-highlighted:bg-[var(--sidebar-hover-bg)] data-disabled:opacity-50"
                              >
                                <div className="flex h-5 w-5 shrink-0 items-center justify-center">
                                  {getMentionIcon(file.language)}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[12px] leading-4 text-[var(--sidebar-text)]">
                                    {file.fileName}
                                  </div>
                                  <div className="truncate text-[10px] leading-4 text-[var(--sidebar-text-secondary)]">
                                    {file.parentPath}
                                  </div>
                                </div>
                              </Mention.Item>
                            ))
                          )}
                        </Mention.Content>
                      </Mention.Portal>
                    </Mention.Root>
                  </div>
                  {/* Only show accept/reject for individual file edits, not batch updates */}
                  {getPendingForPath(activeFile?.path)?.pendingCode != null &&
                    !pendingFileUpdatesBatchId && // Don't show for batch updates
                    responseType === "generation" && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          onClick={handleAcceptCode}
                          className="h-6 px-2 text-xs"
                        >
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={handleUndoCode}
                          className="h-6 px-2 text-xs"
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                </div>
                <div
                  className="ai-composer-footer flex items-center justify-between mt-1 pt-1.5 border-t"
                  style={{ borderTopColor: "var(--sidebar-border)" }}
                >
                  {isRecording ? (
                    /* Recording interface - flex row */
                    <div className="flex-1">
                      <div
                        className="flex items-center gap-2 p-2 border rounded-md"
                        style={{
                          backgroundColor: "var(--sidebar-message-bg)",
                          borderColor: "var(--sidebar-border)",
                        }}
                      >
                        <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />

                        <WaveformVisualizer
                          isRecording={isRecording}
                          waveformData={currentRecordingState.waveformData}
                          className="flex-1"
                        />

                        <span className="text-xs text-gray-500 min-w-[40px]">
                          {formatDuration(currentRecordingState.duration)}
                        </span>

                        <Button
                          onClick={async () => {
                            const transcribedText = await stopRecording();
                            if (transcribedText) {
                              handleTranscriptionComplete(transcribedText);
                            }
                          }}
                          size="sm"
                          disabled={isKeyboardRecording}
                          className="flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white disabled:opacity-60 text-xs"
                        >
                          <Square className="h-3 w-3" />
                          <span>Stop</span>
                        </Button>

                        {!isKeyboardRecording && (
                          <Button
                            onClick={cancelRecording}
                            variant="outline"
                            size="sm"
                            className="text-xs"
                          >
                            Cancel
                          </Button>
                        )}
                      </div>

                      {isKeyboardRecording && (
                        <div className="text-[10px] text-gray-400 text-center mt-1">
                          Hold {keyboardShortcut} to record
                        </div>
                      )}

                      {recordingError && (
                        <div className="text-xs text-red-600 text-center mt-1">
                          {recordingError}
                        </div>
                      )}
                    </div>
                  ) : isTranscribing ? (
                    /* Transcribing interface */
                    <div className="flex-1 flex justify-center">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled
                        className="flex items-center gap-1 text-xs"
                      >
                        <LoaderCircle className="h-3 w-3 animate-spin" />
                        <span>Transcribing...</span>
                      </Button>
                    </div>
                  ) : (
                    /* Normal interface */
                    <div className="ai-composer-action-row flex w-full items-center justify-between gap-1.5 min-w-0">
                      <div className="ai-composer-hints flex items-center gap-2 min-w-0">
                        <span className="ai-key-hint text-[10px] text-[var(--sidebar-text-secondary)]">
                          ⌘↵ to apply
                        </span>
                        <span className="ai-model-hint text-[10px] text-[var(--sidebar-text-secondary)]">
                          gpt-oss-120b
                        </span>
                      </div>
                      <div className="ai-composer-actions flex items-center gap-1.5">
                      <Button
                        onClick={() =>
                          isAIGenerating
                            ? stopActiveGeneration("manual")
                            : handleSubmit()
                        }
                        disabled={!isAIGenerating && !instruction.trim()}
                        size="sm"
                        className="ai-primary-action flex-shrink-0 h-7 px-3 text-[11px]"
                      >
                        {isAIGenerating ? (
                          <>
                            <Square className="h-3 w-3 mr-1" />
                            Stop
                          </>
                        ) : (
                          <>
                            <SendHorizontal className="h-3 w-3 mr-1" />
                            <span className="text-[11px]">Apply</span>
                          </>
                        )}
                      </Button>

                      {speechSupported ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              onClick={async () => {
                                await startRecording();
                              }}
                              variant="outline"
                              size="sm"
                              disabled={isAIGenerating}
                              className="ai-icon-action h-7 w-7 p-0"
                              aria-label={`Record (${keyboardShortcut})`}
                            >
                              <Mic className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            Record ({keyboardShortcut})
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled
                              className="ai-icon-action h-7 w-7 p-0"
                              aria-label="Record unavailable"
                            >
                              <MicOff className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            Speech recording not supported in this browser
                          </TooltipContent>
                        </Tooltip>
                      )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </React.Fragment>
        )}

        {/* Preview Tab Content */}
        {activeSidebarTab === "preview" && serverUrl && (
          <div className="flex-1 flex flex-col min-h-0 p-4 ai-preview-panel">
            <WebPreview defaultUrl={serverUrl} className="flex-1 min-h-0">
              <WebPreviewNavigation>
                <WebPreviewUrl placeholder="" />
                <WebPreviewNavigationButton
                  tooltip="Refresh preview"
                  onClick={() => {
                    const iframe = document.querySelector(
                      'iframe[title="Preview"]'
                    ) as HTMLIFrameElement | null;
                    if (iframe) iframe.src = iframe.src;
                  }}
                >
                  <RotateCw className="h-4 w-4" />
                </WebPreviewNavigationButton>
              </WebPreviewNavigation>
              <WebPreviewBody className="border-t" />
              <WebPreviewConsole />
            </WebPreview>
          </div>
        )}
      </div>
      <ConfirmDialog
        state={confirmDialog}
        onClose={() => setConfirmDialog(null)}
      />
      <ErrorDialog
        state={errorDialog}
        onClose={() => setErrorDialog(null)}
        onFix={(command, output) => {
          const errorMessage = `Fix this command error:\n\nCommand: ${command}\n\nOutput:\n${output}`;
          setInstruction(errorMessage);
          setErrorDialog(null);
          setTimeout(() => {
            handleSubmit(errorMessage);
          }, 100);
        }}
      />
    </div>
  );
}
