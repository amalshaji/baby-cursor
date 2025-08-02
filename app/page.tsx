"use client";

import CodeEditor from "./components/CodeEditor";
import MarkdownRenderer from "./components/MarkdownRenderer";
import ThemeSwitcher from "./components/ThemeSwitcher";
import { useState, useEffect, useRef } from "react";
import { useTheme } from "./contexts/ThemeContext";

interface ChatMessage {
  id: string;
  type: "user" | "assistant";
  content: string;
  timestamp: Date;
}

interface Checkpoint {
  id: string;
  sourceCode: string;
  chatHistory: ChatMessage[];
  timestamp: Date;
  description: string;
}

export default function Home() {
  const { theme } = useTheme();
  const [sourceCode, setSourceCode] = useState(
    `// Simple Calculator
function calculate(a, b, operation) {
  switch (operation) {
    case 'add': return a + b;
    case 'subtract': return a - b;
    case 'multiply': return a * b;
    case 'divide': return b !== 0 ? a / b : 'Error: Division by zero';
    default: return 'Error: Invalid operation';
  }
}

// Usage examples
console.log(calculate(10, 5, 'add'));      // 15
console.log(calculate(10, 5, 'subtract')); // 5
console.log(calculate(10, 5, 'multiply')); // 50
console.log(calculate(10, 0, 'divide'));   // Error: Division by zero`
  );
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [responseType, setResponseType] = useState<string>("explanation");
  const [pendingInlineCode, setPendingInlineCode] = useState<string | null>(
    null
  );
  const [selectedModel, setSelectedModel] = useState("gpt-oss-120b");
  const [instruction, setInstruction] = useState("");
  const [response, setResponse] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasUsedInstructions, setHasUsedInstructions] = useState(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const instructionRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom when chat history changes or when loading
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop =
        chatContainerRef.current.scrollHeight;
    }
  }, [chatHistory, isLoading, response]);

  // Auto-focus instructions editor after first use
  useEffect(() => {
    if (hasUsedInstructions && instructionRef.current && !isLoading) {
      instructionRef.current.focus();
    }
  }, [hasUsedInstructions, isLoading]);

  // Load checkpoints from localStorage on mount and create initial checkpoint
  useEffect(() => {
    const savedCheckpoints = localStorage.getItem("baby-cursor-checkpoints");
    if (savedCheckpoints) {
      try {
        const parsed = JSON.parse(savedCheckpoints);
        const checkpointsWithDates = parsed.map((cp: Checkpoint) => ({
          ...cp,
          timestamp: new Date(cp.timestamp),
          chatHistory: cp.chatHistory.map((msg: ChatMessage) => ({
            ...msg,
            timestamp: new Date(msg.timestamp),
          })),
        }));
        setCheckpoints(checkpointsWithDates);
      } catch (error) {
        console.error("Failed to load checkpoints:", error);
      }
    } else {
      // Create initial checkpoint if none exist
      setTimeout(() => {
        const initialCheckpoint: Checkpoint = {
          id: Date.now().toString(),
          sourceCode: `// Simple Calculator
function calculate(a, b, operation) {
  switch (operation) {
    case 'add': return a + b;
    case 'subtract': return a - b;
    case 'multiply': return a * b;
    case 'divide': return b !== 0 ? a / b : 'Error: Division by zero';
    default: return 'Error: Invalid operation';
  }
}

// Usage examples
console.log(calculate(10, 5, 'add'));      // 15
console.log(calculate(10, 5, 'subtract')); // 5
console.log(calculate(10, 5, 'multiply')); // 50
console.log(calculate(10, 0, 'divide'));   // Error: Division by zero`,
          chatHistory: [],
          timestamp: new Date(),
          description: "Initial state",
        };
        setCheckpoints([initialCheckpoint]);
      }, 100);
    }
  }, []);

  // Save checkpoints to localStorage whenever they change
  useEffect(() => {
    if (checkpoints.length > 0) {
      localStorage.setItem(
        "baby-cursor-checkpoints",
        JSON.stringify(checkpoints)
      );
    }
  }, [checkpoints]);

  const createCheckpoint = (description: string) => {
    const checkpoint: Checkpoint = {
      id: Date.now().toString(),
      sourceCode,
      chatHistory: [...chatHistory],
      timestamp: new Date(),
      description,
    };
    setCheckpoints((prev) => [checkpoint, ...prev].slice(0, 20)); // Keep only last 20 checkpoints
    return checkpoint.id;
  };

  const rollbackToCheckpoint = (checkpointId: string) => {
    const checkpoint = checkpoints.find((cp) => cp.id === checkpointId);
    if (
      checkpoint &&
      window.confirm(
        `Are you sure you want to rollback to this checkpoint? This will restore the editor state and delete all messages sent after this point.`
      )
    ) {
      setSourceCode(checkpoint.sourceCode);
      setChatHistory([...checkpoint.chatHistory]);
      setPendingCode(null);
      setResponse("");

      // Remove all checkpoints created after this one
      setCheckpoints((prev) =>
        prev.filter(
          (cp) => new Date(cp.timestamp) <= new Date(checkpoint.timestamp)
        )
      );
    }
  };

  const parseResponse = (fullResponse: string) => {
    const typeMatch = fullResponse.match(/## TYPE\s*([\s\S]*?)(?=\n##|$)/);
    const codeMatch = fullResponse.match(
      /## CODE\s*```[\s\S]*?\n([\s\S]*?)```/
    );
    const explanationMatch = fullResponse.match(
      /## EXPLANATION\s*([\s\S]*?)(?=\n##|$)/
    );

    const type = typeMatch ? typeMatch[1].trim() : "explanation";
    const code = codeMatch ? codeMatch[1].trim() : "";
    const explanation = explanationMatch ? explanationMatch[1].trim() : "";

    return { type, code, explanation };
  };

  const extractExplanationFromStream = (streamResponse: string) => {
    // Look for explanation section in the streaming response
    const explanationMatch = streamResponse.match(/## EXPLANATION\s*([\s\S]*?)(?=\n##|$)/);
    if (explanationMatch) {
      return explanationMatch[1].trim();
    }
    
    // If no explanation section found yet, check if we're still in the explanation part
    // by looking for content after the last ## EXPLANATION marker
    const lastExplanationIndex = streamResponse.lastIndexOf('## EXPLANATION');
    if (lastExplanationIndex !== -1) {
      const afterExplanation = streamResponse.substring(lastExplanationIndex + 14).trim();
      // Don't show if we've hit another section
      if (afterExplanation && !afterExplanation.includes('## TYPE') && !afterExplanation.includes('## CODE')) {
        return afterExplanation;
      }
    }
    
    return "";
  };

  const handleSubmit = async (customInstruction?: string) => {
    const currentInstruction = customInstruction || instruction.trim();
    if (!currentInstruction) return;

    // Create checkpoint before submitting instruction
    createCheckpoint(
      `Before: "${currentInstruction.slice(0, 50)}${
        currentInstruction.length > 50 ? "..." : ""
      }"`
    );

    // Add user message to chat history
    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      type: "user",
      content: currentInstruction,
      timestamp: new Date(),
    };

    setChatHistory((prev) => [...prev, userMessage]);
    setInstruction("");
    setIsLoading(true);
    setResponse("");
    // Don't reset responseType or pendingCode to preserve editor state
    setHasUsedInstructions(true);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourceCode: pendingCode || sourceCode, // Use pending code if available
          instruction: currentInstruction,
          chatHistory: chatHistory.slice(-10), // Send last 10 messages for context
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to generate response");
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullResponse = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") {
                setIsLoading(false);

                // Parse the complete response
                const { type, code, explanation } = parseResponse(fullResponse);

                if (type === "generation" && code) {
                  setResponseType(type);
                  setPendingCode(code);
                } else if (type === "explanation") {
                  // Only change to explanation if no pending code or if user wants explanation
                  if (!pendingCode) {
                    setResponseType("explanation");
                  }
                }
                if (explanation) {
                  // Add assistant message to chat history
                  const assistantMessage: ChatMessage = {
                    id: (Date.now() + 1).toString(),
                    type: "assistant",
                    content: explanation,
                    timestamp: new Date(),
                  };
                  setChatHistory((prev) => [...prev, assistantMessage]);
                }
                return;
              }
              try {
                const parsed = JSON.parse(data);
                if (parsed.content) {
                  fullResponse += parsed.content;
                  setResponse(fullResponse);
                }
              } catch {
                // Skip invalid JSON
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Error:", error);
      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: "assistant",
        content: "Error: Failed to generate response",
        timestamp: new Date(),
      };
      setChatHistory((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptCode = () => {
    if (pendingCode) {
      createCheckpoint("Code accepted");
      setSourceCode(pendingCode);
      setPendingCode(null);
    }
  };

  const handleUndoCode = () => {
    setPendingCode(null);
    setResponseType("explanation");
  };

  const handleNewChat = () => {
    // Auto-accept any pending changes before starting new chat
    if (pendingCode) {
      setSourceCode(pendingCode);
    }
    setChatHistory([]);
    setPendingCode(null);
    setResponse("");
    setResponseType("explanation");
  };

  const handleSamplePrompt = (prompt: string) => {
    setInstruction(prompt);
    handleSubmit(prompt);
  };

  const handleAcceptInlineEdit = () => {
    if (pendingInlineCode) {
      setSourceCode(pendingInlineCode);
      setPendingInlineCode(null);
    }
  };

  const handleRejectInlineEdit = () => {
    setPendingInlineCode(null);
  };

  const handleInlineEdit = async (
    selectedText: string,
    instruction: string,
    _startPos: number,
    _endPos: number
  ): Promise<string | null> => {
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourceCode: sourceCode,
          selectedText: selectedText,
          instruction: instruction,
          isInlineEdit: true,
          chatHistory: [], // Don't include chat history for inline edits
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to generate inline edit");
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullResponse = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") {
                // Parse the complete response
                const { type, code } = parseResponse(fullResponse);
                if (type === "generation" && code) {
                  setPendingInlineCode(code);
                  return code;
                }
                return null;
              }
              try {
                const parsed = JSON.parse(data);
                if (parsed.content) {
                  fullResponse += parsed.content;
                }
              } catch {
                // Skip invalid JSON
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Error with inline edit:", error);
      return null;
    }
    return null;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey && e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  };

  const samplePrompts = [
    "Add error handling to this function",
    "Convert this to TypeScript",
    "Add input validation",
    "Explain this code",
  ];

  return (
    <div className="h-screen w-screen flex">
      <div className="w-3/5 h-full">
        <CodeEditor
          language="typescript"
          height="100vh"
          theme={theme === "light" ? "light" : "dark"}
          onChange={(value) => setSourceCode(value || "")}
          value={sourceCode}
          pendingCode={pendingCode}
          showDiff={!!pendingCode && responseType === "generation"}
          onInlineEdit={handleInlineEdit}
          pendingInlineCode={pendingInlineCode}
          onAcceptInlineEdit={handleAcceptInlineEdit}
          onRejectInlineEdit={handleRejectInlineEdit}
        />
      </div>

      <div className="w-2/5 h-full bg-white dark:bg-[#1e1e1e] border-l border-gray-300 dark:border-[#3e3e3e] flex flex-col relative">
        {/* Header with controls */}
        <div className="flex-shrink-0 p-3 bg-gray-50 dark:bg-[#252526] border-b border-gray-300 dark:border-[#3e3e3e] flex items-center justify-between">
          <div className="text-sm text-gray-900 dark:text-[#cccccc] font-medium">Baby Cursor</div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            {chatHistory.length >= 10 && (
              <button
                onClick={handleNewChat}
                className="px-2 py-1 text-xs bg-orange-600 text-white rounded hover:bg-orange-700 transition-colors"
                title="Start new chat (limit reached)"
              >
                New Chat
              </button>
            )}
          </div>
        </div>

        {/* Chat limit warning - only show when at limit and no header buttons */}
        {chatHistory.length >= 10 && (
          <div className="flex-shrink-0 p-3 bg-orange-50 dark:bg-[#1a1a1a] border-b border-orange-600/50">
            <div className="text-orange-600 dark:text-orange-400 text-xs">
              Chat limit reached - consider starting a new chat for better
              performance
            </div>
          </div>
        )}

        {/* Chat History */}
        <div ref={chatContainerRef} className="flex-1 p-4 overflow-y-auto">
          {chatHistory.length === 0 ? (
            <div className="text-gray-500 dark:text-[#6a6a6a] text-sm">
              Enter instructions below to get AI-powered code modifications and
              explanations.
            </div>
          ) : (
            <div className="space-y-4">
              {chatHistory.map((message) => (
                <div key={message.id} className="flex flex-col">
                  {message.type === "user" ? (
                    <div className="mb-2">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                        <span className="text-xs text-gray-900 dark:text-[#cccccc] font-medium">
                          You
                        </span>
                        <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                          {message.timestamp.toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="relative">
                        <div className="bg-gray-50 dark:bg-[#252526] rounded-lg border border-gray-300 dark:border-[#3e3e3e] p-3">
                          <div className="text-gray-900 dark:text-[#cccccc] text-sm">
                            {message.content}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const checkpoint = checkpoints.find((cp) =>
                              cp.description.includes(
                                message.content.slice(0, 50)
                              )
                            );
                            if (checkpoint) {
                              rollbackToCheckpoint(checkpoint.id);
                            }
                          }}
                          className="absolute -bottom-3 -right-1 px-1 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] border border-gray-400 dark:border-[#6a6a6a] hover:border-gray-600 dark:hover:border-[#cccccc] opacity-80 hover:opacity-100 transition-all"
                          title="Restore to this point and load message in instructions"
                        >
                          Restore
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mb-2">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                        <span className="text-xs text-gray-900 dark:text-[#cccccc] font-medium">
                          Baby Cursor
                        </span>
                        <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                          {message.timestamp.toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="bg-gray-100 dark:bg-[#1a1a1a] rounded-lg border border-gray-300 dark:border-[#3e3e3e] p-3">
                        <MarkdownRenderer content={message.content} />
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Loading indicator */}
              {isLoading && (
                <div className="flex flex-col mb-2">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse"></div>
                    <span className="text-xs text-gray-900 dark:text-[#cccccc] font-medium">
                      Baby Cursor
                    </span>
                    <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">
                      Generating...
                    </span>
                  </div>
                  {response && (
                    <div className="bg-gray-100 dark:bg-[#1a1a1a] rounded-lg border border-gray-300 dark:border-[#3e3e3e] p-3">
                      <div className="text-gray-900 dark:text-[#cccccc] text-sm opacity-70">
                        <MarkdownRenderer content={extractExplanationFromStream(response)} />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sample Prompts - Show when no messages */}
        {chatHistory.length === 0 && (
          <div className="flex-shrink-0 px-4 pb-2">
            <div className="text-xs text-gray-500 dark:text-[#6a6a6a] mb-2">
              Try these suggestions:
            </div>
            <div className="flex flex-wrap gap-2">
              {samplePrompts.map((prompt, index) => (
                <button
                  key={index}
                  onClick={() => handleSamplePrompt(prompt)}
                  className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded-full hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors border border-gray-400 dark:border-[#6a6a6a] hover:border-gray-600 dark:hover:border-[#cccccc]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Instructions Input - Moved to bottom */}
        <div className="flex-shrink-0 p-4 border-t border-gray-300 dark:border-[#3e3e3e]">
          <div className="bg-gray-50 dark:bg-[#252526] rounded-lg border border-gray-300 dark:border-[#3e3e3e] p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <span className="text-sm text-gray-900 dark:text-[#cccccc] font-medium">
                  Instructions
                </span>
              </div>

              {/* Accept/Reject buttons - Show when there's pending code and response type is generation */}
              {pendingCode && responseType === "generation" && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleAcceptCode}
                    className="px-2 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-green-700 hover:border-green-600"
                  >
                    <span className="text-green-500">✓</span>
                    Accept
                  </button>
                  <button
                    onClick={handleUndoCode}
                    className="px-2 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-red-700 hover:border-red-600"
                  >
                    <span className="text-red-500">✗</span>
                    Reject
                  </button>
                </div>
              )}
            </div>
            <textarea
              ref={instructionRef}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={handleKeyDown}
              className="w-full h-24 bg-transparent text-gray-900 dark:text-[#cccccc] text-sm resize-none border-none outline-none placeholder-gray-500 dark:placeholder-[#6a6a6a]"
              placeholder="Ask Baby Cursor to edit your code..."
              disabled={isLoading}
            />
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-300 dark:border-[#3e3e3e]">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSubmit()}
                  disabled={!instruction.trim() || isLoading}
                  className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors disabled:bg-gray-100 dark:disabled:bg-[#2e2e2e] disabled:text-gray-400 dark:disabled:text-[#6a6a6a] disabled:cursor-not-allowed"
                >
                  {isLoading ? "Generating..." : "Apply"}
                </button>
                <button
                  onClick={() => {
                    setInstruction("");
                    setResponse("");
                  }}
                  className="px-3 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors"
                >
                  Cancel
                </button>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-gray-500 dark:text-[#6a6a6a]">Model:</span>
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="px-2 py-1 text-xs bg-gray-200 dark:bg-[#3e3e3e] text-gray-700 dark:text-[#cccccc] rounded border border-gray-300 dark:border-[#4e4e4e] hover:bg-gray-300 dark:hover:bg-[#4e4e4e] transition-colors outline-none"
                  >
                    <option value="gpt-oss-120b">gpt-oss-120b</option>
                  </select>
                </div>
              </div>
              <div className="text-xs text-gray-500 dark:text-[#6a6a6a]">⌘↵ to apply</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
