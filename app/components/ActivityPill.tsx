"use client";

import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import {
  FileEdit,
  FileText,
  Search,
  Zap,
  Wrench,
  CheckCircle2,
  Lightbulb,
  Folder,
  File,
  Trash2,
  Terminal,
} from "lucide-react";

import type {
  AgentActivity,
  CommandsActivity,
  FileEditActivity,
  FileLintActivity,
  ToolCallActivity,
  ToolResultActivity,
  ReasoningActivity,
} from "../types";

const getStatusVariant = (status: string) => {
  switch (status) {
    case "completed":
      return "success";
    case "pending":
      return "pending";
    case "error":
      return "error";
    case "accepted":
      return "success";
    case "rejected":
      return "secondary";
    default:
      return "secondary";
  }
};

const getIcon = (type: string) => {
  switch (type) {
    case "file_edit":
      return <FileEdit className="h-3 w-3" />;
    case "file_lint":
      return <Search className="h-3 w-3" />;
    case "commands":
      return <Zap className="h-3 w-3" />;
    case "summary":
      return <FileText className="h-3 w-3" />;
    case "reasoning":
      return <Lightbulb className="h-3 w-3" />;
    case "tool_call":
      return <Wrench className="h-3 w-3" />;
    case "tool_result":
      return <CheckCircle2 className="h-3 w-3" />;
    default:
      return <FileText className="h-3 w-3" />;
  }
};

export default function ActivityPill({
  activity,
  onFileClick,
}: {
  activity: AgentActivity;
  onFileClick?: (filePath: string) => void;
}) {
  // console.log("ActivityPill rendering:", activity.id, activity.type);
  // Helper mappings for tool labels and key parameter extraction
  const TOOL_LABELS: Record<string, string> = {
    listFiles: "List files",
    readFile: "Read file",
    writeFile: "Write file",
    deleteFile: "Delete file",
    runCommand: "Run command",
  };

const toFriendlyLabel = (toolName: string | undefined) => {
  if (!toolName) return "Unknown";
  return (
    TOOL_LABELS[toolName] ||
    toolName.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())
  );
};
const stripLeadingSlash = (value: string) =>
  value.startsWith("/") ? value.slice(1) : value;

  const extractKeyParam = (
    toolName: string,
    input: unknown,
  ): { key: string; value: string } | null => {
    if (typeof input !== "object" || input === null || input === undefined) {
      return null;
    }

    const inputObj = input as Record<string, unknown>;

    switch (toolName) {
      case "listFiles": {
        const dirPath = inputObj.directoryPath as string;
        return dirPath
          ? {
              key: "📁 Directory",
              value:
                dirPath === "."
                  ? "current directory"
                  : stripLeadingSlash(dirPath),
            }
          : null;
      }
      case "readFile": {
        const readFilePath = inputObj.filePath as string;
        return readFilePath
          ? {
              key: "📖 Reading",
              value: readFilePath.split("/").pop() || readFilePath,
            }
          : null;
      }
      case "writeFile": {
        const writeFilePath = inputObj.filePath as string;
        return writeFilePath
          ? {
              key: "✏️ Writing",
              value: writeFilePath.split("/").pop() || writeFilePath,
            }
          : null;
      }
      case "deleteFile": {
        const deleteFilePath = inputObj.filePath as string;
        return deleteFilePath
          ? {
              key: "🗑️ Deleting",
              value: deleteFilePath.split("/").pop() || deleteFilePath,
            }
          : null;
      }
      case "runCommand": {
        const command = inputObj.command as string;
        return command
          ? {
              key: "⚡ Running",
              value:
                command.length > 30
                  ? command.substring(0, 30) + "..."
                  : command,
            }
          : null;
      }
      default:
        return null;
    }
  };
  const getToolIcon = (toolName: string | undefined) => {
    if (!toolName) return <Wrench className="h-3 w-3" />;
    switch (toolName) {
      case "listFiles":
        return <Folder className="h-3 w-3" />;
      case "readFile":
        return <File className="h-3 w-3" />;
      case "writeFile":
        return <FileEdit className="h-3 w-3" />;
      case "deleteFile":
        return <Trash2 className="h-3 w-3" />;
      case "runCommand":
        return <Terminal className="h-3 w-3" />;
      default:
        return <Wrench className="h-3 w-3" />;
    }
  };
  if (activity.type === "file_edit") {
    const data = activity.data as unknown as FileEditActivity;
    return (
      <div className="inline-flex items-center gap-2">
        <Badge
          variant="outline"
          className={`gap-1.5 ${onFileClick ? "cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors" : ""}`}
          onClick={() => onFileClick?.(data.filePath)}
        >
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

  if (activity.type === "file_lint") {
    const data = activity.data as unknown as FileLintActivity;
    return (
      <div className="inline-flex items-center gap-2">
        <Badge
          variant={
            getStatusVariant(data.status) as
              | "default"
              | "success"
              | "error"
              | "warning"
          }
          className={`gap-1.5 ${onFileClick ? "cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors" : ""}`}
          onClick={() => onFileClick?.(data.filePath)}
        >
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

  if (activity.type === "commands") {
    const data = activity.data as unknown as CommandsActivity;
    return (
      <div className="inline-flex items-center gap-2">
        <Badge
          variant={
            getStatusVariant(data.status) as
              | "default"
              | "success"
              | "error"
              | "warning"
          }
          className="gap-1.5"
        >
          {getIcon(activity.type)}
          <span>Commands</span>
        </Badge>
      </div>
    );
  }

  if (activity.type === "summary") {
    return (
      <div className="inline-flex items-center gap-2">
        <Badge variant="success" className="gap-1.5">
          {getIcon(activity.type)}
          <span>Summary</span>
        </Badge>
      </div>
    );
  }

  if (activity.type === "reasoning") {
    const data = activity.data as unknown as ReasoningActivity;
    return (
      <div className="inline-flex flex-col gap-2 w-full">
        <div className="flex items-center gap-2">
          <Badge
            variant="secondary"
            className="gap-1.5 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 border-blue-200 dark:border-blue-800"
          >
            {getIcon(activity.type)}
            <span className="font-medium">AI Reasoning</span>
            <Badge
              variant="outline"
              className="px-1 py-0 text-[10px] ml-1 bg-blue-100 dark:bg-blue-900/40"
            >
              thinking
            </Badge>
          </Badge>
        </div>
        {data.content && (
          <div className="ml-4 p-3 rounded-lg border bg-gradient-to-r from-blue-50/50 to-purple-50/50 dark:from-blue-900/10 dark:to-purple-900/10 border-blue-200/50 dark:border-blue-800/50 max-w-[500px]">
            <div className="text-xs font-mono whitespace-pre-wrap leading-relaxed text-blue-800 dark:text-blue-200">
              {data.content.length > 200
                ? `${data.content.substring(0, 200)}...`
                : data.content}
            </div>
            {data.content.length > 200 && (
              <Collapsible className="mt-2">
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 mt-1"
                  >
                    Show full reasoning
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent className="mt-2">
                  <div className="text-xs font-mono whitespace-pre-wrap leading-relaxed text-blue-800 dark:text-blue-200">
                    {data.content}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        )}
      </div>
    );
  }

  if (activity.type === "tool_call") {
    const data = activity.data as unknown as ToolCallActivity;

    const input: unknown = (data as ToolCallActivity).input;
    const label = toFriendlyLabel(data.toolName);
    const param = extractKeyParam(data.toolName || "", input);

    return (
      <div className="inline-flex items-center gap-2">
        <Badge
          variant="outline"
          className="gap-1.5 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border-green-200 dark:border-green-800"
        >
          {getToolIcon(data.toolName)}
          <span className="font-medium">{label}</span>
          {param && (
            <Badge
              variant="secondary"
              className="px-2 py-0 text-[10px] ml-1 font-mono max-w-[200px] truncate bg-green-100 dark:bg-green-900/40"
            >
              {param.key}: {param.value}
            </Badge>
          )}
          <Badge
            variant="success"
            className="px-2 py-0 text-[10px] ml-1 animate-pulse"
          >
            ⚡ calling
          </Badge>
        </Badge>
      </div>
    );
  }

  if (activity.type === "tool_result") {
    const data = activity.data as unknown as ToolResultActivity;
    const input: unknown = data.input;
    const label = toFriendlyLabel(data.toolName);
    const param = extractKeyParam(data.toolName || "", input);

    return (
      <div className="inline-flex items-center gap-2">
        <Badge
          variant={data.success ? "success" : "error"}
          className={`gap-1.5 ${
            data.success
              ? "bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border-green-200 dark:border-green-800"
              : "bg-gradient-to-r from-red-50 to-pink-50 dark:from-red-900/20 dark:to-pink-900/20 border-red-200 dark:border-red-800"
          }`}
        >
          {getToolIcon(data.toolName)}
          <span className="font-medium">{label}</span>
          {param && (
            <Badge
              variant="outline"
              className={`px-2 py-0 text-[10px] ml-1 font-mono max-w-[200px] truncate ${
                data.success
                  ? "bg-green-100 dark:bg-green-900/40"
                  : "bg-red-100 dark:bg-red-900/40"
              }`}
            >
              {param.key}: {param.value}
            </Badge>
          )}
          <Badge
            variant={data.success ? "success" : "error"}
            className="px-2 py-0 text-[10px] ml-1"
          >
            {data.success ? "✅ done" : "❌ error"}
          </Badge>
        </Badge>
      </div>
    );
  }

  return null;
}
