"use client";
import React from "react";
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
};

function getFileIcon(language: string): string {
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
}: Props) {
    const render = (nodes: FolderTreeItem[], depth: number): React.ReactNode =>
        nodes.map((item) => (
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
                                <span className={`text-sm truncate font-medium ${isSystemFolder(item.name) ? 'opacity-60 italic' : ''}`}>
                                    {item.name}
                                </span>
                            </>
                        ) : (
                            <>
                                <div
                                    className={`w-2 h-2 rounded-full ${item.file ? getFileIcon(item.file.language) : 'bg-gray-400'}`}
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
                                    type="button"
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
                                        type="button"
                                        onClick={(e) => {
                                            e.preventDefault();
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
                                {renameFile && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            renameFile(item.file!.path);
                                        }}
                                        className="p-1 text-xs hover:bg-gray-200 dark:hover:bg-[#3e3e3e] rounded"
                                        title="Rename"
                                    >
                                        ✎
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        deleteFile(item.file!.path);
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
                        {render(item.children, depth + 1)}
                    </div>
                )}
            </div>
        ));

    return <>{render(items, 0)}</>;
}


