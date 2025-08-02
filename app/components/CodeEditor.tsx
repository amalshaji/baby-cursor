"use client";

import { Editor, DiffEditor } from "@monaco-editor/react";
import { useState } from "react";

interface CodeEditorProps {
  language?: string;
  defaultValue?: string;
  height?: string;
  theme?: "light" | "dark";
  onChange?: (value: string | undefined) => void;
  value?: string;
  pendingCode?: string | null;
  showDiff?: boolean;
}

export default function CodeEditor({
  language = "typescript",
  defaultValue = '// Welcome to Monaco Editor\nconsole.log("Hello, World!");',
  height = "400px",
  theme = "dark",
  onChange,
  value: externalValue,
  pendingCode,
  showDiff = false,
}: CodeEditorProps) {
  const [internalValue, setInternalValue] = useState(defaultValue);

  const currentValue =
    externalValue !== undefined ? externalValue : internalValue;

  const handleEditorChange = (value: string | undefined) => {
    if (externalValue === undefined) {
      setInternalValue(value || "");
    }
    onChange?.(value);
  };

  // Show diff view if there's pending code
  if (pendingCode && showDiff) {
    return (
      <DiffEditor
        height={height}
        language={language}
        original={currentValue}
        modified={pendingCode}
        theme={theme === "dark" ? "vs-dark" : "vs-light"}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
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
    );
  }

  return (
    <Editor
      height={height}
      language={language}
      value={currentValue}
      theme={theme === "dark" ? "vs-dark" : "vs-light"}
      onChange={handleEditorChange}
      options={{
        minimap: { enabled: false },
        fontSize: 14,
        lineNumbers: "on",
        roundedSelection: false,
        scrollBeyondLastLine: false,
        automaticLayout: true,
      }}
    />
  );
}
