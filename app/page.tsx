'use client';

import CodeEditor from "./components/CodeEditor";
import MarkdownRenderer from "./components/MarkdownRenderer";
import { useState, useEffect, useRef } from "react";

interface ChatMessage {
  id: string;
  type: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export default function Home() {
  const [sourceCode, setSourceCode] = useState('// Welcome to Monaco Editor\nconsole.log("Hello, World!");');
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [instruction, setInstruction] = useState('');
  const [response, setResponse] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasUsedInstructions, setHasUsedInstructions] = useState(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const instructionRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom when chat history changes or when loading
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatHistory, isLoading, response]);

  // Auto-focus instructions editor after first use
  useEffect(() => {
    if (hasUsedInstructions && instructionRef.current && !isLoading) {
      instructionRef.current.focus();
    }
  }, [hasUsedInstructions, isLoading]);

  const parseResponse = (fullResponse: string) => {
    const codeMatch = fullResponse.match(/## CODE\s*```[\s\S]*?\n([\s\S]*?)```/);
    const explanationMatch = fullResponse.match(/## EXPLANATION\s*([\s\S]*?)(?=\n##|$)/);
    
    const code = codeMatch ? codeMatch[1].trim() : '';
    const explanation = explanationMatch ? explanationMatch[1].trim() : '';
    
    return { code, explanation };
  };

  const handleSubmit = async () => {
    if (!instruction.trim()) return;
    
    const currentInstruction = instruction.trim();
    
    // Add user message to chat history
    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      type: 'user',
      content: currentInstruction,
      timestamp: new Date()
    };
    
    setChatHistory(prev => [...prev, userMessage]);
    setInstruction('');
    setIsLoading(true);
    setResponse('');
    setHasUsedInstructions(true);

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sourceCode: pendingCode || sourceCode, // Use pending code if available
          instruction: currentInstruction,
          chatHistory: chatHistory.slice(-10), // Send last 10 messages for context
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to generate response');
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data === '[DONE]') {
                setIsLoading(false);
                
                // Parse the complete response
                const { code, explanation } = parseResponse(fullResponse);
                if (code) {
                  setPendingCode(code);
                }
                if (explanation) {
                  // Add assistant message to chat history
                  const assistantMessage: ChatMessage = {
                    id: (Date.now() + 1).toString(),
                    type: 'assistant',
                    content: explanation,
                    timestamp: new Date()
                  };
                  setChatHistory(prev => [...prev, assistantMessage]);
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
      console.error('Error:', error);
      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: 'Error: Failed to generate response',
        timestamp: new Date()
      };
      setChatHistory(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptCode = () => {
    if (pendingCode) {
      setSourceCode(pendingCode);
      setPendingCode(null);
    }
  };

  const handleUndoCode = () => {
    setPendingCode(null);
  };

  const handleNewChat = () => {
    // Auto-accept any pending changes before starting new chat
    if (pendingCode) {
      setSourceCode(pendingCode);
    }
    setChatHistory([]);
    setPendingCode(null);
    setResponse('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="h-screen w-screen flex">
      <div className="w-3/5 h-full">
        <CodeEditor 
          language="javascript"
          height="100vh"
          theme="dark"
          onChange={(value) => setSourceCode(value || '')}
          value={sourceCode}
          pendingCode={pendingCode}
          showDiff={!!pendingCode}
        />
      </div>
      
      <div className="w-2/5 h-full bg-[#1e1e1e] border-l border-[#3e3e3e] flex flex-col">
        {/* Chat History */}
        <div ref={chatContainerRef} className="flex-1 p-4 overflow-y-auto">
          {/* New Chat Button - Show when 10 messages reached */}
          {chatHistory.length >= 10 && (
            <div className="mb-4 p-3 bg-[#252526] rounded-lg border border-orange-600">
              <div className="text-orange-400 text-sm font-medium mb-2">
                Chat limit reached
              </div>
              <div className="text-[#cccccc] text-sm mb-3">
                For better code writing, start a new chat. Your current code will remain unchanged.
              </div>
              <button
                onClick={handleNewChat}
                className="px-3 py-1 text-xs bg-orange-600 text-white rounded hover:bg-orange-700 transition-colors"
              >
                Start New Chat
              </button>
            </div>
          )}
          
          {chatHistory.length === 0 ? (
            <div className="text-[#6a6a6a] text-sm">
              Enter instructions below to get AI-powered code modifications and explanations.
            </div>
          ) : (
            <div className="space-y-4">
              {chatHistory.map((message) => (
                <div key={message.id} className="flex flex-col">
                  {message.type === 'user' ? (
                    <div className="mb-2">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                        <span className="text-xs text-[#cccccc] font-medium">You</span>
                        <span className="text-xs text-[#6a6a6a]">
                          {message.timestamp.toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="bg-[#252526] rounded-lg border border-[#3e3e3e] p-3">
                        <div className="text-[#cccccc] text-sm">
                          {message.content}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mb-2">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                        <span className="text-xs text-[#cccccc] font-medium">Baby Cursor</span>
                        <span className="text-xs text-[#6a6a6a]">
                          {message.timestamp.toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="bg-[#1a1a1a] rounded-lg border border-[#3e3e3e] p-3">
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
                    <span className="text-xs text-[#cccccc] font-medium">Baby Cursor</span>
                    <span className="text-xs text-[#6a6a6a]">Generating...</span>
                  </div>
                  {response && (
                    <div className="bg-[#1a1a1a] rounded-lg border border-[#3e3e3e] p-3">
                      <div className="text-[#cccccc] text-sm whitespace-pre-wrap opacity-70">
                        {response}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        
        {/* Instructions Input - Moved to bottom */}
        <div className="flex-shrink-0 p-4 border-t border-[#3e3e3e]">
          <div className="bg-[#252526] rounded-lg border border-[#3e3e3e] p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <span className="text-sm text-[#cccccc] font-medium">Instructions</span>
              </div>
              
              {/* Accept/Reject buttons - Show when there's pending code */}
              {pendingCode && (
                <div className="flex items-center gap-2">
                  <button 
                    onClick={handleAcceptCode}
                    className="px-2 py-1 text-xs bg-[#3e3e3e] text-[#cccccc] rounded hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-green-700 hover:border-green-600"
                  >
                    <span className="text-green-500">✓</span>
                    Accept
                  </button>
                  <button 
                    onClick={handleUndoCode}
                    className="px-2 py-1 text-xs bg-[#3e3e3e] text-[#cccccc] rounded hover:bg-[#4e4e4e] transition-colors flex items-center gap-1 border border-red-700 hover:border-red-600"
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
              className="w-full h-24 bg-transparent text-[#cccccc] text-sm resize-none border-none outline-none placeholder-[#6a6a6a]"
              placeholder="Ask Cursor to edit your code..."
              disabled={isLoading}
            />
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#3e3e3e]">
              <div className="flex items-center gap-2">
                <button 
                  onClick={handleSubmit}
                  disabled={!instruction.trim() || isLoading}
                  className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:bg-blue-400 disabled:cursor-not-allowed"
                >
                  {isLoading ? 'Generating...' : 'Apply'}
                </button>
                <button 
                  onClick={() => {
                    setInstruction('');
                    setResponse('');
                  }}
                  className="px-3 py-1 text-xs bg-[#3e3e3e] text-[#cccccc] rounded hover:bg-[#4e4e4e] transition-colors"
                >
                  Cancel
                </button>
              </div>
              <div className="text-xs text-[#6a6a6a]">
                ⌘↵ to apply
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
