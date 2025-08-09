"use client";

import { WebPreview, WebPreviewBody, WebPreviewConsole, WebPreviewNavigation, WebPreviewNavigationButton, WebPreviewUrl } from "@/components/ai-elements/web-preview";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import * as Mention from "@diceui/mention";
import { Eye, LoaderCircle, RotateCw, TerminalIcon, Undo2, FileEdit, Search, Zap, FileText } from "lucide-react";
import Image from "next/image";
import React, { useEffect, useRef, useState } from "react";
import type { MonacoMarker } from "./components/CodeEditor";
import CodeEditor, { type CodeEditorRef } from "./components/CodeEditor";
import MarkdownRenderer from "./components/MarkdownRenderer";
import Terminal from "./components/Terminal";
import ThemeSwitcher from "./components/ThemeSwitcher";
import { useTheme } from "./contexts/ThemeContext";
import { useWebContainer } from "./hooks/useWebContainer";

interface ChatMessage {
  id: string;
  type: "user" | "assistant";
  content: string;
  timestamp: Date;
  assistantType?: 'summary' | 'activity';
  activities?: AgentActivity[];
}

interface SuggestedCommand {
  label: string;
  command: string;
}


interface FileUpdate {
  path: string;
  content: string;
}

interface AgentActivity {
  id: string;
  type: 'file_edit' | 'file_lint' | 'commands' | 'summary';
  timestamp: Date;
  data: any;
}

interface FileEditActivity {
  type: 'file_edit';
  filePath: string;
  fileName: string;
  diffCount: { added: number; removed: number };
  status: 'pending' | 'completed' | 'error';
}

interface FileLintActivity {
  type: 'file_lint';
  filePath: string;
  fileName: string;
  errorCount: number;
  status: 'pending' | 'completed' | 'error';
}

interface CommandsActivity {
  type: 'commands';
  commands: SuggestedCommand[];
  status: 'pending' | 'accepted' | 'rejected';
}

interface SummaryActivity {
  type: 'summary';
  content: string;
  status: 'completed';
}


interface File {
  id: string;
  name: string;
  content: string;
  language: string;
  isActive: boolean;
  timestamp: Date;
  path: string; // Full path including folders (e.g., "/src/components/Button.tsx")
  lastAcceptedContent?: string; // Tracks last accepted content for reliable rollback
}

interface FolderTreeItem {
  name: string;
  path: string;
  type: 'file' | 'folder';
  isExpanded?: boolean;
  children?: FolderTreeItem[];
  file?: File; // Reference to actual file data if type is 'file'
}

interface Checkpoint {
  id: string;
  files: File[];
  chatHistory: ChatMessage[];
  timestamp: Date;
  description: string;
}

// Extract files mentioned in the instruction by matching likely file path patterns
function extractMentionedFiles(instruction: string, allFiles: File[]): File[] {
  if (!instruction) return [];
  const candidates = new Set<string>();
  const filePattern = /[A-Za-z0-9_./-]+\.(?:tsx|ts|jsx|js|css|scss|sass|html|json|md|mjs|cjs|svg|yaml|yml|toml|env)/g;
  let match: RegExpExecArray | null;
  while ((match = filePattern.exec(instruction)) !== null) {
    candidates.add(match[0]);
  }
  const found: File[] = [];
  const seenIds = new Set<string>();
  for (const cand of candidates) {
    const byPath = allFiles.find((f) => f.path.endsWith(cand));
    const byName = allFiles.find((f) => f.name === cand);
    const file = byPath || byName;
    if (file && !seenIds.has(file.id)) {
      seenIds.add(file.id);
      found.push(file);
    }
  }
  return found;
}

// Calculate diff counts between old and new content
function calculateDiffCounts(oldContent: string, newContent: string): { added: number; removed: number } {
  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');

  // Simple line-based diff calculation
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);

  let added = 0;
  let removed = 0;

  for (const line of newLines) {
    if (!oldSet.has(line)) added++;
  }

  for (const line of oldLines) {
    if (!newSet.has(line)) removed++;
  }

  return { added, removed };
}

// Helper functions for activity display
const getStatusVariant = (status: string) => {
  switch (status) {
    case 'completed': return 'success';
    case 'pending': return 'pending';
    case 'error': return 'error';
    case 'accepted': return 'success';
    case 'rejected': return 'secondary';
    default: return 'secondary';
  }
};

const getIcon = (type: string) => {
  switch (type) {
    case 'file_edit': return <FileEdit className="h-3 w-3" />;
    case 'file_lint': return <Search className="h-3 w-3" />;
    case 'commands': return <Zap className="h-3 w-3" />;
    case 'summary': return <FileText className="h-3 w-3" />;
    default: return <FileText className="h-3 w-3" />;
  }
};

// Component for rendering activity pills
function ActivityPill({ activity }: { activity: AgentActivity }) {

  if (activity.type === 'file_edit') {
    const data = activity.data as FileEditActivity;
    return (
      <div className="inline-flex items-center gap-2">
        <Badge variant="outline" className="gap-1.5">
          {getIcon(activity.type)}
          <span>{data.fileName}</span>
          <Badge variant="success" className="px-1 py-0 text-[10px] ml-1">
            +{data.diffCount.added}
          </Badge>
          {data.diffCount.removed > 0 && (
            <Badge variant="error" className="px-1 py-0 text-[10px] ml-1">
              -{data.diffCount.removed}
            </Badge>
          )}
        </Badge>
      </div>
    );
  }

  if (activity.type === 'file_lint') {
    const data = activity.data as FileLintActivity;
    return (
      <div className="inline-flex items-center gap-2">
        <Badge variant={getStatusVariant(data.status) as any} className="gap-1.5">
          {getIcon(activity.type)}
          <span>{data.fileName}</span>
          {data.errorCount > 0 && (
            <Badge variant="error" className="px-1 py-0 text-[10px] ml-1">
              {data.errorCount}
            </Badge>
          )}
        </Badge>
      </div>
    );
  }

  if (activity.type === 'commands') {
    const data = activity.data as CommandsActivity;
    return (
      <div className="inline-flex items-center gap-2">
        <Badge variant={getStatusVariant(data.status) as any} className="gap-1.5">
          {getIcon(activity.type)}
          <span>Commands</span>
        </Badge>
      </div>
    );
  }

  if (activity.type === 'summary') {
    return (
      <div className="inline-flex items-center gap-2">
        <Badge variant="success" className="gap-1.5">
          {getIcon(activity.type)}
          <span>Summary</span>
        </Badge>
      </div>
    );
  }


  return null;
}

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
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [discoveredDirectories, setDiscoveredDirectories] = useState<Set<string>>(new Set());
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [pendingFileUpdates, setPendingFileUpdates] = useState<FileUpdate[]>([]);
  const [showFileExplorer, setShowFileExplorer] = useState(false);
  const [leftSidebarWidth, setLeftSidebarWidth] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("baby-cursor-left-sidebar-width");
      return saved ? parseInt(saved, 10) : 280;
    }
    return 280;
  });
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("baby-cursor-sidebar-width");
      return saved ? parseInt(saved, 10) : 320;
    }
    return 320;
  });
  const [isResizing, setIsResizing] = useState(false);
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [terminalHeight, setTerminalHeight] = useState(200);
  const [isResizingTerminal, setIsResizingTerminal] = useState(false);
  const [responseType, setResponseType] = useState<string>("explanation");
  const [pendingInlineCode, setPendingInlineCode] = useState<string | null>(null);
  const [diffBaseContent, setDiffBaseContent] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState("gpt-oss-120b");
  const [instruction, setInstruction] = useState("");
  const [response, setResponse] = useState("");
  // File mention data for instructions textarea
  const [mentionData, setMentionData] = useState<Array<{ id: string; name: string }>>([]);
  const [suggestedCommands, setSuggestedCommands] = useState<SuggestedCommand[]>([]);
  const [canShowCommands, setCanShowCommands] = useState<boolean>(false);
  const [isExecutingCommands, setIsExecutingCommands] = useState(false);
  const [shouldRunCommandsWhenReady, setShouldRunCommandsWhenReady] = useState(false);
  const [pendingSummary, setPendingSummary] = useState<string | null>(null);

  // Helper function to show pending summary
  const showPendingSummary = () => {
    if (pendingSummary) {
      const summaryMessage: ChatMessage = {
        id: `summary-${Date.now()}`,
        type: "assistant",
        content: pendingSummary,
        timestamp: new Date(),
        assistantType: 'summary',
      };
      setChatHistory((prev) => [...prev, summaryMessage]);
      setPendingSummary(null);
    }
  };
  const [commandStatuses, setCommandStatuses] = useState<('pending' | 'running' | 'done' | 'error')[]>([]);
  const [queuedSingleCommandIndex, setQueuedSingleCommandIndex] = useState<number | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description?: string;
    onConfirm?: () => void;
  } | null>(null);
  const [errorDialog, setErrorDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    command: string;
    output: string;
  } | null>(null);
  const [lastCommandOutput, setLastCommandOutput] = useState<string>('');
  const openConfirm = (
    title: string,
    description: string,
    onConfirm: () => void,
  ) => setConfirmDialog({ open: true, title, description, onConfirm });

  // Update mention data when files change
  useEffect(() => {
    const uniqueFiles = new Set<string>();
    for (const f of files) uniqueFiles.add(f.name);
    const data = Array.from(uniqueFiles).map(name => ({ id: name, name }));
    setMentionData(data);
  }, [files]);

  const [hasUsedInstructions, setHasUsedInstructions] = useState(false);
  const [activeSidebarTab, setActiveSidebarTab] = useState<'assistant' | 'preview'>('assistant');
  const chatContainerRef = useRef<HTMLDivElement>(null);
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
    deleteFile: deleteFileFromWebContainer,
    createDirectory,
    watchFileSystem,
  } = useWebContainer();

  // Utility function to build folder tree from files and discovered directories
  const buildFolderTree = (fileList: File[], directories: Set<string>): FolderTreeItem[] => {
    const tree: FolderTreeItem[] = [];
    const pathMap = new Map<string, FolderTreeItem>();

    // First, create folder structure from discovered directories
    directories.forEach(dirPath => {
      const pathParts = dirPath.split('/').filter(part => part !== '');
      let currentPath = '';
      let currentLevel = tree;

      pathParts.forEach((part) => {
        currentPath = currentPath ? `${currentPath}/${part}` : `/${part}`;

        let existingItem = pathMap.get(currentPath);

        if (!existingItem) {
          const newItem: FolderTreeItem = {
            name: part,
            path: currentPath,
            type: 'folder',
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
    fileList.forEach(file => {
      const pathParts = file.path.split('/').filter(part => part !== '');
      let currentPath = '';
      let currentLevel = tree;

      pathParts.forEach((part, index) => {
        currentPath = currentPath ? `${currentPath}/${part}` : `/${part}`;
        const isFile = index === pathParts.length - 1;

        let existingItem = pathMap.get(currentPath);

        if (!existingItem) {
          const newItem: FolderTreeItem = {
            name: part,
            path: currentPath,
            type: isFile ? 'file' : 'folder',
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
        return a.type === 'folder' ? -1 : 1; // Folders first
      }
      return a.name.localeCompare(b.name);
    });
  };

  // Update folder tree whenever files or directories change and broadcast to layout sidebar
  React.useEffect(() => {
    const tree = buildFolderTree(files, discoveredDirectories);
    setFolderTree(tree);
    try {
      window.dispatchEvent(new CustomEvent('app:folder-tree', { detail: { items: tree } }));
      const active = files.find((f) => f.isActive);
      if (active) {
        window.dispatchEvent(new CustomEvent('app:active-file', { detail: { path: active.path } }));
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, discoveredDirectories, expandedFolders]);

  // Listen for sidebar actions (selection and file ops)
  React.useEffect(() => {
    const handleSelectFile = (e: Event) => {
      const ce = e as CustomEvent<{ path?: string }>; const path = ce.detail?.path;
      if (!path) return; const file = filesRef.current.find((f) => f.path === path);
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
        const normalized = target.startsWith('/') ? target : `/${target}`;
        try { if (webcontainer && isReady) { await createDirectory(normalized); } setExpandedFolders(prev => new Set([...prev, normalized])); } catch { }
      })();
    };
    const handleDeleteFile = (e: Event) => {
      const ce = e as CustomEvent<{ path?: string }>; const path = ce.detail?.path;
      if (!path) return; const file = filesRef.current.find((f) => f.path === path);
      if (file) void deleteFile(file.id);
    };
    const handleDeleteFolder = (e: Event) => {
      const ce = e as CustomEvent<{ folderPath?: string }>; const folderPath = ce.detail?.folderPath;
      if (folderPath) void deleteFolder(folderPath);
    };
    window.addEventListener('app:select-file', handleSelectFile);
    window.addEventListener('app:create-file', handleCreateFile);
    window.addEventListener('app:create-folder', handleCreateFolder);
    window.addEventListener('app:delete-file', handleDeleteFile);
    window.addEventListener('app:delete-folder', handleDeleteFolder);
    return () => {
      window.removeEventListener('app:select-file', handleSelectFile);
      window.removeEventListener('app:create-file', handleCreateFile);
      window.removeEventListener('app:create-folder', handleCreateFolder);
      window.removeEventListener('app:delete-file', handleDeleteFile);
      window.removeEventListener('app:delete-folder', handleDeleteFolder);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, webcontainer]);

  // Folder management functions
  const toggleFolderExpansion = (folderPath: string) => {
    setExpandedFolders(prev => {
      const newSet = new Set(prev);
      if (newSet.has(folderPath)) {
        newSet.delete(folderPath);
      } else {
        newSet.add(folderPath);
      }
      return newSet;
    });
  };

  const createNewFolder = async () => {
    const folderPath = prompt("Enter folder path (e.g., 'src' or 'src/components'):");
    if (!folderPath) return;

    try {
      const normalizedPath = folderPath.startsWith('/') ? folderPath : `/${folderPath}`;

      if (webcontainer && isReady) {
        await createDirectory(normalizedPath);
      }

      // Add to expanded folders so it's visible
      setExpandedFolders(prev => new Set([...prev, normalizedPath]));
    } catch (err) {
      console.error("Failed to create folder:", err);
      alert("Failed to create folder");
    }
  };

  // Helper function to check if a folder is a system/dependency folder
  const isSystemFolder = (folderName: string): boolean => {
    return ['node_modules', 'dist', 'build', '.next', '.git', '__pycache__'].includes(folderName);
  };

  // Auto-scroll to bottom when chat history changes or when loading
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop =
        chatContainerRef.current.scrollHeight;
    }
  }, [chatHistory, isLoading, response]);

  // Auto-focus instructions editor after first use
  useEffect(() => {
    if (hasUsedInstructions && instructionRef.current && !isLoading) {
      instructionRef.current.focus();
    }
  }, [hasUsedInstructions, isLoading]);

  // Handle sidebar resizing
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing || !sidebarRef.current) return;

      const containerRect =
        sidebarRef.current.parentElement?.getBoundingClientRect();
      if (!containerRect) return;

      const newWidth = containerRect.right - e.clientX;
      const minWidth = 240;
      // Keep at least some space for the main editor area
      const minMainWidth = 320;
      const maxWidth = Math.max(minWidth, containerRect.width - minMainWidth);

      setSidebarWidth(Math.max(minWidth, Math.min(maxWidth, newWidth)));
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
      const containerRect = sidebarRef.current.parentElement?.getBoundingClientRect();
      if (!containerRect) return;
      const minWidth = 240;
      const minMainWidth = 320;
      const maxWidth = Math.max(minWidth, containerRect.width - minMainWidth);
      setSidebarWidth((prev) => Math.min(prev, maxWidth));
    };
    clampWidth();
    window.addEventListener('resize', clampWidth);
    return () => window.removeEventListener('resize', clampWidth);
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
      const minWidth = 200;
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

  // Get current active file
  const activeFile = files.find((f) => f.isActive) || files[0];

  // Sync state management
  const syncingFromWebContainer = useRef(false);
  const syncToWebContainerTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const userInteractionRef = useRef<number>(0);
  const filesRef = useRef<File[]>([]);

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
          const pathParts = file.path.split('/');
          if (pathParts.length > 2) { // More than just /filename
            const dirPath = pathParts.slice(0, -1).join('/');
            try {
              await createDirectory(dirPath);
            } catch (createErr) {
              // Directory might already exist, ignore error
              console.debug(`Directory ${dirPath} might already exist:`, createErr);
            }
          }

          await writeFile(file.path, file.content);
        }
        console.log('📝 Synced to WebContainer:', filesToSync.map(f => f.path));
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
  const scanDirectoryRecursively = async (dirPath: string = '/', files: File[], existingFiles: File[], directories: Set<string>): Promise<File[]> => {
    try {
      const entries = await listDirectory(dirPath);

      for (const entry of entries) {
        const fullPath = dirPath === '/' ? `/${entry.name}` : `${dirPath}/${entry.name}`;

        if (entry.type === 'file') {
          try {
            const content = await readFile(fullPath);
            const language = getLanguageFromFileName(entry.name);
            const existingFile = existingFiles.find(f => f.path === fullPath);

            if (existingFile) {
              // Update existing file only if content has changed, but preserve isActive state
              if (existingFile.content !== content) {
                files.push({
                  ...existingFile,
                  content,
                  timestamp: new Date(),
                  isActive: existingFile.isActive
                });
              } else {
                files.push(existingFile);
              }
            } else {
              // Add new file - NEVER make it active during sync
              files.push({
                id: `wc-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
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
              if (err.message.includes('ENOENT') || err.message.includes('no such file')) {
                console.debug(`File ${fullPath} was listed but couldn't be read (likely deleted or temporary file)`);
                continue;
              }
              console.warn(`Could not read file ${fullPath} from WebContainer:`, err.message);
            } else {
              console.warn(`Could not read file ${fullPath} from WebContainer:`, err);
            }
            // Try to preserve existing file if it exists
            const existingFile = existingFiles.find(f => f.path === fullPath);
            if (existingFile) {
              files.push(existingFile);
            }
          }
        } else if (entry.type === 'directory') {
          // Track discovered directories
          directories.add(fullPath);

          // Recursively scan subdirectories
          await scanDirectoryRecursively(fullPath, files, existingFiles, directories);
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
      console.debug(`⏭️ Skipping WebContainer->local sync - user active (${timeSinceUserInteraction}ms ago)`);
      return;
    }

    console.log(`🔄 Syncing WebContainer->local, user last active: ${timeSinceUserInteraction}ms ago`);
    syncingFromWebContainer.current = true;
    try {
      // Use the latest files snapshot to avoid stale state
      const currentFiles = filesRef.current;
      const currentActiveFile = currentFiles.find(f => f.isActive);
      const currentActiveFilePath = currentActiveFile?.path;

      // Recursively scan all directories
      const newFiles: File[] = [];
      const newDirectories = new Set<string>();
      await scanDirectoryRecursively('/', newFiles, currentFiles, newDirectories);

      // Update discovered directories
      setDiscoveredDirectories(newDirectories);

      // Ensure active file selection is properly maintained
      const hasActiveFile = newFiles.some(f => f.isActive);

      if (!hasActiveFile && newFiles.length > 0 && currentActiveFilePath) {
        // Try to restore previously active file if it still exists
        const previousActive = newFiles.find(f => f.path === currentActiveFilePath);
        if (previousActive) {
          previousActive.isActive = true;
        } else if (currentFiles.length === 0) {
          // Only make first file active if we're starting from zero files (not during normal sync)
          newFiles[0].isActive = true;
        }
      } else if (!hasActiveFile && newFiles.length > 0 && currentFiles.length === 0) {
        // Only auto-select when transitioning from no files to having files
        newFiles[0].isActive = true;
      }

      // Ensure exactly one file is active (fix any edge cases)
      const activeFiles = newFiles.filter(f => f.isActive);
      if (activeFiles.length > 1) {
        // Multiple files marked as active - keep only the first one that matches current selection
        const preferredActive = currentActiveFilePath ?
          activeFiles.find(f => f.path === currentActiveFilePath) :
          activeFiles[0];

        newFiles.forEach(f => {
          f.isActive = (f === preferredActive);
        });
      }

      // More sophisticated change detection
      const hasChanges = newFiles.length !== currentFiles.length ||
        newFiles.some((newFile) => {
          const existing = currentFiles.find(f => f.path === newFile.path);
          if (!existing) return true; // New file

          // Check for content changes
          return newFile.content !== existing.content;
        }) ||
        currentFiles.some((existingFile) => {
          // Check if any existing file was deleted
          return !newFiles.some(newFile => newFile.path === existingFile.path);
        });

      if (hasChanges) {
        const activeBeforeSync = currentActiveFilePath;
        const activeAfterSync = newFiles.find(f => f.isActive)?.path;

        // Double-check that we're not changing selection unexpectedly
        if (activeBeforeSync && activeAfterSync && activeBeforeSync !== activeAfterSync) {
          console.warn('⚠️ Selection changed during sync!', {
            before: activeBeforeSync,
            after: activeAfterSync,
            timeSinceUserInteraction: Date.now() - userInteractionRef.current
          });

          // Force restore the previous selection if it was very recent
          const timeSinceUserInteraction = Date.now() - userInteractionRef.current;
          if (timeSinceUserInteraction < 1000) {
            const fileToRestore = newFiles.find(f => f.path === activeBeforeSync);
            if (fileToRestore) {
              newFiles.forEach(f => f.isActive = (f === fileToRestore));
              console.log('🔧 Restored previous selection during sync');
            }
          }
        }

        console.log(`📥 WebContainer->local sync completed:`, {
          before: currentFiles.map(f => ({ path: f.path, size: f.content.length, active: f.isActive })),
          after: newFiles.map(f => ({ path: f.path, size: f.content.length, active: f.isActive })),
          activeSelection: { before: activeBeforeSync, after: activeAfterSync },
          userInteractionDelay: Date.now() - userInteractionRef.current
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
    const initialTimeout = setTimeout(() => {
      syncFromWebContainer();
    }, 500);

    const debounceRef: { timer: NodeJS.Timeout | null } = { timer: null };
    const unsubscribe = watchFileSystem?.((event, filename) => {
      // Debounce bursty events
      if (debounceRef.timer) clearTimeout(debounceRef.timer);
      debounceRef.timer = setTimeout(() => {
        // Skip syncing if the user just typed to avoid flicker
        syncFromWebContainer();
      }, 300);
      // Optionally log
      console.debug(`fs.watch: ${event} ${filename}`);
    });

    return () => {
      clearTimeout(initialTimeout);
      if (debounceRef.timer) clearTimeout(debounceRef.timer);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webcontainer, isReady]);

  // Auto-switch to preview tab when server becomes available (but allow manual override)
  useEffect(() => {
    if (serverUrl && activeSidebarTab === 'assistant') {
      setActiveSidebarTab('preview');
    } else if (!serverUrl && activeSidebarTab === 'preview') {
      setActiveSidebarTab('assistant');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverUrl]); // Remove activeSidebarTab dependency to prevent interference with manual switching

  // Auto-refresh preview iframe whenever a new server-ready event fires
  useEffect(() => {
    if (!serverUrl) return;
    const iframe = document.querySelector('iframe[title="Server Preview"]') as HTMLIFrameElement | null;
    if (iframe) {
      iframe.src = iframe.src;
    }
  }, [serverReadyCount, serverUrl]);

  // Load checkpoints from localStorage on mount and create initial checkpoint
  useEffect(() => {
    const savedCheckpoints = localStorage.getItem("baby-cursor-checkpoints");
    if (savedCheckpoints) {
      try {
        const parsed = JSON.parse(savedCheckpoints);
        const checkpointsWithDates = parsed.map((cp: Checkpoint) => ({
          ...cp,
          timestamp: new Date(cp.timestamp),
          chatHistory: cp.chatHistory.map((msg: ChatMessage) => ({
            ...msg,
            timestamp: new Date(msg.timestamp),
          })),
          files: (cp.files as unknown as (Omit<File, 'timestamp'> & { timestamp: string })[])?.map((file) => ({
            ...file,
            timestamp: new Date(file.timestamp),
            path: file.path || `/${file.name}`, // Backward compatibility
          })) || [
              {
                id: "1",
                name: "calculator.js",
                content: (cp as Checkpoint & { sourceCode?: string }).sourceCode || `// Simple Calculator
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
              },
            ],
        }));
        setCheckpoints(checkpointsWithDates);
        // Load files from latest checkpoint if available
        if (checkpointsWithDates[0]?.files) {
          setFiles(checkpointsWithDates[0].files);
        }
      } catch (error) {
        console.error("Failed to load checkpoints:", error);
      }
    } else {
      // Create initial checkpoint if none exist
      setTimeout(() => {
        const initialCheckpoint: Checkpoint = {
          id: Date.now().toString(),
          files: files,
          chatHistory: [],
          timestamp: new Date(),
          description: "Initial state",
        };
        setCheckpoints([initialCheckpoint]);
      }, 100);
    }
  }, []);

  // Save checkpoints to localStorage whenever they change
  useEffect(() => {
    if (checkpoints.length > 0) {
      localStorage.setItem(
        "baby-cursor-checkpoints",
        JSON.stringify(checkpoints)
      );
    }
  }, [checkpoints]);

  // Save sidebar width to localStorage
  useEffect(() => {
    localStorage.setItem("baby-cursor-sidebar-width", sidebarWidth.toString());
  }, [sidebarWidth]);

  // Save left sidebar width to localStorage
  useEffect(() => {
    localStorage.setItem("baby-cursor-left-sidebar-width", leftSidebarWidth.toString());
  }, [leftSidebarWidth]);

  const createCheckpoint = (description: string, includeFileCount?: boolean) => {
    // Include file count in description for multi-file operations
    const finalDescription = includeFileCount && files.length > 1
      ? `${description} (${files.length} files)`
      : description;

    const checkpoint: Checkpoint = {
      id: Date.now().toString(),
      files: [...files], // Deep copy to preserve state
      chatHistory: [...chatHistory],
      timestamp: new Date(),
      description: finalDescription,
    };
    setCheckpoints((prev) => [checkpoint, ...prev].slice(0, 20)); // Keep only last 20 checkpoints
    return checkpoint.id;
  };

  const rollbackToCheckpoint = (checkpointId: string) => {
    const checkpoint = checkpoints.find((cp) => cp.id === checkpointId);
    if (!checkpoint) return;

    const fileCount = checkpoint.files?.length || 0;
    const affectedFiles = fileCount > 1 ? ` (affecting ${fileCount} files)` : '';

    openConfirm(
      'Rollback to checkpoint?',
      `This will restore the editor state and delete all messages sent after this point${affectedFiles}.`,
      () => {
        // Restore files to checkpoint state
        if (checkpoint.files) {
          setFiles(checkpoint.files.map(file => ({ ...file }))); // Deep copy

          // Also sync to webcontainer if available
          if (webcontainer && isReady) {
            checkpoint.files.forEach(async (file) => {
              try {
                await writeFile(file.path, file.content);
              } catch (e) {
                console.error('Failed to restore file to webcontainer:', file.path, e);
              }
            });
          }
        }

        setChatHistory([...checkpoint.chatHistory]);
        setPendingCode(null);
        setPendingFileUpdates([]);
        setPendingSummary(null);
        setResponse("");
        setSuggestedCommands([]);
        setCommandStatuses([]);
        setCanShowCommands(false);
        setQueuedSingleCommandIndex(null);
        setIsExecutingCommands(false);
        setCheckpoints((prev) =>
          prev.filter(
            (cp) => new Date(cp.timestamp) <= new Date(checkpoint.timestamp)
          )
        );
      }
    );
  };

  const parseResponse = (fullResponse: string) => {
    const typeMatch = fullResponse.match(/## TYPE\s*([\s\S]*?)(?=\n##|$)/);
    const codeMatch = fullResponse.match(
      /## CODE\s*```[\s\S]*?\n([\s\S]*?)```/
    );
    const filesMatch = fullResponse.match(
      /## FILES\s*```(?:json)?\s*([\s\S]*?)\s*```/i
    );
    const explanationMatch = fullResponse.match(
      /## EXPLANATION\s*([\s\S]*?)(?=\n##|$)/
    );
    // Allow optional language tag after the fence (e.g., ```json or ```)
    const commandsMatch = fullResponse.match(
      /## COMMANDS\s*```(?:json)?\s*([\s\S]*?)\s*```/i
    );

    const type = typeMatch ? typeMatch[1].trim() : "explanation";
    const code = codeMatch ? codeMatch[1].trim() : "";
    let filesUpdates: FileUpdate[] = [];
    if (filesMatch) {
      try {
        const parsedFiles = JSON.parse(filesMatch[1]);
        const arr = Array.isArray(parsedFiles)
          ? parsedFiles
          : Array.isArray(parsedFiles?.files)
            ? parsedFiles.files
            : [];
        filesUpdates = arr
          .filter((f: any) => f && typeof f.path === 'string' && typeof f.content === 'string')
          .map((f: any) => ({ path: f.path, content: f.content }));
      } catch {
        // ignore JSON parse errors for files
      }
    }
    const explanation = explanationMatch ? explanationMatch[1].trim() : "";
    let commands: SuggestedCommand[] = [];

    if (commandsMatch) {
      try {
        const parsed = JSON.parse(commandsMatch[1]);
        if (Array.isArray(parsed)) {
          commands = parsed
            .filter((c) => c && typeof c.command === 'string')
            .map((c) => ({
              label: typeof c.label === 'string' ? c.label : c.command,
              command: c.command,
            }));
        }
      } catch {
        // ignore JSON parse errors for commands
      }
    }

    return { type, code, explanation, commands, files: filesUpdates };
  };

  const extractExplanationFromStream = (streamResponse: string) => {
    // Look for explanation section in the streaming response
    const explanationMatch = streamResponse.match(
      /## EXPLANATION\s*([\s\S]*?)(?=\n##|$)/
    );
    if (explanationMatch) {
      return explanationMatch[1].trim();
    }

    // If no explanation section found yet, check if we're still in the explanation part
    // by looking for content after the last ## EXPLANATION marker
    const lastExplanationIndex = streamResponse.lastIndexOf("## EXPLANATION");
    if (lastExplanationIndex !== -1) {
      const afterExplanation = streamResponse
        .substring(lastExplanationIndex + 14)
        .trim();
      // Don't show if we've hit another section
      if (
        afterExplanation &&
        !afterExplanation.includes("## TYPE") &&
        !afterExplanation.includes("## CODE")
      ) {
        return afterExplanation;
      }
    }

    return "";
  };

  const runSuggestedCommands = async () => {
    if (!suggestedCommands.length) return;
    if (!webcontainer || !isReady) return; // defer via effect

    // Update commands activity status to accepted in chat history
    setChatHistory((prev) => prev.map(msg =>
      msg.assistantType === 'activity' && msg.activities
        ? {
          ...msg, activities: msg.activities.map(a =>
            a.type === 'commands'
              ? { ...a, data: { ...a.data, status: 'accepted' } }
              : a
          )
        }
        : msg
    ));

    try {
      setIsExecutingCommands(true);
      // Ensure terminal is open for visibility
      setShowTerminal(true);
      const commands = suggestedCommands.map(c => c.command);
      setCommandStatuses(commands.map(() => 'pending'));
      let commandOutput = '';
      const result = await runCommandsSequentially(commands, {
        onStepStart: (i, cmd) => {
          console.log(`Running command ${i + 1}/${commands.length}:`, cmd);
          setCommandStatuses(prev => prev.map((s, idx) => idx === i ? 'running' : s));
        },
        onStepComplete: (i, _cmd, exitCode) => {
          setCommandStatuses(prev => prev.map((s, idx) => idx === i ? (exitCode === 0 ? 'done' : 'error') : s));
        },
        onChunk: (data) => {
          commandOutput += data;
        }
      });
      if (result.failedIndex !== null) {
        const failedCommand = commands[result.failedIndex];
        setLastCommandOutput(commandOutput);
        setErrorDialog({
          open: true,
          title: "Command Failed",
          description: `Command failed (step ${result.failedIndex + 1}):`,
          command: failedCommand,
          output: commandOutput
        });
      }
    } catch (err) {
      console.error('Failed to run commands:', err);
    } finally {
      setIsExecutingCommands(false);
      // Show pending summary after commands are executed
      showPendingSummary();
    }
  };


  // Keep statuses in sync with command list length
  useEffect(() => {
    setCommandStatuses((prev) => {
      if (prev.length === suggestedCommands.length) return prev;
      return suggestedCommands.map(() => 'pending');
    });
  }, [suggestedCommands]);

  const runSingleCommand = async (index: number) => {
    if (!suggestedCommands[index]) return;
    if (!webcontainer || !isReady) {
      setQueuedSingleCommandIndex(index);
      setShowTerminal(true);
      return;
    }
    try {
      setShowTerminal(true);
      setCommandStatuses(prev => prev.map((s, idx) => idx === index ? 'running' : s));
      const cmd = suggestedCommands[index].command;
      const code = await runCommandAndWait(cmd);
      setCommandStatuses(prev => prev.map((s, idx) => idx === index ? (code === 0 ? 'done' : 'error') : s));
    } catch (e) {
      setCommandStatuses(prev => prev.map((s, idx) => idx === index ? 'error' : s));
      console.error('Failed to run command:', e);
    }
  };

  useEffect(() => {
    if (queuedSingleCommandIndex !== null && isReady) {
      const idx = queuedSingleCommandIndex;
      setQueuedSingleCommandIndex(null);
      void runSingleCommand(idx);
    }
  }, [queuedSingleCommandIndex, isReady]);

  // If user accepted while runtime wasn't ready, run once it becomes ready
  useEffect(() => {
    if (shouldRunCommandsWhenReady && isReady) {
      setShouldRunCommandsWhenReady(false);
      void runSuggestedCommands();
    }
  }, [shouldRunCommandsWhenReady, isReady]);

  const handleSubmit = async (customInstruction?: string) => {
    const currentInstruction = customInstruction || instruction.trim();
    if (!currentInstruction) return;

    // Get source code (can be empty for new code generation)
    const sourceCodeToSend = pendingCode || activeFile?.content || "";

    // Create checkpoint before submitting instruction
    createCheckpoint(
      `Before: "${currentInstruction.slice(0, 50)}${currentInstruction.length > 50 ? "..." : ""
      }"`,
      true // Include file count for multi-file contexts
    );

    // Add user message to chat history
    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      type: "user",
      content: currentInstruction,
      timestamp: new Date(),
    };

    setChatHistory((prev) => [...prev, userMessage]);
    setInstruction("");
    // Manually clear the textarea
    if (instructionRef.current) {
      instructionRef.current.value = "";
    }
    setIsLoading(true);
    setResponse("");
    // Don't reset responseType or pendingCode to preserve editor state
    setHasUsedInstructions(true);



    try {
      const mentionedFiles = extractMentionedFiles(currentInstruction, files);
      const currentDirectoryFiles = files.map(f => ({ path: f.path, name: f.name }));
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourceCode: sourceCodeToSend,
          instruction: currentInstruction,
          chatHistory: chatHistory.slice(-10), // Send last 10 messages for context
          fileName: activeFile?.name,
          filePath: activeFile?.path,
          iterationNumber: 1,
          additionalFiles: mentionedFiles.map((f) => ({ path: f.path, name: f.name, content: f.content })),
          currentDirectoryFiles,
        }),
      });

      if (!res.ok) {
        console.error(await res.json());
        throw new Error("Failed to generate response");
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullResponse = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") {
                setIsLoading(false);

                // Parse the complete response
                const { type, code, explanation, commands, files: filesUpdates } = parseResponse(fullResponse);

                const generatedThisResponse = type === "generation" && !!code;
                if (generatedThisResponse && code) {
                  setResponseType(type);
                  setPendingCode(code);
                  // Preserve current file content as diff base, but keep saved file updated separately
                  if (activeFile) {
                    setDiffBaseContent(activeFile.content);
                    // Save the new content to the file immediately so runtime uses newest content
                    setFiles((prev) =>
                      prev.map((f) =>
                        f.id === activeFile.id ? { ...f, content: code } : f
                      )
                    );
                  }
                } else if (type === "explanation" || type === "unsupported") {
                  // Only change to explanation if no pending code or if user wants explanation/unsupported
                  if (!pendingCode) {
                    setResponseType(type === "unsupported" ? "explanation" : "explanation");
                  }
                }
                if (filesUpdates && filesUpdates.length > 0) {
                  // Store file updates as pending for user approval
                  setPendingFileUpdates(filesUpdates);
                  setResponseType("generation");

                  // Create file edit activities with pending status
                  const fileActivities: AgentActivity[] = filesUpdates.map((fu) => {
                    const existingFile = files.find((f) => f.path === fu.path);
                    const oldContent = existingFile?.content || '';
                    const diffCount = calculateDiffCounts(oldContent, fu.content);
                    const fileName = fu.path.split('/').pop() || 'untitled';

                    return {
                      id: `file-edit-${Date.now()}-${Math.random().toString(36).slice(2)}`,
                      type: 'file_edit' as const,
                      timestamp: new Date(),
                      data: {
                        type: 'file_edit',
                        filePath: fu.path,
                        fileName,
                        diffCount,
                        status: 'pending'
                      } as FileEditActivity
                    };
                  });

                  // Create activity message with file activities (pending status)
                  if (fileActivities.length > 0) {
                    const activityMessage: ChatMessage = {
                      id: `activity-${Date.now()}`,
                      type: "assistant",
                      content: "",
                      timestamp: new Date(),
                      assistantType: 'activity',
                      activities: fileActivities,
                    };
                    setChatHistory((prev) => [...prev, activityMessage]);
                  }
                }
                // Store commands but don't show them yet - they'll be shown after iterations
                setSuggestedCommands(commands || []);

                // Store summary to show later after commands are handled
                if (explanation) {
                  setPendingSummary(explanation);
                }

                // Show commands if any exist
                if (commands && commands.length > 0) {
                  const commandsActivity: AgentActivity = {
                    id: `commands-${Date.now()}`,
                    type: 'commands',
                    timestamp: new Date(),
                    data: {
                      type: 'commands',
                      commands,
                      status: 'pending'
                    } as CommandsActivity
                  };

                  const commandsMessage: ChatMessage = {
                    id: `commands-${Date.now()}`,
                    type: "assistant",
                    content: "",
                    timestamp: new Date(),
                    assistantType: 'activity',
                    activities: [commandsActivity],
                  };
                  setChatHistory((prev) => [...prev, commandsMessage]);
                }
                setCanShowCommands(true);
                return;
              }
              try {
                const parsed = JSON.parse(data);
                if (parsed.content) {
                  fullResponse += parsed.content;
                  // Don't update response during streaming to avoid partial markdown rendering
                  // setResponse(fullResponse);
                }
              } catch {
                // Skip invalid JSON
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Error:", error);
      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: "assistant",
        content: "Error: Failed to generate response",
        timestamp: new Date(),
      };
      setChatHistory((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptCode = async () => {
    if (pendingCode && activeFile) {
      createCheckpoint("Code accepted");
      // Promote current content to last accepted for reliable rollback
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id ? { ...f, lastAcceptedContent: f.content } : f
        )
      );
      // File already contains pendingCode; just clear overlays
      setPendingCode(null);
      setDiffBaseContent(null);
    }

    // Handle multi-file updates
    if (pendingFileUpdates.length > 0) {
      createCheckpoint(`Multi-file changes accepted`, true);

      // Apply all pending file updates
      for (const fu of pendingFileUpdates) {
        try {
          // Create directory if it doesn't exist
          const dirParts = fu.path.split('/').slice(0, -1).filter(Boolean);
          if (dirParts.length > 0) {
            const dirPath = '/' + dirParts.join('/');
            if (webcontainer && isReady) {
              await createDirectory(dirPath);
            }
          }

          // Write file to WebContainer
          if (webcontainer && isReady) {
            await writeFile(fu.path, fu.content);
          }

          // Update files state
          setFiles((prev) => {
            const existing = prev.find((f) => f.path === fu.path);
            if (existing) {
              return prev.map((f) => f.path === fu.path ? {
                ...f,
                content: fu.content,
                lastAcceptedContent: fu.content,
                timestamp: new Date()
              } : f);
            }
            const name = fu.path.split('/').pop() || 'untitled';
            const language = getLanguageFromFileName(name);
            const newFile: File = {
              id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
              name,
              content: fu.content,
              language,
              isActive: false,
              timestamp: new Date(),
              path: fu.path.startsWith('/') ? fu.path : `/${fu.path}`,
              lastAcceptedContent: fu.content,
            };
            return [...prev, newFile];
          });
        } catch (e) {
          console.error('Failed to apply file update', fu.path, e);
        }
      }

      // Update activity status to completed in chat history
      setChatHistory((prev) => prev.map(msg =>
        msg.assistantType === 'activity' && msg.activities
          ? {
            ...msg, activities: msg.activities.map(a =>
              a.type === 'file_edit'
                ? { ...a, data: { ...a.data, status: 'completed' } }
                : a
            )
          }
          : msg
      ));

      // Clear pending file updates
      setPendingFileUpdates([]);
    }
  };

  const handleUndoCode = () => {
    // Handle single-file revert
    if (pendingCode) {
      const currentActive = activeFile;
      if (currentActive) {
        const target = currentActive.lastAcceptedContent ?? diffBaseContent ?? currentActive.content;
        setFiles((prev) =>
          prev.map((f) => (f.id === currentActive.id ? { ...f, content: target } : f))
        );
      }
      setPendingCode(null);
      setDiffBaseContent(null);
    }

    // Handle multi-file revert
    if (pendingFileUpdates.length > 0) {
      // Update activity status to rejected in chat history
      setChatHistory((prev) => prev.map(msg =>
        msg.assistantType === 'activity' && msg.activities
          ? {
            ...msg, activities: msg.activities.map(a =>
              a.type === 'file_edit'
                ? { ...a, data: { ...a.data, status: 'rejected' } }
                : a
            )
          }
          : msg
      ));

      // Clear pending file updates
      setPendingFileUpdates([]);
    }

    setResponseType("explanation");
  };

  const handleNewChat = () => {
    // Accept any pending merge/diff before clearing history
    if (pendingCode && activeFile) {
      setFiles((prev) =>
        prev.map((f) => (f.id === activeFile.id ? { ...f, content: pendingCode } : f))
      );
    }
    setPendingInlineCode(null);
    setPendingCode(null);
    setPendingFileUpdates([]);
    setPendingSummary(null);
    setDiffBaseContent(null);
    setChatHistory([]);
    setResponse("");
    setResponseType("explanation");
    setSuggestedCommands([]);
    setCommandStatuses([]);
    setCanShowCommands(false);
    setQueuedSingleCommandIndex(null);
    setIsExecutingCommands(false);
  };

  const handleSamplePrompt = (prompt: string) => {
    setInstruction(prompt);
    handleSubmit(prompt);
  };

  const handleAcceptInlineEdit = () => {
    if (pendingInlineCode && activeFile) {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id
            ? { ...f, lastAcceptedContent: pendingInlineCode, content: pendingInlineCode }
            : f
        )
      );
      setPendingInlineCode(null);
    }
  };

  const handleRejectInlineEdit = () => {
    setPendingInlineCode(null);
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
      const mentionedFiles = extractMentionedFiles(instruction, files);
      const currentDirectoryFiles = files.map(f => ({ path: f.path, name: f.name }));
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourceCode: sourceCodeToSend,
          selectedText: selectedText,
          instruction: instruction,
          isInlineEdit: true,
          chatHistory: [], // Don't include chat history for inline edits
          fileName: activeFile?.name,
          filePath: activeFile?.path,
          iterationNumber: 1,
          additionalFiles: mentionedFiles.map((f) => ({ path: f.path, name: f.name, content: f.content })),
          currentDirectoryFiles,
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to generate inline edit");
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullResponse = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") {
                // Parse the complete response
                const { type, code, files: filesUpdates } = parseResponse(fullResponse);
                if (type === "generation" && code) {
                  setPendingInlineCode(code);
                  return code;
                }
                if (filesUpdates && filesUpdates.length > 0) {
                  for (const fu of filesUpdates) {
                    try {
                      const dirParts = fu.path.split('/').slice(0, -1).filter(Boolean);
                      if (dirParts.length > 0) {
                        const dirPath = '/' + dirParts.join('/');
                        if (webcontainer && isReady) {
                          await createDirectory(dirPath);
                        }
                      }
                      if (webcontainer && isReady) {
                        await writeFile(fu.path, fu.content);
                      }
                      setFiles((prev) => {
                        const existing = prev.find((f) => f.path === fu.path);
                        if (existing) {
                          return prev.map((f) => f.path === fu.path ? { ...f, content: fu.content, timestamp: new Date() } : f);
                        }
                        const name = fu.path.split('/').pop() || 'untitled';
                        const language = getLanguageFromFileName(name);
                        const newFile: File = {
                          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                          name,
                          content: fu.content,
                          language,
                          isActive: false,
                          timestamp: new Date(),
                          path: fu.path.startsWith('/') ? fu.path : `/${fu.path}`,
                        };
                        return [...prev, newFile];
                      });
                    } catch (e) {
                      console.error('Failed to apply file update (inline)', fu.path, e);
                    }
                  }
                }
                return null;
              }
              try {
                const parsed = JSON.parse(data);
                if (parsed.content) {
                  fullResponse += parsed.content;
                }
              } catch {
                // Skip invalid JSON
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Error with inline edit:", error);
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

  // File management functions
  const createNewFile = async (folderPath?: string, providedName?: string) => {
    const fileName = providedName ?? prompt("Enter file name:", "untitled.js");
    if (!fileName) return;

    try {
      const language = getLanguageFromFileName(fileName);
      const defaultContent = `// ${fileName}\n`;

      // Build full path - either in specified folder or root
      let fullPath: string;
      if (folderPath && folderPath !== '/') {
        fullPath = `${folderPath.replace(/\/$/, '')}/${fileName}`;
      } else {
        fullPath = `/${fileName}`;
      }

      // Create in WebContainer filesystem first
      if (webcontainer && isReady) {
        await writeFile(fullPath, defaultContent);
      }

      const newFile: File = {
        id: Date.now().toString(),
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

      // Expand parent folder if file was created in a folder
      if (folderPath && folderPath !== '/') {
        setExpandedFolders(prev => new Set([...prev, folderPath]));
      }
    } catch (err) {
      console.error("Failed to create file:", err);
      alert("Failed to create file in filesystem");
    }
  };

  const deleteFile = async (fileId: string) => {
    if (files.length === 1) {
      alert("Cannot delete the last file");
      return;
    }
    const fileToDelete = files.find((f) => f.id === fileId);
    if (!fileToDelete) return;
    openConfirm(`Delete ${fileToDelete.path}?`, 'This action cannot be undone.', async () => {
      try {
        if (webcontainer && isReady) {
          await deleteFileFromWebContainer(fileToDelete.path);
        }
        setFiles((prev) => {
          const filtered = prev.filter((f) => f.id !== fileId);
          if (fileToDelete.isActive && filtered.length > 0) {
            filtered[0].isActive = true;
          }
          return filtered;
        });
      } catch (err) {
        console.error("Failed to delete file:", err);
        alert("Failed to delete file from filesystem");
      }
    });
  };

  const deleteFolder = async (folderPath: string) => {
    const filesInFolder = files.filter(f => f.path.startsWith(folderPath + '/') || f.path === folderPath);

    if (filesInFolder.length === 0) {
      openConfirm(`Delete empty folder ${folderPath}?`, '', async () => {
        try {
          if (webcontainer && isReady) {
            await deleteFileFromWebContainer(folderPath);
          }
          setExpandedFolders(prev => {
            const newSet = new Set(prev);
            newSet.delete(folderPath);
            return newSet;
          });
        } catch (err) {
          console.error("Failed to delete folder:", err);
          alert("Failed to delete folder");
        }
      });
    } else {
      openConfirm(`Delete folder ${folderPath}?`, `This will delete ${filesInFolder.length} file(s) inside.`, async () => {
        try {
          if (webcontainer && isReady) {
            await deleteFileFromWebContainer(folderPath);
          }
          setFiles((prev) => {
            const filtered = prev.filter(f => !f.path.startsWith(folderPath + '/') && f.path !== folderPath);
            const deletedActiveFile = filesInFolder.some(f => f.isActive);
            if (deletedActiveFile && filtered.length > 0) {
              filtered[0].isActive = true;
            }
            return filtered;
          });
          setExpandedFolders(prev => {
            const newSet = new Set(prev);
            newSet.delete(folderPath);
            return newSet;
          });
        } catch (err) {
          console.error("Failed to delete folder:", err);
          alert("Failed to delete folder");
        }
      });
    }
  };

  const selectFile = (fileId: string) => {
    console.log('🎯 User selecting file:', fileId);

    // Mark user interaction to prevent sync interference
    userInteractionRef.current = Date.now();

    // Log for debugging
    console.log('🛡️ User interaction timestamp set:', userInteractionRef.current);

    setFiles((prev) => prev.map((f) => ({ ...f, isActive: f.id === fileId })));
    setPendingCode(null);
    setPendingInlineCode(null);
  };

  const renameFile = (fileId: string) => {
    const file = files.find((f) => f.id === fileId);
    if (!file) return;

    const newName = prompt("Enter new name:", file.name);
    if (!newName || newName === file.name) return;

    const language = getLanguageFromFileName(newName);
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, name: newName, language } : f))
    );
  };

  const getLanguageFromFileName = (fileName: string): string => {
    const ext = fileName.split(".").pop()?.toLowerCase();
    switch (ext) {
      case "js":
        return "javascript";
      case "ts":
        return "typescript";
      case "tsx":
        return "typescript";
      case "jsx":
        return "javascript";
      case "py":
        return "python";
      case "css":
        return "css";
      case "html":
        return "html";
      case "json":
        return "json";
      case "md":
        return "markdown";
      default:
        return "plaintext";
    }
  };

  const getFileIcon = (language: string): string => {
    switch (language) {
      case "javascript":
        return "bg-yellow-500";
      case "typescript":
        return "bg-blue-500";
      case "python":
        return "bg-green-500";
      case "css":
        return "bg-purple-500";
      case "html":
        return "bg-orange-500";
      case "json":
        return "bg-gray-500";
      case "markdown":
        return "bg-gray-700";
      default:
        return "bg-gray-400";
    }
  };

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

  const handleSendControlKey = async (key: 'C' | 'Z' | 'D') => {
    try {
      await sendControlKey(key);
    } catch (err) {
      console.error("Failed to send control key:", err);
    }
  };

  const samplePrompts = [
    "Add error handling to this function",
    "Convert this to TypeScript",
    "Add input validation",
    "Explain this code",
    "Create a new React component",
    "Add TypeScript types",
    "Create a web server with Express",
    "Write a function to fetch data from API",
  ];

  // Recursive function to render folder tree
  const renderFolderTree = (items: FolderTreeItem[], depth: number): React.ReactNode => {
    return items.map((item) => (
      <div key={item.path}>
        <div
          className={`group sidebar-item flex items-center justify-between p-1 mb-1 rounded cursor-pointer transition-colors ${item.type === 'file' && item.file?.isActive ? "sidebar-item-active" : ""}`}
          style={{
            paddingLeft: `${8 + depth * 12}px`,
            color: item.type === 'file' && item.file?.isActive
              ? undefined
              : theme === "dark"
                ? "#e0e0e0"
                : "var(--sidebar-text)",
          }}
          onClick={() => {
            if (item.type === 'folder') {
              toggleFolderExpansion(item.path);
            } else if (item.file) {
              selectFile(item.file.id);
            }
          }}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {item.type === 'folder' ? (
              <>
                <span className="text-sm">
                  {isSystemFolder(item.name) ?
                    (item.isExpanded ? '📦' : '📦') :
                    (item.isExpanded ? '📂' : '📁')
                  }
                </span>
                <span className={`text-sm truncate font-medium ${isSystemFolder(item.name) ? 'opacity-60 italic' : ''
                  }`}>
                  {item.name}
                </span>
              </>
            ) : (
              <>
                <div
                  className={`w-2 h-2 rounded-full ${item.file ? getFileIcon(item.file.language) : 'bg-gray-400'
                    }`}
                />
                <span className="text-sm truncate">{item.name}</span>
              </>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {item.type === 'folder' ? (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    createNewFile(item.path);
                  }}
                  className="p-1 text-xs hover:bg-gray-200 dark:hover:bg-[#3e3e3e] rounded"
                  title="New File in Folder"
                >
                  +
                </button>
                {!isSystemFolder(item.name) && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFolder(item.path);
                    }}
                    className="p-1 text-xs hover:bg-red-200 dark:hover:bg-red-900/30 rounded text-red-600"
                    title="Delete Folder"
                  >
                    ×
                  </button>
                )}
              </>
            ) : item.file ? (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    renameFile(item.file!.id);
                  }}
                  className="p-1 text-xs hover:bg-gray-200 dark:hover:bg-[#3e3e3e] rounded"
                  title="Rename"
                >
                  ✎
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteFile(item.file!.id);
                  }}
                  className="p-1 text-xs hover:bg-red-200 dark:hover:bg-red-900/30 rounded text-red-600"
                  title="Delete"
                >
                  ×
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Render children if folder is expanded */}
        {item.type === 'folder' && item.isExpanded && item.children && (
          <div>
            {renderFolderTree(item.children, depth + 1)}
          </div>
        )}
      </div>
    ));
  };

  return (
    <div className="h-screen w-full flex overflow-hidden" style={{ backgroundColor: "var(--background)" }}>
      {/* File Explorer */}
      {showFileExplorer && (
        <div
          ref={leftSidebarRef}
          className="h-full border-r flex flex-col relative"
          style={{
            backgroundColor: "var(--sidebar-bg)",
            borderRightColor: "var(--sidebar-border)",
            width: `${leftSidebarWidth}px`,
          }}
        >
          <div
            className={`absolute top-0 right-0 w-1 h-full cursor-ew-resize transition-all z-10 ${isResizingLeft
              ? "bg-blue-500 opacity-100"
              : "hover:bg-blue-500 hover:opacity-50"
              }`}
            onMouseDown={handleLeftResizeStart}
            title="Drag to resize file explorer"
          />
          {/* File Explorer Header */}
          <div
            className="flex-shrink-0 p-3 border-b flex items-center justify-between"
            style={{
              backgroundColor: "var(--sidebar-header-bg)",
              borderBottomColor: "var(--sidebar-border)",
            }}
          >
            <div
              className="text-sm font-medium"
              style={{ color: "var(--sidebar-text)" }}
            >
              Files
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => createNewFile()}
                className="p-1 text-xs hover:bg-gray-200 dark:hover:bg-[#3e3e3e] rounded transition-colors"
                title="New File"
                style={{ color: "var(--sidebar-text)" }}
              >
                📄
              </button>
              <button
                onClick={createNewFolder}
                className="p-1 text-xs hover:bg-gray-200 dark:hover:bg-[#3e3e3e] rounded transition-colors"
                title="New Folder"
                style={{ color: "var(--sidebar-text)" }}
              >
                📁
              </button>
              <button
                onClick={() => setShowFileExplorer(false)}
                className="p-1 text-xs hover:bg-gray-200 dark:hover:bg-[#3e3e3e] rounded transition-colors"
                title="Hide Explorer"
                style={{ color: "var(--sidebar-text)" }}
              >
                ×
              </button>
            </div>
          </div>

          {/* Folder Tree */}
          <div className="flex-1 overflow-y-auto p-2">
            {renderFolderTree(folderTree, 0)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 h-full flex flex-col overflow-hidden min-w-0">
        {/* Editor Section */}
        <div
          className={`flex flex-col overflow-hidden ${showTerminal ? "flex-1" : "h-full"}`}
          style={{
            height: showTerminal ? `calc(100% - ${terminalHeight}px)` : "100%",
          }}
        >
          {/* Editor Header */}
          <div
            className="flex-shrink-0 p-2 border-b flex items-center justify-between"
            style={{
              backgroundColor: "var(--sidebar-header-bg)",
              borderBottomColor: "var(--sidebar-border)",
            }}
          >
            <div className="flex items-center gap-2">
              {/* Explorer moved to layout sidebar */}
              <div
                className="text-sm font-medium"
                style={{ color: "var(--sidebar-text)" }}
              >
                {activeFile?.name || "No file selected"}
              </div>
              {files.length > 1 && (
                <div
                  className="text-xs"
                  style={{ color: "var(--sidebar-text-secondary)" }}
                >
                  ({files.findIndex((f) => f.isActive) + 1} of {files.length})
                </div>
              )}
              {syncingFromWebContainer.current && (
                <div className="flex items-center gap-1 text-xs" style={{ color: "var(--sidebar-text-secondary)" }}>
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  <span>Syncing...</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* WebContainer status */}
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
                  className="text-xs cursor-help"
                  style={{ color: "var(--sidebar-text-secondary)" }}
                  title={
                    error
                      ? `Error: ${error}`
                      : isReady
                        ? "WebContainer runtime is ready"
                        : "Initializing WebContainer runtime..."
                  }
                >
                  {isReady
                    ? "Runtime Ready"
                    : error
                      ? "Runtime Error"
                      : "Starting Runtime..."}
                </span>
              </div>

              {/* Terminal toggle - always visible */}
              <Button
                onClick={() => {
                  console.log(
                    "Terminal button clicked, current state:",
                    showTerminal
                  );
                  setShowTerminal(!showTerminal);
                }}
                size="sm"
                variant={showTerminal ? "default" : "outline"}
                title="Toggle terminal"
                className="flex items-center gap-1"
              >
                <TerminalIcon className="size-4" />
                Terminal
              </Button>


            </div>
          </div>

          {/* Code Editor */}
          <div className="flex-1">
            {activeFile ? (
              <CodeEditor
                ref={codeEditorRef}
                language={activeFile.language}
                height="100%"
                theme={theme === "light" ? "light" : "dark"}
                onChange={updateFileContent}
                value={activeFile.content}
                pendingCode={pendingCode}
                showDiff={!!pendingCode && responseType === "generation"}
                diffBase={diffBaseContent}
                onInlineEdit={handleInlineEdit}
                pendingInlineCode={pendingInlineCode}
                onAcceptInlineEdit={handleAcceptInlineEdit}
                onRejectInlineEdit={handleRejectInlineEdit}
              />
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                No file selected
              </div>
            )}
          </div>
        </div>

        {/* Terminal Section */}
        {showTerminal && (
          <div
            className="border-t relative bg-white dark:bg-[#1a1a1a] z-20 flex-shrink-0 overflow-hidden"
            style={{
              height: `${terminalHeight}px`,
              borderTopColor: "var(--sidebar-border)",
            }}
          >
            {/* Terminal resize handle */}
            <div
              ref={terminalResizeRef}
              className={`absolute top-0 left-0 right-0 w-full h-1 cursor-ns-resize hover:bg-blue-500 hover:opacity-50 transition-all z-30 ${isResizingTerminal ? "bg-blue-500 opacity-100" : ""
                }`}
              onMouseDown={handleTerminalResizeStart}
              title="Drag to resize terminal"
            />
            <div
              className="relative z-20"
              style={{
                height: `calc(${terminalHeight}px - 4px)`,
                paddingTop: "4px",
              }}
            >
              <Terminal
                output={terminal.output}
                onSendInput={handleSendInput}
                onSendControlKey={handleSendControlKey}
                isReady={isReady}
                className="h-full"
                onToggle={() => setShowTerminal(false)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Chat Sidebar */}
      <div
        ref={sidebarRef}
        className="h-full border-l flex flex-col relative sidebar"
        style={{
          width: `${sidebarWidth}px`,
          backgroundColor: "var(--sidebar-bg)",
          borderLeftColor: "var(--sidebar-border)",
        }}
      >
        {/* Resize Handle */}
        <div
          ref={resizeRef}
          className={`absolute left-0 top-0 w-1 h-full cursor-ew-resize transition-all z-10 ${isResizing
            ? "bg-blue-500 opacity-100"
            : "hover:bg-blue-500 hover:opacity-50"
            }`}
          onMouseDown={handleResizeStart}
          title="Drag to resize sidebar"
        />
        {/* Header with controls */}
        <div
          className="flex-shrink-0 p-3 border-b flex items-center justify-between sidebar-header"
          style={{
            backgroundColor: "var(--sidebar-header-bg)",
            borderBottomColor: "var(--sidebar-border)",
          }}
        >
          <div>
            <div
              className="text-sm font-medium"
              style={{ color: "var(--sidebar-text)" }}
            >
              Baby Cursor
            </div>
            <div
              className="text-xs opacity-70"
              style={{ color: "var(--sidebar-text)" }}
            >
              JS • TS • HTML Editor
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button onClick={handleNewChat} className="text-xs" variant="default">
              New Chat
            </Button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex-shrink-0 border-b" style={{ borderBottomColor: "var(--sidebar-border)" }}>
          <div className="flex">
            <Button
              onClick={() => setActiveSidebarTab('assistant')}
              variant="ghost"
              className={`flex-1 justify-center border-b-2 rounded-none ${activeSidebarTab === 'assistant' ? 'border-blue-500' : 'border-transparent'}`}
            >
              <Image src="/icon.svg" alt="Baby Cursor" width={16} height={16} className="h-4 w-4 mr-2 inline-block align-[-2px]" />
              Baby Cursor
            </Button>
            <Button
              onClick={() => setActiveSidebarTab('preview')}
              disabled={!serverUrl}
              variant="ghost"
              className={`flex-1 justify-center border-b-2 rounded-none disabled:opacity-50 disabled:cursor-not-allowed ${activeSidebarTab === 'preview' ? 'border-blue-500' : 'border-transparent'}`}
              title={!serverUrl ? 'No server running' : 'View live preview'}
            >
              <Eye className="h-4 w-4 mr-2" />
              Preview {!serverUrl && '(disabled)'}
            </Button>
          </div>
        </div>

        {/* Chat limit warning - only show when at limit and no header buttons */}
        {chatHistory.length >= 10 && activeSidebarTab === 'assistant' && (
          <div className="flex-shrink-0 p-3 bg-orange-50 dark:bg-[#1a1a1a] border-b border-orange-600/50">
            <div className="text-orange-600 dark:text-orange-400 text-xs">
              Chat limit reached - consider starting a new chat for better
              performance
            </div>
          </div>
        )}

        {/* Baby Cursor Tab Content */}
        {activeSidebarTab === 'assistant' && (
          <React.Fragment>


            {/* Chat History */}
            <div ref={chatContainerRef} className="flex-1 p-4 overflow-y-auto">
              {chatHistory.length === 0 ? (
                <div
                  className="text-sm"
                  style={{ color: "var(--sidebar-text-secondary)" }}
                >
                  Enter instructions below to get AI-powered code modifications and
                  explanations.
                </div>
              ) : (
                <div className="space-y-4">
                  {chatHistory.map((message, idx) => {
                    const prev = chatHistory[idx - 1];
                    const showHeader = message.type === 'user' || !prev || prev.type === 'user';
                    let contentForRender = message.content;
                    return (
                      <div key={message.id} className="flex flex-col">
                        {message.type === "user" ? (
                          <div className="mb-2">
                            <div className="flex items-center gap-2 mb-2">
                              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                              <span className="text-xs font-medium" style={{ color: "var(--sidebar-text)" }}>
                                You
                              </span>
                              <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                                {message.timestamp.toLocaleTimeString()}
                              </span>
                            </div>
                            <div className="relative">
                              <div className="rounded-lg border p-3" style={{ backgroundColor: "var(--sidebar-message-bg)", borderColor: "var(--sidebar-border)" }}>
                                <div className="flex items-center gap-2">
                                  <div className="text-sm flex-1" style={{ color: "var(--sidebar-text)" }}>
                                    {message.content}
                                  </div>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        onClick={() => {
                                          const checkpoint = checkpoints.find((cp) =>
                                            cp.description.includes(
                                              message.content.slice(0, 50)
                                            )
                                          );
                                          if (checkpoint) {
                                            rollbackToCheckpoint(checkpoint.id);
                                          }
                                        }}
                                        variant="outline"
                                        size="sm"
                                      >
                                        <Undo2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      Restore checkpoint
                                    </TooltipContent>
                                  </Tooltip>
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="mb-2">
                            {showHeader ? (
                              <div className="flex items-center gap-2 mb-2">
                                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                                <span className="text-xs font-medium" style={{ color: "var(--sidebar-text)" }}>
                                  Baby Cursor
                                </span>
                                <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                                  {message.timestamp.toLocaleTimeString()}
                                </span>
                              </div>
                            ) : null}

                            {/* Render based on assistant message type */}
                            {message.assistantType === 'activity' && message.activities ? (
                              <div className="space-y-3">
                                {message.activities.map((activity) => (
                                  <div key={activity.id} className="flex flex-col gap-2">
                                    {activity.type !== 'commands' && <ActivityPill activity={activity} />}

                                    {/* Show commands interface if this is a commands activity */}
                                    {activity.type === 'commands' && (
                                      <div className="p-3 border rounded-md" style={{
                                        backgroundColor: "var(--sidebar-message-bg)",
                                        borderColor: "var(--sidebar-border)"
                                      }}>
                                        <div className="flex items-center gap-2 mb-3 pb-2" style={{
                                          borderColor: "var(--sidebar-border)"
                                        }}>
                                          <Badge variant="outline" className="gap-1.5">
                                            {getIcon(activity.type)}
                                            <span>Commands</span>
                                          </Badge>
                                        </div>
                                        <div className="space-y-2 mb-3">
                                          {activity.data.commands.map((cmd: SuggestedCommand, cmdIdx: number) => (
                                            <div key={cmdIdx} className="text-xs font-mono p-2 rounded" style={{
                                              backgroundColor: theme === 'dark' ? '#252526' : '#f8f9fa',
                                              color: "var(--sidebar-text)"
                                            }}>
                                              {cmd.command}
                                            </div>
                                          ))}
                                        </div>
                                        <div className="flex gap-2">
                                          <Button
                                            onClick={() => {
                                              if (!isReady) {
                                                setShouldRunCommandsWhenReady(true);
                                                setShowTerminal(true);
                                                // Show summary immediately when queueing commands
                                                showPendingSummary();
                                              } else {
                                                void runSuggestedCommands();
                                                // Summary will be shown after commands complete in runSuggestedCommands
                                              }
                                            }}
                                            disabled={isExecutingCommands || activity.data.status !== 'pending'}
                                            size="sm"
                                            className="text-xs"
                                          >
                                            {isExecutingCommands ? 'Running…' : (isReady ? 'Accept & Run' : 'Accept & Queue')}
                                          </Button>
                                          <Button
                                            onClick={() => {
                                              // Update the activity status in the chat history
                                              setChatHistory((prev) => prev.map(msg =>
                                                msg.id === message.id && msg.activities
                                                  ? {
                                                    ...msg, activities: msg.activities.map(a =>
                                                      a.id === activity.id
                                                        ? { ...a, data: { ...a.data, status: 'rejected' } }
                                                        : a
                                                    )
                                                  }
                                                  : msg
                                              ));
                                              // Don't clear commands on skip - they remain available
                                              // Show pending summary after commands are skipped
                                              showPendingSummary();
                                            }}
                                            disabled={activity.data.status !== 'pending'}
                                            variant="outline"
                                            size="sm"
                                            className="text-xs"
                                          >
                                            Skip
                                          </Button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="rounded-lg border p-3" style={{ backgroundColor: "var(--sidebar-message-bg)", borderColor: "var(--sidebar-border)" }}>
                                {message.assistantType === 'summary' && (
                                  <div className="flex items-center gap-2 mb-3 pb-2 border-b" style={{
                                    borderColor: "var(--sidebar-border)"
                                  }}>
                                    <span className="text-sm font-medium" style={{ color: "var(--sidebar-text)" }}>
                                      Summarizing the changes
                                    </span>
                                  </div>
                                )}
                                <MarkdownRenderer content={contentForRender} />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Loading indicator */}
                  {isLoading && (
                    <div className="flex flex-col mb-2">
                      <div className="flex items-center gap-2 mb-2">
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                        <span className="text-xs font-medium" style={{ color: "var(--sidebar-text)" }}>
                          Baby Cursor
                        </span>
                        <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                          Generating...
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Suggested Commands - Hidden when using new activity display */}
                  {false && canShowCommands && suggestedCommands.length > 0 && (
                    <div
                      className="border rounded-md p-3"
                      style={{
                        backgroundColor: theme === 'dark' ? '#1a1a1a' : '#ffffff',
                        borderColor: theme === 'dark' ? '#3e3e3e' : '#e5e7eb',
                      }}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-900 dark:text-[#cccccc]">Commands</span>
                          <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">Suggested by baby cursor</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button variant="outline" size="sm" onClick={() => setSuggestedCommands([])}>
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
                          >
                            {isExecutingCommands ? 'Running…' : (isReady ? 'Accept & Run' : 'Accept & Queue')}
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {suggestedCommands.map((c, idx) => (
                          <div
                            key={`${idx}-${c.command}`}
                            className="p-2 rounded border"
                            style={{
                              backgroundColor: theme === 'dark' ? '#252526' : '#ffffff',
                              borderColor: theme === 'dark' ? '#3e3e3e' : '#e5e7eb',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2">
                                {commandStatuses[idx] === 'running' && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                                {commandStatuses[idx] === 'done' && <span title="Done" className="w-2 h-2 rounded-full bg-green-500"></span>}
                                {commandStatuses[idx] === 'error' && <span title="Error" className="w-2 h-2 rounded-full bg-red-500"></span>}
                                {(!commandStatuses[idx] || commandStatuses[idx] === 'pending') && <span title="Pending" className="w-2 h-2 rounded-full bg-gray-400"></span>}
                                <div className="text-xs text-gray-600 dark:text-[#9a9a9a]">{c.label}</div>
                              </div>
                              <Button
                                onClick={() => runSingleCommand(idx)}
                                disabled={isExecutingCommands || commandStatuses[idx] === 'running'}
                                variant="outline"
                                size="sm"
                                className="ml-2 text-[10px]"
                                title="Run this command"
                              >
                                Run
                              </Button>
                            </div>
                            <pre className="text-xs overflow-x-auto"><code style={{ fontFamily: 'var(--font-geist-mono), "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace' }}>{c.command}</code></pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sample Prompts - Show when no messages */}
            {chatHistory.length === 0 && (
              <div className="flex-shrink-0 px-4 pb-2">
                <div
                  className="text-xs mb-2"
                  style={{ color: "var(--sidebar-text-secondary)" }}
                >
                  Try these suggestions:
                </div>
                <div className="flex flex-wrap gap-2">
                  {samplePrompts.map((prompt, index) => (
                    <button
                      key={index}
                      onClick={() => handleSamplePrompt(prompt)}
                      className="sidebar-pill px-3 py-1 text-xs rounded-full transition-colors border"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Instructions Input - Moved to bottom */}
            <div
              className="flex-shrink-0 p-4 border-t"
              style={{ borderTopColor: "var(--sidebar-border)" }}
            >
              <div className="sidebar-input rounded-lg border p-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                    <span
                      className="text-sm font-medium"
                      style={{ color: "var(--sidebar-text)" }}
                    >
                      Instructions
                    </span>
                  </div>

                  {/* Accept/Reject buttons - Show when there's pending code or file updates and response type is generation */}
                  {(pendingCode || pendingFileUpdates.length > 0) && responseType === "generation" && (
                    <div className="flex items-center gap-2">
                      <Button size="sm" onClick={handleAcceptCode}>Accept</Button>
                      <Button size="sm" variant="outline" onClick={handleUndoCode}>Reject</Button>
                    </div>
                  )}
                </div>
                <Mention.Root
                  className="w-full **:data-tag:rounded **:data-tag:bg-blue-200 **:data-tag:py-px **:data-tag:text-blue-950 dark:**:data-tag:bg-blue-800 dark:**:data-tag:text-blue-50"
                  onInputValueChange={(value) => {
                    setInstruction(value);
                  }}
                >
                  <Mention.Input
                    placeholder="Ask Baby Cursor to edit your JS/TS/HTML code..."
                    disabled={isLoading}
                    className="sidebar-textarea w-full h-24 bg-transparent text-sm resize-none border-none outline-none"
                    onKeyDown={handleKeyDown}
                    asChild
                  >
                    <textarea ref={instructionRef} />
                  </Mention.Input>
                  <Mention.Portal>
                    <Mention.Content className="data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 relative z-50 min-w-[var(--dice-anchor-width)] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md data-[state=closed]:animate-out data-[state=open]:animate-in">
                      {mentionData.map((file) => (
                        <Mention.Item
                          key={file.id}
                          value={file.name}
                          className="relative flex w-full cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-hidden data-disabled:pointer-events-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:opacity-50"
                        >
                          {file.name}
                        </Mention.Item>
                      ))}
                    </Mention.Content>
                  </Mention.Portal>
                </Mention.Root>
                <div
                  className="flex items-center justify-between mt-2 pt-2 border-t"
                  style={{ borderTopColor: "var(--sidebar-border)" }}
                >
                  <div className="flex items-center gap-2">
                    <Button onClick={() => handleSubmit()} disabled={!instruction.trim() || isLoading} size="sm">
                      {isLoading ? "Generating..." : "Apply"}
                    </Button>
                    <Button
                      onClick={() => {
                        setInstruction("");
                        setResponse("");
                      }}
                      variant="outline"
                      size="sm"
                    >
                      Cancel
                    </Button>
                    <div className="flex items-center gap-1">
                      <span
                        className="text-xs"
                        style={{ color: "var(--sidebar-text-secondary)" }}
                      >
                        Model:
                      </span>
                      <Select value={selectedModel} onValueChange={(v) => setSelectedModel(v)}>
                        <SelectTrigger className="h-7 px-2 py-0 text-xs w-[150px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="gpt-oss-120b">gpt-oss-120b</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--sidebar-text-secondary)" }}
                  >
                    ⌘↵ to apply
                  </div>
                </div>
              </div>
            </div>
          </React.Fragment>
        )}

        {/* Preview Tab Content */}
        {activeSidebarTab === 'preview' && serverUrl && (
          <div className="flex-1 flex flex-col min-h-0 p-4">
            <WebPreview defaultUrl={serverUrl} className="flex-1 min-h-0">
              <WebPreviewNavigation>
                <WebPreviewUrl placeholder="" />
                <WebPreviewNavigationButton
                  tooltip="Refresh preview"
                  onClick={() => {
                    const iframe = document.querySelector('iframe[title=\"Preview\"]') as HTMLIFrameElement | null;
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
      <AlertDialog open={!!confirmDialog?.open}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmDialog?.title}</AlertDialogTitle>
            {confirmDialog?.description && (
              <AlertDialogDescription>
                {confirmDialog.description}
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmDialog(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirmDialog?.onConfirm?.();
                setConfirmDialog(null);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Error Dialog */}
      <AlertDialog open={!!errorDialog?.open}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{errorDialog?.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {errorDialog?.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">Command:</p>
              <code className="text-xs bg-gray-100 dark:bg-gray-800 p-2 rounded block font-mono">
                {errorDialog?.command}
              </code>
            </div>
            {errorDialog?.output && (
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">Output:</p>
                <pre className="text-xs bg-gray-100 dark:bg-gray-800 p-2 rounded max-h-32 overflow-auto font-mono whitespace-pre-wrap">
                  {errorDialog.output}
                </pre>
              </div>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setErrorDialog(null)}>Close</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (errorDialog?.output) {
                  const errorMessage = `Fix this command error:\n\nCommand: ${errorDialog.command}\n\nOutput:\n${errorDialog.output}`;
                  setInstruction(errorMessage);
                  setErrorDialog(null);
                  // Auto-submit the instruction
                  setTimeout(() => {
                    handleSubmit(errorMessage);
                  }, 100);
                }
              }}
            >
              Fix in Baby Cursor
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
