export interface ChatMessage {
  id: string;
  type: "user" | "assistant";
  content: string;
  timestamp: Date;
  assistantType?: "summary" | "activity" | "error";
  activities?: AgentActivity[];
  activity?: AgentActivity;
  activityType?:
    | "reasoning"
    | "tool_call"
    | "tool_result"
    | "file_edit"
    | "commands"
    | "summary";
  activityData?: {
    content?: string;
    toolName?: string;
    input?: string;
    success?: boolean;
    toolCallId?: string;
    [key: string]: unknown;
  };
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
  type:
    | "file_edit"
    | "file_lint"
    | "commands"
    | "summary"
    | "tool_call"
    | "tool_result"
    | "reasoning";
  timestamp: Date;
  // Dynamic payload; narrowed where used
  data: Record<string, unknown>;
}

export interface FileEditActivity {
  type: "file_edit";
  filePath: string;
  fileName: string;
  diffCount: { added: number; removed: number };
  status: "pending" | "completed" | "error" | "rejected";
  [key: string]: unknown;
}

export interface FileLintActivity {
  type: "file_lint";
  filePath: string;
  fileName: string;
  errorCount: number;
  status: "pending" | "completed" | "error";
  [key: string]: unknown;
}

export interface CommandsActivity {
  type: "commands";
  commands: SuggestedCommand[];
  status: "pending" | "accepted" | "rejected" | "completed";
  [key: string]: unknown;
}

export interface ReasoningActivity {
  type: "reasoning";
  content: string;
  [key: string]: unknown;
}

export interface ToolCallActivity {
  type: "tool_call";
  toolCallId: string;
  toolName: string;
  input: unknown;
  status: "pending" | "completed" | "error";
  [key: string]: unknown;
}

export interface ToolResultActivity {
  type: "tool_result";
  toolCallId: string;
  toolName: string;
  input: unknown;
  output: unknown;
  success: boolean;
  status: "completed" | "error";
  [key: string]: unknown;
}

export interface StepHistory {
  stepNumber: number;
  text: string;
  toolCalls: Array<{
    type: "tool-call";
    toolCallId: string;
    toolName: string;
    input: unknown;
  }>;
  toolResults: Array<{
    type: "tool-result";
    toolCallId: string;
    toolName: string;
    input: unknown;
    output: unknown;
    dynamic: boolean;
  }>;
  finishReason: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    cachedInputTokens: number;
  };
  activities: AgentActivity[];
  timestamp: Date;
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

export interface GenerationResult {
  summary: string;
  toolResults?: Array<{
    toolName: string;
    args: unknown;
    result: unknown;
  }>;
  usage?: unknown;
  steps: StepHistory[];
}
