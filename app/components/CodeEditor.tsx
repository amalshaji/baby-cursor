"use client";

import { Editor, DiffEditor } from "@monaco-editor/react";
import { FileDiff } from "@pierre/diffs/react";
import React, {
  useState,
  useRef,
  useCallback,
  forwardRef,
  useImperativeHandle,
  useEffect,
} from "react";
import type { FileDiffOptions, HunkData } from "@pierre/diffs";

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Monaco editor types not available in production build environment
import type { editor } from "monaco-editor";

import { useTheme } from "../contexts/ThemeContext";
import { buildFileDiffFromContents } from "../lib/diff-ops";

// Minimal TypeScript worker interfaces to avoid using 'any'
type TypeScriptWorkerAccessor = (
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - Monaco editor types not available in production build environment
  uri: import("monaco-editor").Uri
) => Promise<TypeScriptWorkerService>;
interface TypeScriptWorkerService {
  getSyntacticDiagnostics(fileName: string): Promise<readonly TSDiagnostic[]>;
  getSemanticDiagnostics(fileName: string): Promise<readonly TSDiagnostic[]>;
  getSuggestionDiagnostics?(fileName: string): Promise<readonly TSDiagnostic[]>;
}
interface TSNamespace {
  getTypeScriptWorker?: () => Promise<TypeScriptWorkerAccessor>;
  getJavaScriptWorker?: () => Promise<TypeScriptWorkerAccessor>;
}
interface TSDiagnostic {
  start?: number;
  length?: number;
  category?: number; // 0=Warning,1=Error,2=Suggestion,3=Message
  messageText?: unknown;
  next?: Array<{ messageText?: unknown }>;
}

interface CodeEditorProps {
  language?: string;
  defaultValue?: string;
  height?: string;
  theme?: "light" | "dark";
  path?: string;
  onChange?: (value: string | undefined) => void;
  value?: string;
  pendingCode?: string | null;
  showDiff?: boolean;
  diffBase?: string | null;
  bottomPadding?: number;
  onInlineEdit?: (
    selectedText: string,
    instruction: string
  ) => Promise<string | null>;
  pendingInlineCode?: string | null;
  onAcceptInlineEdit?: () => void;
  onRejectInlineEdit?: () => void;
  diffRenderer?: "pierre" | "monaco";
  onAcceptHunk?: (hunkIndex: number) => void;
  onRejectHunk?: (hunkIndex: number) => void;
}

type MonacoMarker = {
  message: string;
  severity: number;
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
};

export interface CodeEditorRef {
  getDiagnostics: () => MonacoMarker[];
  getDiagnosticsForCode: (
    code: string,
    language: string
  ) => Promise<MonacoMarker[]>;
}

function CodeEditorInternal(
  {
    language = "typescript",
    defaultValue = '// Welcome to Monaco Editor\nconsole.log("Hello, World!");',
    height = "400px",
    path,
    onChange,
    value: externalValue,
    pendingCode,
    showDiff = false,
    diffBase = null,
    bottomPadding = 0,
    onInlineEdit,
    pendingInlineCode,
    onAcceptInlineEdit,
    onRejectInlineEdit,
    diffRenderer,
    onAcceptHunk,
    onRejectHunk,
  }: CodeEditorProps,
  ref: React.Ref<CodeEditorRef>
) {
  const { theme: currentTheme } = useTheme();
  const [isEditorReady, setIsEditorReady] = useState(false);
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [isInlineEditMode, setIsInlineEditMode] = useState(false);
  const [inlineEditSelection, setInlineEditSelection] = useState<{
    startLine: number;
    startColumn: number;
    endLine: number;
    endColumn: number;
    text: string;
  } | null>(null);

  const editorDisposablesRef = useRef<Array<{ dispose: () => void }>>([]);
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const diffEditorRef = useRef<editor.IStandaloneDiffEditor | null>(null);
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - Monaco editor types not available in production build environment
  const monacoRef = useRef<typeof import("monaco-editor") | null>(null);
  const themesInitializedRef = useRef(false);

  const currentValue =
    externalValue !== undefined ? externalValue : internalValue;
  const resolvedDiffRenderer: "pierre" | "monaco" =
    diffRenderer ??
    (process.env.NEXT_PUBLIC_DIFF_RENDERER === "monaco"
      ? "monaco"
      : "pierre");

  const handleEditorChange = (value: string | undefined) => {
    if (externalValue === undefined) {
      setInternalValue(value || "");
    }
    onChange?.(value);
  };

  const handleDiffEditorDidMount = useCallback(
    (
      editor: editor.IStandaloneDiffEditor,
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore - Monaco editor types not available in production build environment
      monaco: typeof import("monaco-editor")
    ) => {
      diffEditorRef.current = editor;
      monacoRef.current = monaco;
      setIsEditorReady(true);

      // Only define themes once to avoid performance overhead
      if (!themesInitializedRef.current) {
        // Configure lighter diff colors for dark theme
        monaco.editor.defineTheme("subtle-dark", {
          base: "vs-dark",
          inherit: true,
          rules: [],
          colors: {
            "diffEditor.insertedTextBackground": "#28a74528", // Lighter green
            "diffEditor.removedTextBackground": "#f8514928", // Lighter red
            "diffEditor.insertedLineBackground": "#28a74518", // Lighter green for full lines
            "diffEditor.removedLineBackground": "#f8514918", // Lighter red for full lines
            "diffEditor.border": "#3e3e3e",
          },
        });

        // Configure lighter diff colors for light theme
        monaco.editor.defineTheme("subtle-light", {
          base: "vs",
          inherit: true,
          rules: [],
          colors: {
            "diffEditor.insertedTextBackground": "#28a74520", // Light green
            "diffEditor.removedTextBackground": "#f8514920", // Light red
            "diffEditor.insertedLineBackground": "#28a74510", // Very light green for full lines
            "diffEditor.removedLineBackground": "#f8514910", // Very light red for full lines
            "diffEditor.border": "#e1e4e8",
          },
        });

        themesInitializedRef.current = true;
      }

      // Set initial theme
      monaco.editor.setTheme(
        currentTheme === "dark" ? "subtle-dark" : "subtle-light"
      );
    },
    [currentTheme]
  );

  // Update Monaco editor theme when currentTheme changes
  useEffect(() => {
    if (monacoRef.current) {
      try {
        // Always use subtle themes for consistency, whether diff or regular editor
        const theme = currentTheme === "dark" ? "subtle-dark" : "subtle-light";
        monacoRef.current.editor.setTheme(theme);
      } catch (error) {
        console.warn("Failed to update Monaco theme:", error);
        // Fallback to standard themes
        const fallbackTheme = currentTheme === "dark" ? "vs-dark" : "vs-light";
        monacoRef.current.editor.setTheme(fallbackTheme);
      }
    }
  }, [currentTheme]);

  const handleEditorDidMount = useCallback(
    (
      editor: editor.IStandaloneCodeEditor,
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore - Monaco editor types not available in production build environment
      monaco: typeof import("monaco-editor")
    ) => {
      editorRef.current = editor;
      monacoRef.current = monaco;
      setIsEditorReady(true);

      // Configure TS/JS defaults to support React JSX/TSX
      try {
        const tsns = monaco.languages.typescript;
        tsns.typescriptDefaults.setCompilerOptions({
          jsx: tsns.JsxEmit.React,
        });
        tsns.javascriptDefaults.setCompilerOptions({
          // Enable JSX parsing in JS files too
          jsx: tsns.JsxEmit.React,
          allowJs: true,
          checkJs: false,
        });
      } catch {}

      // Add context menu item for inline edit
      if (onInlineEdit) {
        editor.addAction({
          id: "inline-edit",
          label: "Edit with AI",
          contextMenuGroupId: "navigation",
          keybindings: [
            monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyE,
          ],
          run: async () => {
            const selection = editor.getSelection();
            if (!selection || selection.isEmpty()) {
              // No selection, use current line
              const position = editor.getPosition();
              if (!position) return;

              const model = editor.getModel();
              if (!model) return;

              const lineContent = model.getLineContent(position.lineNumber);
              const startColumn = 1;
              const endColumn = lineContent.length + 1;

              const range = new monaco.Range(
                position.lineNumber,
                startColumn,
                position.lineNumber,
                endColumn
              );
              const text = model.getValueInRange(range);

              setInlineEditSelection({
                startLine: position.lineNumber,
                startColumn,
                endLine: position.lineNumber,
                endColumn,
                text,
              });
              setIsInlineEditMode(true);
            } else {
              // Use selection
              const model = editor.getModel();
              if (!model) return;

              const text = model.getValueInRange(selection);
              setInlineEditSelection({
                startLine: selection.startLineNumber,
                startColumn: selection.startColumn,
                endLine: selection.endLineNumber,
                endColumn: selection.endColumn,
                text,
              });
              setIsInlineEditMode(true);
            }
          },
        });
      }

      // Only define themes once to avoid performance overhead
      if (!themesInitializedRef.current) {
        // Configure lighter diff colors for dark theme
        monaco.editor.defineTheme("subtle-dark", {
          base: "vs-dark",
          inherit: true,
          rules: [],
          colors: {
            "diffEditor.insertedTextBackground": "#28a74528",
            "diffEditor.removedTextBackground": "#f8514928",
            "diffEditor.insertedLineBackground": "#28a74518",
            "diffEditor.removedLineBackground": "#f8514918",
            "diffEditor.border": "#3e3e3e",
          },
        });

        // Configure lighter diff colors for light theme
        monaco.editor.defineTheme("subtle-light", {
          base: "vs",
          inherit: true,
          rules: [],
          colors: {
            "diffEditor.insertedTextBackground": "#28a74520",
            "diffEditor.removedTextBackground": "#f8514920",
            "diffEditor.insertedLineBackground": "#28a74510",
            "diffEditor.removedLineBackground": "#f8514910",
            "diffEditor.border": "#e1e4e8",
          },
        });

        themesInitializedRef.current = true;
      }

      // Set initial theme
      monaco.editor.setTheme(
        currentTheme === "dark" ? "subtle-dark" : "subtle-light"
      );
    },
    [currentTheme, onInlineEdit]
  );

  // Cleanup editor disposables on unmount
  useEffect(() => {
    return () => {
      editorDisposablesRef.current.forEach((d) => {
        try {
          d.dispose();
        } catch {}
      });
      editorDisposablesRef.current = [];
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      getDiagnostics: () => {
        const monaco = monacoRef.current;
        if (!monaco) return [];
        // Prefer diagnostics for modified editor when diff is open
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore - Monaco editor types not available in production build environment
        let model: import("monaco-editor").editor.ITextModel | null = null;
        if (diffEditorRef.current) {
          const modified = diffEditorRef.current.getModifiedEditor();
          model = modified.getModel();
        } else if (editorRef.current) {
          model = editorRef.current.getModel();
        }
        if (!model) return [];
        const markers = monaco.editor.getModelMarkers({ resource: model.uri });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return markers.map((m: any) => ({
          message: m.message,
          severity: m.severity,
          startLineNumber: m.startLineNumber,
          startColumn: m.startColumn,
          endLineNumber: m.endLineNumber,
          endColumn: m.endColumn,
        }));
      },
      getDiagnosticsForCode: async (code: string, language: string) => {
        const monaco = monacoRef.current;
        if (!monaco) return [];
        const mode = language === "typescript" ? "typescript" : "javascript";
        const ext = mode === "typescript" ? "ts" : "js";
        const uri = monaco.Uri.parse(`inmemory://model/${Date.now()}.${ext}`);
        const model = monaco.editor.createModel(code, mode, uri);
        try {
          // Prefer using TS/JS worker for reliable diagnostics
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-ignore - Monaco editor types not available in production build environment
          const languagesUnknown = (monaco as typeof import("monaco-editor"))
            .languages as unknown;
          const tsNs: TSNamespace | undefined =
            (languagesUnknown &&
              (languagesUnknown as { typescript?: TSNamespace }).typescript) ||
            undefined;
          const getWorkerPromise:
            | Promise<TypeScriptWorkerAccessor>
            | undefined =
            mode === "typescript"
              ? tsNs?.getTypeScriptWorker?.()
              : tsNs?.getJavaScriptWorker?.();
          if (getWorkerPromise) {
            const workerFactory = await getWorkerPromise;
            const svc = await workerFactory(model.uri);
            const fileName = model.uri.toString();
            const syntactic: readonly TSDiagnostic[] =
              await svc.getSyntacticDiagnostics(fileName);
            const semantic: readonly TSDiagnostic[] =
              await svc.getSemanticDiagnostics(fileName);
            const suggestions: readonly TSDiagnostic[] =
              svc.getSuggestionDiagnostics
                ? await svc.getSuggestionDiagnostics(fileName)
                : [];
            const all: readonly TSDiagnostic[] = [
              ...(syntactic || []),
              ...(semantic || []),
              ...(suggestions || []),
            ];
            const flatten = (msg: unknown): string => {
              if (!msg) return "";
              if (typeof msg === "string") return msg;
              if (typeof msg === "object") {
                const m = msg as {
                  messageText?: unknown;
                  next?: Array<{ messageText?: unknown }>;
                };
                if (typeof m.messageText === "string") return m.messageText;
                if (m.messageText) return flatten(m.messageText);
                if (Array.isArray(m.next)) {
                  const parts = m.next.map((n) => flatten(n.messageText));
                  return parts.filter(Boolean).join(" ");
                }
              }
              return "";
            };
            return all.map((d: TSDiagnostic) => {
              const start: number = typeof d.start === "number" ? d.start : 0;
              const length: number =
                typeof d.length === "number" ? d.length : 0;
              const startPos = model.getPositionAt(start);
              const endPos = model.getPositionAt(start + length);
              const message = flatten(d);
              // Map TS DiagnosticCategory to Monaco severities (8=Error,4=Warning,2=Info,1=Hint)
              let severity = 2;
              if (d.category === 1) severity = 8;
              else if (d.category === 0) severity = 4;
              else if (d.category === 2) severity = 1; // Suggestion
              return {
                message,
                severity,
                startLineNumber: startPos.lineNumber,
                startColumn: startPos.column,
                endLineNumber: endPos.lineNumber,
                endColumn: endPos.column,
              } as MonacoMarker;
            });
          }
          // Fallback to model markers (may require a brief tick for worker to run)
          await new Promise((r) => setTimeout(r, 50));
          const markers = monaco.editor.getModelMarkers({
            resource: model.uri,
          });
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return markers.map((m: any) => ({
            message: m.message,
            severity: m.severity,
            startLineNumber: m.startLineNumber,
            startColumn: m.startColumn,
            endLineNumber: m.endLineNumber,
            endColumn: m.endColumn,
          }));
        } finally {
          model.dispose();
        }
      },
    }),
    []
  );

  // Show diff view if there's pending code
  const diffCode = pendingCode && showDiff ? pendingCode : null;

  // Track previous state to prevent unnecessary re-initialization
  const prevDiffState = useRef<boolean>(false);
  const prevPath = useRef<string | undefined>(undefined);

  // Only reset editor ready state when actually switching modes or files
  useEffect(() => {
    const isDiffMode = !!diffCode;
    const pathChanged = prevPath.current !== path;
    const modeChanged = prevDiffState.current !== isDiffMode;

    if (pathChanged || modeChanged) {
      setIsEditorReady(false);
      prevDiffState.current = isDiffMode;
      prevPath.current = path;
    }
  }, [diffCode, path]);

  // Memoize diff editor options to prevent unnecessary re-renders
  const diffEditorOptions = React.useMemo(
    () => ({
      minimap: { enabled: false },
      fontSize: 12,
      fontWeight: "500",
      fontFamily:
        "'Fragment Mono', 'Berkeley Mono', var(--font-geist-mono), 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      lineNumbers: "on" as const,
      roundedSelection: false,
      scrollBeyondLastLine: true,
      automaticLayout: true,
      readOnly: true,
      renderSideBySide: false,
      ignoreTrimWhitespace: true,
      renderIndicators: true,
      padding: { top: 0, bottom: Math.max(0, bottomPadding) },
    }),
    [bottomPadding]
  );

  // Memoize theme to prevent unnecessary re-renders
  const diffTheme = React.useMemo(
    () => (currentTheme === "dark" ? "subtle-dark" : "subtle-light"),
    [currentTheme]
  );

  // Memoize diff content to prevent re-renders when switching files
  const memoizedDiffContent = React.useMemo(() => {
    if (!diffCode) return null;
    return {
      original: diffBase ?? currentValue,
      modified: diffCode,
      language,
    };
  }, [diffCode, diffBase, currentValue, language]);

  const pierreFileDiff = React.useMemo(() => {
    if (!memoizedDiffContent) return null;
    try {
      return buildFileDiffFromContents({
        fileName: path ?? "untitled.ts",
        baseContent: memoizedDiffContent.original,
        pendingContent: memoizedDiffContent.modified,
      });
    } catch (error) {
      console.warn("Failed to build Pierre diff metadata:", error);
      return null;
    }
  }, [memoizedDiffContent, path]);

  const canUsePierreDiff =
    resolvedDiffRenderer === "pierre" &&
    !!memoizedDiffContent &&
    pierreFileDiff !== null;

  const pierreDiffOptions = React.useMemo<FileDiffOptions<undefined>>(
    () => ({
      theme: currentTheme === "dark" ? "pierre-dark" : "pierre-light",
      themeType: currentTheme === "dark" ? "dark" : "light",
      diffStyle: "unified",
      lineDiffType: "word",
      overflow: "scroll",
      // Keep unchanged regions visible so the diff feels like a full editor view.
      expandUnchanged: true,
      expansionLineCount: 1000000,
      // Apply overrides inside Pierre's shadow-root styles so Monaco background wins.
      unsafeCSS: `
        [data-diffs-header],
        [data-diffs],
        [data-error-wrapper] {
          --diffs-light-bg: #ffffff !important;
          --diffs-dark-bg: #1e1e1e !important;
          --diffs-bg: light-dark(var(--diffs-light-bg), var(--diffs-dark-bg)) !important;
          background-color: var(--diffs-bg) !important;
        }

        [data-line],
        [data-column-number] {
          background-color: var(--diffs-line-bg, var(--diffs-bg)) !important;
        }

        [data-separator='metadata'],
        [data-separator]:empty,
        [data-expand-button],
        [data-separator-content] {
          background-color: color-mix(in lab, var(--diffs-bg) 96%, var(--diffs-fg)) !important;
        }
      `,
      disableFileHeader: true,
      hunkSeparators: (hunk: HunkData) => {
        const wrapper = document.createElement("div");
        wrapper.className = "pierre-hunk-separator";

        const label = document.createElement("span");
        label.className = "pierre-hunk-label";
        label.textContent = `Change #${hunk.hunkIndex + 1}`;
        wrapper.appendChild(label);

        if (onAcceptHunk || onRejectHunk) {
          const actions = document.createElement("div");
          actions.className = "pierre-hunk-actions";

          if (onAcceptHunk) {
            const acceptBtn = document.createElement("button");
            acceptBtn.type = "button";
            acceptBtn.className = "pierre-hunk-action pierre-hunk-action-accept";
            acceptBtn.textContent = "Accept";
            acceptBtn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              onAcceptHunk(hunk.hunkIndex);
            });
            actions.appendChild(acceptBtn);
          }

          if (onRejectHunk) {
            const rejectBtn = document.createElement("button");
            rejectBtn.type = "button";
            rejectBtn.className = "pierre-hunk-action pierre-hunk-action-reject";
            rejectBtn.textContent = "Reject";
            rejectBtn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              onRejectHunk(hunk.hunkIndex);
            });
            actions.appendChild(rejectBtn);
          }

          wrapper.appendChild(actions);
        }

        return wrapper;
      },
    }),
    [currentTheme, onAcceptHunk, onRejectHunk]
  );

  useEffect(() => {
    if (canUsePierreDiff) {
      // Monaco diff API is unavailable in Pierre mode.
      diffEditorRef.current = null;
      setIsEditorReady(true);
    }
  }, [canUsePierreDiff, memoizedDiffContent, path]);

  // Update language without remounting editor to prevent flashing
  useEffect(() => {
    if (!isEditorReady) return;

    if (editorRef.current && monacoRef.current && !memoizedDiffContent) {
      const model = editorRef.current.getModel();
      if (model && language) {
        try {
          monacoRef.current.editor.setModelLanguage(model, language);
        } catch (error) {
          console.warn("Failed to update editor language:", error);
        }
      }
    }
    if (diffEditorRef.current && monacoRef.current && memoizedDiffContent) {
      try {
        const originalModel = diffEditorRef.current
          .getOriginalEditor()
          .getModel();
        const modifiedModel = diffEditorRef.current
          .getModifiedEditor()
          .getModel();
        if (originalModel && language) {
          monacoRef.current.editor.setModelLanguage(originalModel, language);
        }
        if (modifiedModel && language) {
          monacoRef.current.editor.setModelLanguage(modifiedModel, language);
        }
      } catch (error) {
        console.warn("Failed to update diff editor language:", error);
      }
    }
  }, [language, memoizedDiffContent, isEditorReady]);

  return (
    <div
      className="relative w-full h-full"
      style={{
        backgroundColor: currentTheme === "dark" ? "#1e1e1e" : "#ffffff",
      }}
    >
      {/* Loading overlay to prevent flashing - match Monaco editor background */}
      {!isEditorReady && (
        <div
          className="absolute inset-0 flex items-center justify-center z-10 transition-opacity duration-100"
          style={{
            backgroundColor: currentTheme === "dark" ? "#1e1e1e" : "#ffffff",
          }}
        >
          <div className="text-sm text-gray-500 dark:text-gray-400 animate-pulse">
            Loading editor...
          </div>
        </div>
      )}

      {/* Inline Edit Modal */}
      {isInlineEditMode && inlineEditSelection && (
        <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-20">
          <div className="bg-white dark:bg-gray-800 p-4 rounded-lg shadow-lg max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
              Edit with AI
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
              Selected text: &ldquo;
              {inlineEditSelection.text.length > 50
                ? inlineEditSelection.text.substring(0, 50) + "..."
                : inlineEditSelection.text}
              &rdquo;
            </p>
            <textarea
              className="w-full p-2 border rounded mb-3 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white border-gray-300 dark:border-gray-600"
              placeholder="Describe how you want to modify this code..."
              rows={3}
              onKeyDown={async (e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  const instruction = (
                    e.target as HTMLTextAreaElement
                  ).value.trim();
                  if (instruction && onInlineEdit) {
                    setIsInlineEditMode(false);
                    await onInlineEdit(inlineEditSelection.text, instruction);
                  }
                } else if (e.key === "Escape") {
                  setIsInlineEditMode(false);
                  setInlineEditSelection(null);
                }
              }}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                className="px-3 py-1 text-sm bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-300 dark:hover:bg-gray-500"
                onClick={() => {
                  setIsInlineEditMode(false);
                  setInlineEditSelection(null);
                }}
              >
                Cancel
              </button>
              <button
                className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600"
                onClick={async (e) => {
                  const textarea = e.currentTarget.previousElementSibling
                    ?.previousElementSibling as HTMLTextAreaElement;
                  const instruction = textarea?.value.trim();
                  if (instruction && onInlineEdit) {
                    setIsInlineEditMode(false);
                    await onInlineEdit(inlineEditSelection.text, instruction);
                  }
                }}
              >
                Apply (Ctrl+Enter)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Edit Accept/Reject Buttons */}
      {pendingInlineCode && onAcceptInlineEdit && onRejectInlineEdit && (
        <div className="absolute top-2 right-2 flex gap-2 z-10">
          <button
            className="px-3 py-1 text-xs bg-green-500 text-white rounded hover:bg-green-600 shadow-lg"
            onClick={onAcceptInlineEdit}
            title="Accept inline edit"
          >
            Accept
          </button>
          <button
            className="px-3 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600 shadow-lg"
            onClick={onRejectInlineEdit}
            title="Reject inline edit"
          >
            Reject
          </button>
        </div>
      )}

      {/* Stable container to prevent flashing */}
      <div
        className={`absolute inset-0 transition-opacity duration-150 ease-in-out ${
          isEditorReady ? "opacity-100" : "opacity-0"
        }`}
      >
        {memoizedDiffContent ? (
          canUsePierreDiff && pierreFileDiff ? (
            <div
              className="h-full overflow-auto pierre-diff-shell"
              style={{ paddingBottom: Math.max(0, bottomPadding) }}
            >
              <FileDiff
                key={`pierre-diff-${path || "default"}`}
                fileDiff={pierreFileDiff}
                options={pierreDiffOptions}
                className="pierre-diff-view"
                style={{ height: "100%" }}
              />
            </div>
          ) : (
            <DiffEditor
              key={`diff-${path || "default"}`} // Stable key per file path
              height={height}
              language={memoizedDiffContent.language}
              original={memoizedDiffContent.original}
              modified={memoizedDiffContent.modified}
              theme={diffTheme}
              onMount={handleDiffEditorDidMount}
              options={diffEditorOptions}
            />
          )
        ) : (
          <Editor
            key={`editor-${path || "default"}`} // Stable key per file path
            height={height}
            path={path}
            language={language}
            value={currentValue}
            theme={currentTheme === "dark" ? "subtle-dark" : "subtle-light"}
            onChange={handleEditorChange}
            onMount={handleEditorDidMount}
            options={{
              minimap: { enabled: false },
              fontSize: 12,
              fontWeight: "500",
              fontFamily:
                "'Fragment Mono', 'Berkeley Mono', var(--font-geist-mono), 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
              lineNumbers: "on",
              roundedSelection: false,
              scrollBeyondLastLine: true,
              automaticLayout: true,
              padding: { top: 0, bottom: Math.max(0, bottomPadding) },
            }}
          />
        )}
      </div>
    </div>
  );
}

const CodeEditor = forwardRef(CodeEditorInternal);

export default CodeEditor as React.ForwardRefExoticComponent<
  CodeEditorProps & React.RefAttributes<CodeEditorRef>
>;

export type { MonacoMarker };
