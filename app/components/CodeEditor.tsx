"use client";

import { Editor, DiffEditor } from "@monaco-editor/react";
import { useState, useRef, useCallback } from "react";
import type { editor } from "monaco-editor";
import { useTheme } from "../contexts/ThemeContext";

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

export default function CodeEditor({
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
}: CodeEditorProps) {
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

  const currentValue =
    externalValue !== undefined ? externalValue : internalValue;

  const handleEditorChange = (value: string | undefined) => {
    if (externalValue === undefined) {
      setInternalValue(value || "");
    }
    onChange?.(value);
  };

  const handleDiffEditorDidMount = useCallback((editor: editor.IStandaloneDiffEditor, monaco: typeof import("monaco-editor")) => {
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

    monaco.editor.setTheme(currentTheme === 'dark' ? 'subtle-dark' : 'subtle-light');
  }, [currentTheme]);

  const handleEditorDidMount = useCallback((editor: editor.IStandaloneCodeEditor, monaco: typeof import("monaco-editor")) => {
    editorRef.current = editor;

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
          key={`diff-${diffCode.slice(0, 50)}`} // Force remount with new key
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
            scrollBeyondLastLine: false,
            automaticLayout: true,
            readOnly: true,
            renderSideBySide: false,
            ignoreTrimWhitespace: true,
            renderIndicators: true,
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
        theme={currentTheme === "dark" ? "vs-dark" : "vs-light"}
        onChange={handleEditorChange}
        onMount={handleEditorDidMount}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
          lineNumbers: "on",
          roundedSelection: false,
          scrollBeyondLastLine: false,
          automaticLayout: true,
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
