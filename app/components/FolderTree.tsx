"use client";
import React from "react";
import {
  ChevronDown,
  ChevronRight,
  File,
  FileCode2,
  FileJson,
  FilePenLine,
  Folder,
  FolderOpen,
  Plus,
  Trash2,
} from "lucide-react";
import type { FolderTreeItem } from "../types";

type Props = {
  items: FolderTreeItem[];
  theme: string;
  isSystemFolder: (name: string) => boolean;
  toggleFolderExpansion: (folderPath: string) => void;
  selectFile: (fileIdOrPath: string) => void;
  createNewFile: (folderPath?: string, providedName?: string) => void;
  deleteFolder: (folderPath: string) => void;
  deleteFile: (fileId: string) => void;
  renameFile?: (fileId: string) => void;
  // New: set of file paths that have pending edits (dirty)
  dirtyPaths?: Set<string>;
};

function getFileIconColor(language: string): string {
  switch (language) {
    case "javascript":
      return "text-amber-500";
    case "typescript":
      return "text-blue-500";
    case "python":
      return "text-green-500";
    case "css":
      return "text-violet-500";
    case "html":
      return "text-orange-500";
    case "json":
      return "text-slate-500";
    case "markdown":
      return "text-slate-600";
    default:
      return "text-slate-400";
  }
}

export default function FolderTree({
  items,
  theme,
  isSystemFolder,
  toggleFolderExpansion,
  selectFile,
  createNewFile,
  deleteFolder,
  deleteFile,
  renameFile,
  dirtyPaths,
}: Props) {
  const render = (nodes: FolderTreeItem[], depth: number): React.ReactNode =>
    nodes.map((item) => (
      <div key={item.path}>
        <div
          className={`group sidebar-item flex items-center justify-between py-1.5 pr-1 mb-0.5 rounded-sm cursor-pointer transition-colors ${
            item.type === "file" && item.file?.isActive
              ? "sidebar-item-active"
              : ""
          }`}
          style={{
            paddingLeft: `${8 + depth * 12}px`,
            color:
              item.type === "file" && item.file?.isActive
                ? undefined
                : theme === "dark"
                ? "#e0e0e0"
                : "var(--sidebar-text)",
          }}
          onClick={() => {
            if (item.type === "folder") {
              toggleFolderExpansion(item.path);
            } else if (item.file) {
              selectFile(item.file.id);
            }
          }}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {item.type === "folder" ? (
              <>
                {item.isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--sidebar-text-secondary)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--sidebar-text-secondary)]" />
                )}
                {item.isExpanded ? (
                  <FolderOpen className="h-3.5 w-3.5 text-[var(--sidebar-text-secondary)]" />
                ) : (
                  <Folder className="h-3.5 w-3.5 text-[var(--sidebar-text-secondary)]" />
                )}
                <span
                  className={`text-[12px] truncate font-medium ${
                    isSystemFolder(item.name) ? "opacity-60 italic" : ""
                  }`}
                >
                  {item.name}
                </span>
              </>
            ) : (
              <>
                {item.file?.language === "json" ? (
                  <FileJson
                    className={`h-3.5 w-3.5 ${getFileIconColor(item.file.language)}`}
                  />
                ) : item.file?.language === "markdown" ? (
                  <FilePenLine
                    className={`h-3.5 w-3.5 ${getFileIconColor(item.file.language)}`}
                  />
                ) : item.file ? (
                  <FileCode2
                    className={`h-3.5 w-3.5 ${getFileIconColor(item.file.language)}`}
                  />
                ) : (
                  <File className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span className="text-[12px] truncate">{item.name}</span>
                {/* Dirty indicator: small dot to the right when file has pending edits */}
                {item.file && dirtyPaths && dirtyPaths.has(item.file.path) && (
                  <span
                    className="ml-2 inline-block w-2 h-2 rounded-full bg-amber-400"
                    title="Pending changes"
                  />
                )}
              </>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            {item.type === "folder" ? (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    createNewFile(item.path);
                  }}
                  className="p-1 text-xs rounded hover:bg-[var(--sidebar-hover-bg)]"
                  title="New File in Folder"
                >
                  <Plus className="h-3 w-3" />
                </button>
                {!isSystemFolder(item.name) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      deleteFolder(item.path);
                    }}
                    className="p-1 text-xs rounded text-red-600 hover:bg-red-100/70 dark:hover:bg-red-900/30"
                    title="Delete Folder"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </>
            ) : item.file ? (
              <>
                {renameFile && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      renameFile(item.file!.path);
                    }}
                    className="p-1 text-xs rounded hover:bg-[var(--sidebar-hover-bg)]"
                    title="Rename"
                  >
                    <FilePenLine className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    deleteFile(item.file!.path);
                  }}
                  className="p-1 text-xs rounded text-red-600 hover:bg-red-100/70 dark:hover:bg-red-900/30"
                  title="Delete"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Render children if folder is expanded */}
        {item.type === "folder" && item.isExpanded && item.children && (
          <div>{render(item.children, depth + 1)}</div>
        )}
      </div>
    ));

  return <>{render(items, 0)}</>;
}
