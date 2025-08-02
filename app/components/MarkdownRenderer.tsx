"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownRendererProps {
  content: string;
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  return (
    <div className="prose prose-slate dark:prose-invert prose-sm max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-lg font-bold text-gray-900 dark:text-[#cccccc] mb-3 mt-4 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-semibold text-gray-900 dark:text-[#cccccc] mb-2 mt-3 first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-semibold text-gray-900 dark:text-[#cccccc] mb-2 mt-3 first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="text-gray-700 dark:text-[#cccccc] text-sm mb-3 leading-relaxed">
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc list-outside ml-4 text-gray-700 dark:text-[#cccccc] text-sm mb-3 space-y-1">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-outside ml-4 text-gray-700 dark:text-[#cccccc] text-sm mb-3 space-y-1">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="text-gray-700 dark:text-[#cccccc] text-sm leading-relaxed">
              {children}
            </li>
          ),
          code: ({ children, className }) => {
            const isInline = !className;
            if (isInline) {
              return (
                <code className="bg-gray-200 dark:bg-[#3e3e3e] text-gray-800 dark:text-[#d4d4d4] px-1 py-0.5 rounded text-xs font-mono">
                  {children}
                </code>
              );
            }
            return (
              <pre className="bg-gray-100 dark:bg-[#252526] border border-gray-300 dark:border-[#3e3e3e] rounded p-3 mb-3 overflow-x-auto">
                <code className="text-gray-800 dark:text-[#d4d4d4] text-xs font-mono">
                  {children}
                </code>
              </pre>
            );
          },
          pre: ({ children }) => (
            <pre className="bg-gray-100 dark:bg-[#252526] border border-gray-300 dark:border-[#3e3e3e] rounded p-3 mb-3 overflow-x-auto">
              {children}
            </pre>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-gray-900 dark:text-[#ffffff]">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-gray-700 dark:text-[#cccccc]">{children}</em>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-blue-500 pl-4 py-2 mb-3 bg-gray-100 dark:bg-[#252526] rounded-r">
              <div className="text-gray-700 dark:text-[#cccccc] text-sm">{children}</div>
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto mb-3">
              <table className="min-w-full border border-gray-300 dark:border-[#3e3e3e] rounded-lg">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-gray-200 dark:bg-[#2d2d30] border-b border-gray-300 dark:border-[#3e3e3e]">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="bg-gray-50 dark:bg-[#252526]">
              {children}
            </tbody>
          ),
          tr: ({ children }) => (
            <tr className="border-b border-gray-200 dark:border-[#3e3e3e] last:border-b-0">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 text-left text-xs font-semibold text-gray-900 dark:text-[#ffffff] border-r border-gray-300 dark:border-[#3e3e3e] last:border-r-0">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 text-xs text-gray-700 dark:text-[#cccccc] border-r border-gray-300 dark:border-[#3e3e3e] last:border-r-0">
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
