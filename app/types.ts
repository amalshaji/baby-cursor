export interface ChatMessage {
  id: string;
  type: "user" | "assistant";
  content: string;
  timestamp: Date;
  assistantType?: "summary" | "activity" | "error";
  activities?: AgentActivity[];
  error?: {
    message: string;
    details?: string;
    rawContent?: string;
    retryData?: {
      sourceCode: string;
      instruction: string;
      model: string;
      chatHistory: ChatMessage[];
      fileName?: string;
      filePath?: string;
      additionalFiles: Array<{
        path: string;
        name: string;
        content: string;
      }>;
      currentDirectoryFiles: Array<{
        path: string;
        name: string;
      }>;
    };
  };
}

export interface SuggestedCommand {
  label: string;
  command: string;
}

export interface FileUpdate {
  path: string;
  content: string;
}

export interface AgentActivity {
  id: string;
  type: "file_edit" | "file_lint" | "commands" | "summary";
  timestamp: Date;
  // Dynamic payload; narrowed where used
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
}

export interface FileEditActivity {
  type: "file_edit";
  filePath: string;
  fileName: string;
  diffCount: { added: number; removed: number };
  status: "pending" | "completed" | "error" | "rejected";
}

export interface FileLintActivity {
  type: "file_lint";
  filePath: string;
  fileName: string;
  errorCount: number;
  status: "pending" | "completed" | "error";
}

export interface CommandsActivity {
  type: "commands";
  commands: SuggestedCommand[];
  status: "pending" | "accepted" | "rejected" | "completed";
}

export interface File {
  id: string;
  name: string;
  content: string;
  language: string;
  isActive: boolean;
  timestamp: Date;
  path: string; // Full path including folders (e.g., "/src/components/Button.tsx")
  lastAcceptedContent?: string; // Tracks last accepted content for reliable rollback
}

export interface FolderTreeItem {
  name: string;
  path: string;
  type: "file" | "folder";
  isExpanded?: boolean;
  children?: FolderTreeItem[];
  file?: File; // Reference to actual file data if type is 'file'
}

export interface Checkpoint {
  id: string;
  files: File[];
  chatHistory: ChatMessage[];
  timestamp: Date;
  description: string;
  messageId?: string | null; // ID of the last message included when this checkpoint was created
}
