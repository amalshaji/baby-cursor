"use client";

import {
  FileTree as PierreFileTree,
  useFileTree,
} from "@pierre/trees/react";
import {
  FilePlus2,
  FolderPlus,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  prepareFileTreeInput,
  type FileTreeDirectoryHandle,
  type FileTreeOptions,
  type GitStatusEntry,
} from "@pierre/trees";
import type { FolderTreeItem } from "../types";

type Props = {
  items: FolderTreeItem[];
  theme: string;
  isSystemFolder: (name: string) => boolean;
  toggleFolderExpansion: (folderPath: string) => void;
  selectFile: (fileIdOrPath: string) => void;
  createNewFile: (folderPath?: string, providedName?: string) => void;
  createNewFolder?: (folderPath?: string) => void;
  deleteFolder: (folderPath: string) => void;
  deleteFile: (fileId: string) => void;
  renameFile?: (fileId: string) => void;
  dirtyPaths?: Set<string>;
};

type FlattenedTreeData = {
  activeTreePath: string | null;
  fileCount: number;
  originalFilePathByTreePath: Map<string, string>;
  originalFolderPathByTreePath: Map<string, string>;
  paths: string[];
};

const toTreePath = (path: string) =>
  path.replace(/^\/+/, "").replace(/\/+$/, "");

const toOriginalPath = (treePath: string) => {
  const normalized = toTreePath(treePath);
  return normalized ? `/${normalized}` : "/";
};

const getParentFolderPath = (path: string) => {
  const original = toOriginalPath(path);
  const index = original.lastIndexOf("/");
  if (index <= 0) return "/";
  return original.slice(0, index);
};

const getAncestorPaths = (treePath: string) => {
  const parts = toTreePath(treePath).split("/").filter(Boolean);
  const ancestors: string[] = [];
  for (let index = 1; index < parts.length; index += 1) {
    ancestors.push(parts.slice(0, index).join("/"));
  }
  return ancestors;
};

function flattenTree(items: FolderTreeItem[]): FlattenedTreeData {
  const paths = new Set<string>();
  const originalFilePathByTreePath = new Map<string, string>();
  const originalFolderPathByTreePath = new Map<string, string>();
  let activeTreePath: string | null = null;
  let fileCount = 0;

  const visit = (nodes: FolderTreeItem[]) => {
    for (const item of nodes) {
      const treePath = toTreePath(item.path);
      if (!treePath) continue;

      if (item.type === "folder") {
        paths.add(`${treePath}/`);
        originalFolderPathByTreePath.set(treePath, item.path);
        originalFolderPathByTreePath.set(`${treePath}/`, item.path);
        if (item.children?.length) {
          visit(item.children);
        }
        continue;
      }

      paths.add(treePath);
      fileCount += 1;
      if (item.file) {
        originalFilePathByTreePath.set(treePath, item.file.path);
        if (item.file.isActive) {
          activeTreePath = treePath;
        }
      }
    }
  };

  visit(items);

  return {
    activeTreePath,
    fileCount,
    originalFilePathByTreePath,
    originalFolderPathByTreePath,
    paths: Array.from(paths),
  };
}

export default function FolderTree({
  items,
  isSystemFolder,
  selectFile,
  createNewFile,
  createNewFolder,
  deleteFolder,
  deleteFile,
  renameFile,
  dirtyPaths,
}: Props) {
  const [searchValue, setSearchValue] = useState("");
  const treeData = useMemo(() => flattenTree(items), [items]);
  const preparedInput = useMemo(
    () =>
      prepareFileTreeInput(treeData.paths, {
        flattenEmptyDirectories: true,
        sort: "default",
      }),
    [treeData.paths]
  );

  const selectFileRef = useRef(selectFile);
  const filePathMapRef = useRef(treeData.originalFilePathByTreePath);

  useEffect(() => {
    selectFileRef.current = selectFile;
  }, [selectFile]);

  useEffect(() => {
    filePathMapRef.current = treeData.originalFilePathByTreePath;
  }, [treeData.originalFilePathByTreePath]);

  const handleSelectionChange = useCallback((selectedPaths: readonly string[]) => {
    const selectedPath = selectedPaths[selectedPaths.length - 1];
    if (!selectedPath) return;
    const originalPath =
      filePathMapRef.current.get(toTreePath(selectedPath)) ??
      filePathMapRef.current.get(selectedPath);
    if (originalPath) {
      selectFileRef.current(originalPath);
    }
  }, []);

  const activeAndParentPaths = useMemo(() => {
    const active = treeData.activeTreePath;
    if (!active) return [];
    return getAncestorPaths(active);
  }, [treeData.activeTreePath]);

  const treeOptions = useMemo<FileTreeOptions>(
    () => ({
      preparedInput,
      flattenEmptyDirectories: true,
      initialExpansion: 1,
      initialExpandedPaths: activeAndParentPaths,
      initialSelectedPaths: treeData.activeTreePath
        ? [treeData.activeTreePath]
        : [],
      density: "compact",
      fileTreeSearchMode: "collapse-non-matches",
      icons: { set: "standard", colored: false },
      initialVisibleRowCount: 24,
      overscan: 10,
      search: true,
      searchBlurBehavior: "retain",
      stickyFolders: true,
      composition: {
        contextMenu: {
          enabled: true,
          triggerMode: "both",
          buttonVisibility: "when-needed",
        },
      },
      onSelectionChange: handleSelectionChange,
    }),
    [
      activeAndParentPaths,
      handleSelectionChange,
      preparedInput,
      treeData.activeTreePath,
    ]
  );

  const { model } = useFileTree(treeOptions);

  const gitStatus = useMemo<GitStatusEntry[]>(() => {
    if (!dirtyPaths?.size) return [];
    return Array.from(dirtyPaths).map((path) => ({
      path: toTreePath(path),
      status: "modified",
    }));
  }, [dirtyPaths]);

  useEffect(() => {
    model.resetPaths(treeData.paths, {
      preparedInput,
      initialExpandedPaths: activeAndParentPaths,
    });
    model.setGitStatus(gitStatus);
  }, [activeAndParentPaths, gitStatus, model, preparedInput, treeData.paths]);

  useEffect(() => {
    if (!treeData.activeTreePath) return;
    for (const ancestor of getAncestorPaths(treeData.activeTreePath)) {
      const item = model.getItem(ancestor);
      if (item?.isDirectory()) {
        (item as FileTreeDirectoryHandle).expand();
      }
    }
    const item = model.getItem(treeData.activeTreePath);
    item?.select();
    model.scrollToPath(treeData.activeTreePath, {
      focus: false,
      offset: "nearest",
    });
  }, [model, treeData.activeTreePath]);

  useEffect(() => {
    const query = searchValue.trim();
    if (query) {
      model.openSearch(query);
      model.setSearch(query);
    } else {
      model.setSearch(null);
      model.closeSearch();
    }
  }, [model, searchValue]);

  const getOriginalFolderPath = useCallback(
    (path: string) =>
      treeData.originalFolderPathByTreePath.get(path) ??
      treeData.originalFolderPathByTreePath.get(toTreePath(path)) ??
      toOriginalPath(path),
    [treeData.originalFolderPathByTreePath]
  );

  const renderContextMenu = useCallback(
    (
      item: { kind: "directory" | "file"; name: string; path: string },
      context: { close: (options?: { restoreFocus?: boolean }) => void }
    ) => {
      const treePath = toTreePath(item.path);
      const originalFilePath = treeData.originalFilePathByTreePath.get(treePath);
      const folderPath =
        item.kind === "directory"
          ? getOriginalFolderPath(item.path)
          : getParentFolderPath(item.path);
      const canDeleteFolder =
        item.kind === "directory" && !isSystemFolder(item.name);

      const run = (action: () => void) => {
        action();
        context.close();
      };

      return (
        <div className="trees-context-menu">
          <button
            type="button"
            onClick={() => run(() => createNewFile(folderPath))}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>New file</span>
          </button>
          {createNewFolder && (
            <button
              type="button"
              onClick={() => run(() => createNewFolder(folderPath))}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>New folder</span>
            </button>
          )}
          {item.kind === "file" && originalFilePath && renameFile && (
            <button
              type="button"
              onClick={() => run(() => renameFile(originalFilePath))}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Rename</span>
            </button>
          )}
          {item.kind === "file" && originalFilePath ? (
            <button
              type="button"
              className="danger"
              onClick={() => run(() => deleteFile(originalFilePath))}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete file</span>
            </button>
          ) : canDeleteFolder ? (
            <button
              type="button"
              className="danger"
              onClick={() => run(() => deleteFolder(getOriginalFolderPath(item.path)))}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete folder</span>
            </button>
          ) : null}
        </div>
      );
    },
    [
      createNewFile,
      createNewFolder,
      deleteFile,
      deleteFolder,
      getOriginalFolderPath,
      isSystemFolder,
      renameFile,
      treeData.originalFilePathByTreePath,
    ]
  );

  return (
    <div className="developer-tree flex h-full min-h-0 flex-col">
      <label className="developer-tree-search">
        <Search className="h-3.5 w-3.5" />
        <input
          value={searchValue}
          onChange={(event) => setSearchValue(event.target.value)}
          placeholder="Search files"
          spellCheck={false}
        />
        <span>{treeData.fileCount}</span>
      </label>
      <div className="min-h-0 flex-1">
        <PierreFileTree
          model={model}
          renderContextMenu={renderContextMenu}
          className="developer-file-tree"
          style={
            {
              height: "100%",
              "--trees-bg-override": "transparent",
              "--trees-fg-override": "var(--sidebar-text)",
              "--trees-fg-muted-override": "var(--sidebar-text-secondary)",
              "--trees-accent-override": "var(--ai-accent)",
              "--trees-border-color-override": "var(--sidebar-border)",
              "--trees-selected-bg-override": "var(--sidebar-selection-bg)",
              "--trees-selected-fg-override": "var(--sidebar-selection-fg)",
              "--trees-bg-muted-override": "var(--sidebar-hover-bg)",
              "--trees-search-bg-override": "var(--sidebar-input-bg)",
              "--trees-search-fg-override": "var(--sidebar-text)",
              "--trees-font-family-override":
                "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
              "--trees-font-size-override": "12px",
              "--trees-font-weight-regular-override": "500",
              "--trees-font-weight-semibold-override": "600",
              "--trees-border-radius-override": "4px",
              "--trees-item-height": "24px",
              "--trees-level-gap-override": "7px",
              "--trees-icon-width-override": "14px",
              "--trees-action-lane-width-override": "14px",
              "--trees-git-lane-width-override": "8px",
              "--trees-item-padding-x-override": "4px",
              "--trees-item-margin-x-override": "1px",
              "--trees-padding-inline-override": "2px",
              "--trees-scrollbar-gutter-override": "4px",
              "--trees-file-icon-color": "var(--sidebar-text-secondary)",
              "--trees-status-modified-override": "var(--ai-warning)",
              "--trees-git-modified-color-override": "var(--ai-warning)",
            } as React.CSSProperties
          }
        />
      </div>
    </div>
  );
}
