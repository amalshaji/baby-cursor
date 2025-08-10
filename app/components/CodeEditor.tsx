"use client";

import { Editor, DiffEditor } from "@monaco-editor/react";
import React, { useState, useRef, useCallback, forwardRef, useImperativeHandle, useEffect } from "react";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Monaco editor types not available in production build environment
import type { editor } from "monaco-editor";

import { useTheme } from "../contexts/ThemeContext";

// Minimal TypeScript worker interfaces to avoid using 'any'
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Monaco editor types not available in production build environment
type TypeScriptWorkerAccessor = (uri: import("monaco-editor").Uri) => Promise<TypeScriptWorkerService>;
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
    endPos: number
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
  getDiagnosticsForCode: (code: string, language: string) => Promise<MonacoMarker[]>;
}

function CodeEditorInternal({
  language = "typescript",
  defaultValue = '// Welcome to Monaco Editor\nconsole.log("Hello, World!");',
  height = "400px",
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
}: CodeEditorProps, ref: React.Ref<CodeEditorRef>) {
  const { theme: currentTheme } = useTheme();
  const [internalValue, setInternalValue] = useState(defaultValue);

  const [inlineEdit, setInlineEdit] = useState<InlineEditState>({
    isOpen: false,
    selectedText: "",
    startPos: 0,
    endPos: 0,
    dialogPosition: { x: 0, y: 0 },
    width: 400,
  });
  const [instruction, setInstruction] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const diffEditorRef = useRef<editor.IStandaloneDiffEditor | null>(null);
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - Monaco editor types not available in production build environment
  const monacoRef = useRef<typeof import("monaco-editor") | null>(null);

  const currentValue =
    externalValue !== undefined ? externalValue : internalValue;

  const handleEditorChange = (value: string | undefined) => {
    if (externalValue === undefined) {
      setInternalValue(value || "");
    }
    onChange?.(value);
  };

  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - Monaco editor types not available in production build environment  
  const handleDiffEditorDidMount = useCallback((editor: editor.IStandaloneDiffEditor, monaco: typeof import("monaco-editor")) => {
    diffEditorRef.current = editor;
    monacoRef.current = monaco;

    // Configure lighter diff colors for dark theme
    monaco.editor.defineTheme('subtle-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'diffEditor.insertedTextBackground': '#28a74528', // Lighter green
        'diffEditor.removedTextBackground': '#f8514928', // Lighter red
        'diffEditor.insertedLineBackground': '#28a74518', // Lighter green for full lines
        'diffEditor.removedLineBackground': '#f8514918', // Lighter red for full lines
        'diffEditor.border': '#3e3e3e',
      }
    });

    // Configure lighter diff colors for light theme
    monaco.editor.defineTheme('subtle-light', {
      base: 'vs',
      inherit: true,
      rules: [],
      colors: {
        'diffEditor.insertedTextBackground': '#28a74520', // Light green
        'diffEditor.removedTextBackground': '#f8514920', // Light red
        'diffEditor.insertedLineBackground': '#28a74510', // Very light green for full lines
        'diffEditor.removedLineBackground': '#f8514910', // Very light red for full lines
        'diffEditor.border': '#e1e4e8',
      }
    });

    // Set initial theme
    monaco.editor.setTheme(currentTheme === 'dark' ? 'subtle-dark' : 'subtle-light');
  }, [currentTheme]);

  // Update Monaco editor theme when currentTheme changes
  useEffect(() => {
    if (monacoRef.current) {
      try {
        // Always use subtle themes for consistency, whether diff or regular editor
        const theme = currentTheme === 'dark' ? 'subtle-dark' : 'subtle-light';
        monacoRef.current.editor.setTheme(theme);
      } catch (error) {
        console.warn('Failed to update Monaco theme:', error);
        // Fallback to standard themes
        const fallbackTheme = currentTheme === 'dark' ? 'vs-dark' : 'vs-light';
        monacoRef.current.editor.setTheme(fallbackTheme);
      }
    }
  }, [currentTheme]);

  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - Monaco editor types not available in production build environment
  const handleEditorDidMount = useCallback((editor: editor.IStandaloneCodeEditor, monaco: typeof import("monaco-editor")) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Define custom themes for regular editor as well
    monaco.editor.defineTheme('subtle-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'diffEditor.insertedTextBackground': '#28a74528',
        'diffEditor.removedTextBackground': '#f8514928',
        'diffEditor.insertedLineBackground': '#28a74518',
        'diffEditor.removedLineBackground': '#f8514918',
        'diffEditor.border': '#3e3e3e',
      }
    });

    monaco.editor.defineTheme('subtle-light', {
      base: 'vs',
      inherit: true,
      rules: [],
      colors: {
        'diffEditor.insertedTextBackground': '#28a74520',
        'diffEditor.removedTextBackground': '#f8514920',
        'diffEditor.insertedLineBackground': '#28a74510',
        'diffEditor.removedLineBackground': '#f8514910',
        'diffEditor.border': '#e1e4e8',
      }
    });

    // Add Cmd+K keyboard shortcut
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, () => {
      const selection = editor.getSelection();
      const model = editor.getModel();

      if (selection && model && !selection.isEmpty()) {
        const selectedText = model.getValueInRange(selection);
        const startPos = model.getOffsetAt(selection.getStartPosition());
        const endPos = model.getOffsetAt(selection.getEndPosition());

        // Get selection position for dialog placement
        const startPosition = editor.getScrolledVisiblePosition(
          selection.getStartPosition()
        );
        const endPosition = editor.getScrolledVisiblePosition(
          selection.getEndPosition()
        );
        const editorElement = editor.getDomNode();
        const editorBounds = editorElement?.getBoundingClientRect();

        // Position dialog above or below selection based on available space
        const dialogHeight = 200; // Approximate dialog height
        const spaceAbove = (editorBounds?.top || 0) + (startPosition?.top || 0);
        const spaceBelow =
          window.innerHeight -
          ((editorBounds?.top || 0) + (endPosition?.top || 0) + 20);

        const useAbove = spaceBelow < dialogHeight && spaceAbove > dialogHeight;
        const dialogY = useAbove
          ? (editorBounds?.top || 0) +
          (startPosition?.top || 0) -
          dialogHeight -
          10
          : (editorBounds?.top || 0) + (endPosition?.top || 0) + 30;

        // Calculate dialog width as half of editor width
        const editorWidth = editorBounds?.width || 800;
        const dialogWidth = Math.max(400, editorWidth / 2);

        setInlineEdit({
          isOpen: true,
          selectedText,
          startPos,
          endPos,
          dialogPosition: {
            x: (editorBounds?.left || 0) + (startPosition?.left || 0),
            y: dialogY,
          },
          width: dialogWidth,
        });
        setInstruction("");
      }
    });
  }, []);

  useImperativeHandle(ref, () => ({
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
      const mode = language === 'typescript' ? 'typescript' : 'javascript';
      const ext = mode === 'typescript' ? 'ts' : 'js';
      const uri = monaco.Uri.parse(`inmemory://model/${Date.now()}.${ext}`);
      const model = monaco.editor.createModel(code, mode, uri);
      try {
        // Prefer using TS/JS worker for reliable diagnostics
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore - Monaco editor types not available in production build environment
        const languagesUnknown = (monaco as typeof import("monaco-editor")).languages as unknown;
        const tsNs: TSNamespace | undefined = (languagesUnknown && (languagesUnknown as { typescript?: TSNamespace }).typescript) || undefined;
        const getWorkerPromise: Promise<TypeScriptWorkerAccessor> | undefined = mode === 'typescript'
          ? tsNs?.getTypeScriptWorker?.()
          : tsNs?.getJavaScriptWorker?.();
        if (getWorkerPromise) {
          const workerFactory = await getWorkerPromise;
          const svc = await workerFactory(model.uri);
          const fileName = model.uri.toString();
          const syntactic: readonly TSDiagnostic[] = await svc.getSyntacticDiagnostics(fileName);
          const semantic: readonly TSDiagnostic[] = await svc.getSemanticDiagnostics(fileName);
          const suggestions: readonly TSDiagnostic[] = svc.getSuggestionDiagnostics
            ? await svc.getSuggestionDiagnostics(fileName)
            : [];
          const all: readonly TSDiagnostic[] = [
            ...(syntactic || []),
            ...(semantic || []),
            ...(suggestions || [])
          ];
          const flatten = (msg: unknown): string => {
            if (!msg) return '';
            if (typeof msg === 'string') return msg;
            if (typeof msg === 'object') {
              const m = msg as { messageText?: unknown; next?: Array<{ messageText?: unknown }> };
              if (typeof m.messageText === 'string') return m.messageText;
              if (m.messageText) return flatten(m.messageText);
              if (Array.isArray(m.next)) {
                const parts = m.next.map((n) => flatten(n.messageText));
                return parts.filter(Boolean).join(' ');
              }
            }
            return '';
          };
          return all.map((d: TSDiagnostic) => {
            const start: number = typeof d.start === 'number' ? d.start : 0;
            const length: number = typeof d.length === 'number' ? d.length : 0;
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
      } finally {
        model.dispose();
      }
    }
  }), []);

  const handleInlineEditSubmit = async () => {
    if (onInlineEdit && instruction.trim() && !isProcessing) {
      setIsProcessing(true);
      try {
        const result = await onInlineEdit(
          inlineEdit.selectedText,
          instruction,
          inlineEdit.startPos,
          inlineEdit.endPos
        );
        setInstruction("");

        // Move dialog to end of modified section if we have new code
        if (result && editorRef.current) {
          const editor = editorRef.current;
          const model = editor.getModel();
          if (model) {
            // Find where the changes end by looking at the modified code
            const lines = result.split('\n');
            const originalLines = currentValue.split('\n');
            let lastChangedLine = 0;

            // Find the last line that differs
            for (let i = 0; i < Math.max(lines.length, originalLines.length); i++) {
              if (lines[i] !== originalLines[i]) {
                lastChangedLine = i;
              }
            }

            // Position dialog near the end of changes
            const endPosition = { lineNumber: Math.min(lastChangedLine + 2, lines.length), column: 1 };
            const position = editor.getScrolledVisiblePosition(endPosition);
            const editorElement = editor.getDomNode();
            const editorBounds = editorElement?.getBoundingClientRect();

            if (position && editorBounds) {
              setInlineEdit(prev => ({
                ...prev,
                dialogPosition: {
                  x: (editorBounds.left || 0) + (position.left || 0),
                  y: (editorBounds.top || 0) + (position.top || 0) + 30
                }
              }));
            }
          }
        }

        // Keep dialog open to show diff in main editor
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
  if (diffCode) {
    return (
      <div className="relative w-full h-full">
        <DiffEditor
          key="stable-diff-editor"
          height={height}
          language={language}
          original={diffBase ?? currentValue}
          modified={diffCode}
          theme={currentTheme === "dark" ? "subtle-dark" : "subtle-light"}
          onMount={handleDiffEditorDidMount}
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
            lineNumbers: "on",
            roundedSelection: false,
            scrollBeyondLastLine: true,
            automaticLayout: true,
            readOnly: true,
            renderSideBySide: false,
            ignoreTrimWhitespace: true,
            renderIndicators: true,
            padding: { top: 0, bottom: Math.max(0, bottomPadding) },
          }}
        />

        {/* Accept/Reject buttons for inline edits */}
        {pendingInlineCode && (
          <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
            <button
              onClick={() => {
                onRejectInlineEdit?.();
                setInlineEdit((prev) => ({ ...prev, isOpen: false }));
                setInstruction("");
              }}
              className="px-3 py-1 text-xs bg-[#3e3e3e] text-[#cccccc] rounded hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-red-700 hover:border-red-600"
            >
              <span className="text-red-500">✗</span>
              Reject
            </button>
            <button
              onClick={() => {
                onAcceptInlineEdit?.();
                setInlineEdit((prev) => ({ ...prev, isOpen: false }));
                setInstruction("");
              }}
              className="px-3 py-1 text-xs bg-[#3e3e3e] text-[#cccccc] rounded hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-green-700 hover:border-green-600"
            >
              <span className="text-green-500">✓</span>
              Accept
            </button>
          </div>
        )}

        {/* Inline Edit Dialog */}
        {inlineEdit.isOpen && (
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
                    <button
                      onClick={() => {
                        onRejectInlineEdit?.();
                        setInlineEdit((prev) => ({ ...prev, isOpen: false }));
                        setInstruction("");
                      }}
                      className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-red-700 hover:border-red-600"
                    >
                      <span className="text-red-500">✗</span>
                      Reject
                    </button>
                    <button
                      onClick={() => {
                        onAcceptInlineEdit?.();
                        setInlineEdit((prev) => ({ ...prev, isOpen: false }));
                        setInstruction("");
                      }}
                      className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-green-700 hover:border-green-600"
                    >
                      <span className="text-green-500">✓</span>
                      Accept
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={handleInlineEditCancel}
                      disabled={isProcessing}
                      className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors disabled:bg-gray-100 dark:disabled:bg-[#2e2e2e] disabled:text-gray-400 dark:disabled:text-[#6a6a6a] disabled:cursor-not-allowed"
                    >
                      Close
                    </button>
                    <button
                      onClick={handleInlineEditSubmit}
                      disabled={!instruction.trim() || isProcessing}
                      className="px-3 py-1 text-xs bg-blue-600 dark:bg-[#0e639c] text-white rounded hover:bg-blue-700 dark:hover:bg-[#1177bb] transition-colors disabled:bg-gray-200 dark:disabled:bg-[#2e2e2e] disabled:text-gray-400 dark:disabled:text-[#6a6a6a] disabled:cursor-not-allowed flex items-center gap-1"
                    >
                      {isProcessing && (
                        <div className="w-3 h-3 border border-[#6a6a6a] border-t-white rounded-full animate-spin"></div>
                      )}
                      {isProcessing ? "Applying..." : "Apply"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <Editor
        key="main-editor" // Ensure stable key for main editor
        height={height}
        language={language}
        value={currentValue}
        theme={currentTheme === "dark" ? "subtle-dark" : "subtle-light"}
        onChange={handleEditorChange}
        onMount={handleEditorDidMount}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
          lineNumbers: "on",
          roundedSelection: false,
          scrollBeyondLastLine: true,
          automaticLayout: true,
          padding: { top: 0, bottom: Math.max(0, bottomPadding) },
        }}
      />

      {/* Inline Edit Dialog */}
      {inlineEdit.isOpen && (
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
                  <button
                    onClick={onRejectInlineEdit}
                    className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-red-700 hover:border-red-600"
                  >
                    <span className="text-red-500">✗</span>
                    Reject
                  </button>
                  <button
                    onClick={onAcceptInlineEdit}
                    className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-green-700 hover:border-green-600"
                  >
                    <span className="text-green-500">✓</span>
                    Accept
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={handleInlineEditCancel}
                    disabled={isProcessing}
                    className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors disabled:bg-gray-100 dark:disabled:bg-[#2e2e2e] disabled:text-gray-400 dark:disabled:text-[#6a6a6a] disabled:cursor-not-allowed"
                  >
                    Close
                  </button>
                  <button
                    onClick={handleInlineEditSubmit}
                    disabled={!instruction.trim() || isProcessing}
                    className="px-3 py-1 text-xs bg-blue-600 dark:bg-[#0e639c] text-white rounded hover:bg-blue-700 dark:hover:bg-[#1177bb] transition-colors disabled:bg-gray-200 dark:disabled:bg-[#2e2e2e] disabled:text-gray-400 dark:disabled:text-[#6a6a6a] disabled:cursor-not-allowed flex items-center gap-1"
                  >
                    {isProcessing && (
                      <div className="w-3 h-3 border border-[#6a6a6a] border-t-white rounded-full animate-spin"></div>
                    )}
                    {isProcessing ? "Applying..." : "Apply"}
                  </button>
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

export default CodeEditor as React.ForwardRefExoticComponent<CodeEditorProps & React.RefAttributes<CodeEditorRef>>;

export type { MonacoMarker };
