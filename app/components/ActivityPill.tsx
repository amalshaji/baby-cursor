"use client";
import React from "react";
import { Badge } from "@/components/ui/badge";
import { FileEdit, FileText, Search, Zap } from "lucide-react";
import type {
  AgentActivity,
  CommandsActivity,
  FileEditActivity,
  FileLintActivity,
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
  if (activity.type === "file_edit") {
    const data = activity.data as FileEditActivity;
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
    const data = activity.data as FileLintActivity;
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
    const data = activity.data as CommandsActivity;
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

  return null;
}
