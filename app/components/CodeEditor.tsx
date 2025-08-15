"use client";

import { Editor, DiffEditor } from "@monaco-editor/react";
import React, {
  useState,
  useRef,
  useCallback,
  forwardRef,
  useImperativeHandle,
  useEffect,
} from "react";
import { Button } from "@/components/ui/button";
import { Check, X } from "lucide-react";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Monaco editor types not available in production build environment
import type { editor } from "monaco-editor";

import { useTheme } from "../contexts/ThemeContext";

// Minimal TypeScript worker interfaces to avoid using 'any'
type TypeScriptWorkerAccessor = (
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - Monaco editor types not available in production build environment
  uri: import("monaco-editor").Uri,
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
    instruction: string,
    startPos: number,
    endPos: number,
  ) => Promise<string | null>;
  pendingInlineCode?: string | null;
  onAcceptInlineEdit?: () => void;
  onRejectInlineEdit?: () => void;
}

interface InlineEditState {
  isOpen: boolean;
  selectedText: string;
  startPos: number;
  endPos: number;
  dialogPosition: { x: number; y: number };
  width: number;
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
    language: string,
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
    onInlineEdit,
    pendingInlineCode,
    onAcceptInlineEdit,
    onRejectInlineEdit,
    bottomPadding = 0,
  }: CodeEditorProps,
  ref: React.Ref<CodeEditorRef>,
) {
  const { theme: currentTheme } = useTheme();
  const [isEditorReady, setIsEditorReady] = useState(false);
  const [internalValue, setInternalValue] = useState(defaultValue);

  const [inlineEdit, setInlineEdit] = useState<InlineEditState>({
    isOpen: false,
    selectedText: "",
    startPos: 0,
    endPos: 0,
    dialogPosition: { x: 0, y: 0 },
    width: 400,
  });
  const inlineEditRef = useRef(inlineEdit);
  useEffect(() => {
    inlineEditRef.current = inlineEdit;
  }, [inlineEdit]);
  const editorDisposablesRef = useRef<Array<{ dispose: () => void }>>([]);
  const [instruction, setInstruction] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const diffEditorRef = useRef<editor.IStandaloneDiffEditor | null>(null);
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - Monaco editor types not available in production build environment
  const monacoRef = useRef<typeof import("monaco-editor") | null>(null);
  const themesInitializedRef = useRef(false);

  const currentValue =
    externalValue !== undefined ? externalValue : internalValue;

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
      monaco: typeof import("monaco-editor"),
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
        currentTheme === "dark" ? "subtle-dark" : "subtle-light",
      );
    },
    [currentTheme],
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
      monaco: typeof import("monaco-editor"),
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
        currentTheme === "dark" ? "subtle-dark" : "subtle-light",
      );

      // Helper to compute and update dialog position based on current selection or cursor
      const updateDialogPosition = () => {
        const model = editor.getModel();
        const selection = editor.getSelection();
        if (!model || !selection) return;
        const hasSelection = !selection.isEmpty();
        const start = hasSelection
          ? selection.getStartPosition()
          : selection.getPosition();
        const end = hasSelection
          ? selection.getEndPosition()
          : selection.getPosition();

        const startPosition = editor.getScrolledVisiblePosition(start);
        const endPosition = editor.getScrolledVisiblePosition(end);
        const editorElement = editor.getDomNode();
        const editorBounds = editorElement?.getBoundingClientRect();
        if (!startPosition || !endPosition || !editorBounds) return;

        const dialogHeight = 200;
        const spaceAbove = (editorBounds.top || 0) + (startPosition.top || 0);
        const spaceBelow =
          window.innerHeight - (editorBounds.top + endPosition.top + 20);
        const useAbove = spaceBelow < dialogHeight && spaceAbove > dialogHeight;
        const dialogY = useAbove
          ? editorBounds.top + startPosition.top - dialogHeight - 10
          : editorBounds.top + endPosition.top + 30;
        const editorWidth = editorBounds.width || 800;
        const dialogWidth = Math.max(360, Math.min(560, editorWidth / 2));

        setInlineEdit((prev) => ({
          ...prev,
          dialogPosition: {
            x: editorBounds.left + startPosition.left,
            y: dialogY,
          },
          width: dialogWidth,
        }));
      };

      // Add Cmd+K keyboard shortcut (works with or without selection)
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, () => {
        const selection = editor.getSelection();
        const model = editor.getModel();
        if (!selection || !model) return;

        const hasSelection = !selection.isEmpty();
        const selectedText = hasSelection
          ? model.getValueInRange(selection)
          : "";
        const anchor = hasSelection
          ? selection.getStartPosition()
          : selection.getPosition();
        const startPos = model.getOffsetAt(anchor);
        const endPos = hasSelection
          ? model.getOffsetAt(selection.getEndPosition())
          : startPos;

        // Initialize position then open
        updateDialogPosition();
        setInlineEdit({
          isOpen: true,
          selectedText,
          startPos,
          endPos,
          dialogPosition: { x: 0, y: 0 }, // will be immediately updated by updateDialogPosition
          width: 400,
        });
        setInstruction("");
        // Ensure position is set after state flush
        setTimeout(updateDialogPosition, 0);
      });

      // Keep dialog anchored while scrolling, cursor changes, or resizing
      editorDisposablesRef.current.forEach((d) => d.dispose());
      editorDisposablesRef.current = [];
      const d1 = editor.onDidScrollChange(() => {
        if (inlineEditRef.current.isOpen) updateDialogPosition();
      });
      const d2 = editor.onDidChangeCursorSelection(() => {
        if (inlineEditRef.current.isOpen) updateDialogPosition();
      });
      const onResize = () => {
        if (inlineEditRef.current.isOpen) updateDialogPosition();
      };
      window.addEventListener("resize", onResize);
      editorDisposablesRef.current.push(
        d1 as unknown as { dispose: () => void },
      );
      editorDisposablesRef.current.push(
        d2 as unknown as { dispose: () => void },
      );
      editorDisposablesRef.current.push({
        dispose: () => window.removeEventListener("resize", onResize),
      });
    },
    [currentTheme],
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
    [],
  );

  const handleInlineEditSubmit = async () => {
    if (onInlineEdit && instruction.trim() && !isProcessing) {
      setIsProcessing(true);
      try {
        const result = await onInlineEdit(
          inlineEdit.selectedText,
          instruction,
          inlineEdit.startPos,
          inlineEdit.endPos,
        );
        setInstruction("");

        // Move dialog to end of modified section if we have new code
        if (result && editorRef.current) {
          const editor = editorRef.current;
          const model = editor.getModel();
          if (model) {
            // Find where the changes end by looking at the modified code
            const lines = result.split("\n");
            const originalLines = currentValue.split("\n");
            let lastChangedLine = 0;

            // Find the last line that differs
            for (
              let i = 0;
              i < Math.max(lines.length, originalLines.length);
              i++
            ) {
              if (lines[i] !== originalLines[i]) {
                lastChangedLine = i;
              }
            }

            // Position dialog near the end of changes
            const endPosition = {
              lineNumber: Math.min(lastChangedLine + 2, lines.length),
              column: 1,
            };
            const position = editor.getScrolledVisiblePosition(endPosition);
            const editorElement = editor.getDomNode();
            const editorBounds = editorElement?.getBoundingClientRect();

            if (position && editorBounds) {
              setInlineEdit((prev) => ({
                ...prev,
                dialogPosition: {
                  x: (editorBounds.left || 0) + (position.left || 0),
                  y: (editorBounds.top || 0) + (position.top || 0) + 30,
                },
              }));
            }
          }
        }

        // Keep dialog open to allow Accept/Reject explicitly
      } catch (error) {
        console.error("Inline edit failed:", error);
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const handleInlineEditCancel = () => {
    if (!isProcessing) {
      setInlineEdit((prev) => ({ ...prev, isOpen: false }));
      setInstruction("");
      setIsProcessing(false);
      // Also clear any pending inline edits
      onRejectInlineEdit?.();
    }
  };

  // Show diff view if there's pending code (either regular or inline edit)
  const diffCode =
    pendingInlineCode || (pendingCode && showDiff ? pendingCode : null);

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
      fontSize: 14,
      fontFamily:
        "var(--font-geist-mono), 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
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
    [bottomPadding],
  );

  // Memoize theme to prevent unnecessary re-renders
  const diffTheme = React.useMemo(
    () => (currentTheme === "dark" ? "subtle-dark" : "subtle-light"),
    [currentTheme],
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

      {/* Stable container to prevent flashing */}
      <div
        className={`absolute inset-0 transition-opacity duration-150 ease-in-out ${isEditorReady ? "opacity-100" : "opacity-0"}`}
      >
        {memoizedDiffContent ? (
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
              fontSize: 14,
              fontFamily:
                "var(--font-geist-mono), 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
              lineNumbers: "on",
              roundedSelection: false,
              scrollBeyondLastLine: true,
              automaticLayout: true,
              padding: { top: 0, bottom: Math.max(0, bottomPadding) },
            }}
          />
        )}
      </div>

      {/* Accept/Reject buttons for inline edits */}
      {pendingInlineCode && memoizedDiffContent && (
        <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              onRejectInlineEdit?.();
              setInlineEdit((prev) => ({ ...prev, isOpen: false }));
              setInstruction("");
            }}
          >
            <X className="h-3.5 w-3.5 mr-1" /> Reject
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={() => {
              onAcceptInlineEdit?.();
              setInlineEdit((prev) => ({ ...prev, isOpen: false }));
              setInstruction("");
            }}
          >
            <Check className="h-3.5 w-3.5 mr-1" /> Accept
          </Button>
        </div>
      )}

      {/* Inline Edit Dialog */}
      {inlineEdit.isOpen && !memoizedDiffContent && (
        <div
          className="absolute z-50 bg-white dark:bg-[#252526] border border-gray-300 dark:border-[#3e3e3e] rounded-lg shadow-lg p-4"
          style={{
            left: inlineEdit.dialogPosition.x,
            top: inlineEdit.dialogPosition.y,
            width: inlineEdit.width,
          }}
        >
          <div className="mb-3">
            <div className="text-xs text-gray-900 dark:text-[#cccccc] font-medium mb-2">
              Inline Edit
            </div>
          </div>

          <textarea
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Describe the changes you want..."
            className="w-full h-20 bg-gray-100 dark:bg-[#1e1e1e] text-gray-900 dark:text-[#cccccc] text-sm resize-none border border-gray-300 dark:border-[#3e3e3e] rounded p-2 outline-none focus:border-blue-500 dark:focus:border-[#007acc]"
            autoFocus
            onKeyDown={(e) => {
              if (e.metaKey && e.key === "Enter" && !isProcessing) {
                e.preventDefault();
                handleInlineEditSubmit();
              } else if (e.key === "Escape" && !isProcessing) {
                e.preventDefault();
                handleInlineEditCancel();
              }
            }}
            disabled={isProcessing}
          />

          <div className="flex items-center justify-between mt-3">
            <div className="text-xs text-gray-500 dark:text-[#6a6a6a]">
              {isProcessing
                ? "Processing..."
                : pendingInlineCode
                  ? "Review diff in editor"
                  : "⌘↵ to apply • Esc to close"}
            </div>
            <div className="flex items-center gap-2">
              {pendingInlineCode ? (
                <>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={onRejectInlineEdit}
                  >
                    <X className="h-3.5 w-3.5 mr-1" /> Reject
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={onAcceptInlineEdit}
                  >
                    <Check className="h-3.5 w-3.5 mr-1" /> Accept
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleInlineEditCancel}
                    disabled={isProcessing}
                  >
                    Close
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleInlineEditSubmit}
                    disabled={!instruction.trim() || isProcessing}
                  >
                    {isProcessing ? "Applying..." : "Apply"}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const CodeEditor = forwardRef(CodeEditorInternal);

export default CodeEditor as React.ForwardRefExoticComponent<
  CodeEditorProps & React.RefAttributes<CodeEditorRef>
>;

export type { MonacoMarker };
