"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownRendererProps {
  content: string;
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  return (
    <div className="prose prose-slate prose-sm max-w-none" style={{ color: "var(--sidebar-text)" }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-lg font-bold mb-3 mt-4 first:mt-0" style={{ color: "var(--sidebar-text)" }}>
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-semibold mb-2 mt-3 first:mt-0" style={{ color: "var(--sidebar-text)" }}>
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-semibold mb-2 mt-3 first:mt-0" style={{ color: "var(--sidebar-text)" }}>
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="text-sm mb-3 leading-relaxed" style={{ color: "var(--sidebar-text)" }}>
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc list-outside ml-4 text-sm mb-3 space-y-1" style={{ color: "var(--sidebar-text)" }}>
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-outside ml-4 text-sm mb-3 space-y-1" style={{ color: "var(--sidebar-text)" }}>
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="text-sm leading-relaxed" style={{ color: "var(--sidebar-text)" }}>
              {children}
            </li>
          ),
          code: ({ children, className }) => {
            const isInline = !className;
            if (isInline) {
              return (
                <code
                  className="px-1 py-0.5 rounded text-xs font-mono"
                  style={{ backgroundColor: "var(--sidebar-button-bg)", color: "var(--sidebar-text)" }}
                >
                  {children}
                </code>
              );
            }
            return (
              <pre
                className="rounded p-3 mb-3 overflow-x-auto border"
                style={{ backgroundColor: "var(--sidebar-message-bg)", borderColor: "var(--sidebar-border)" }}
              >
                <code className="text-xs font-mono" style={{ color: "var(--sidebar-text)" }}>
                  {children}
                </code>
              </pre>
            );
          },
          pre: ({ children }) => (
            <pre
              className="rounded p-3 mb-3 overflow-x-auto border"
              style={{ backgroundColor: "var(--sidebar-message-bg)", borderColor: "var(--sidebar-border)", color: "var(--sidebar-text)" }}
            >
              {children}
            </pre>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold" style={{ color: "var(--sidebar-text)" }}>{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic" style={{ color: "var(--sidebar-text)" }}>{children}</em>
          ),
          blockquote: ({ children }) => (
            <blockquote
              className="border-l-4 pl-4 py-2 mb-3 rounded-r"
              style={{ backgroundColor: "var(--sidebar-message-bg)", color: "var(--sidebar-text)", borderColor: "#3b82f6" }}
            >
              <div className="text-sm">{children}</div>
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              className="underline"
              style={{ color: "#2563eb" }}
              target="_blank"
              rel="noopener noreferrer"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto mb-3">
              <table className="min-w-full rounded-lg border" style={{ borderColor: "var(--sidebar-border)" }}>
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b" style={{ backgroundColor: "var(--sidebar-button-bg)", borderColor: "var(--sidebar-border)" }}>
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody style={{ backgroundColor: "var(--sidebar-message-bg)", color: "var(--sidebar-text)" }}>
              {children}
            </tbody>
          ),
          tr: ({ children }) => (
            <tr className="last:border-b-0 border-b" style={{ borderColor: "var(--sidebar-border)" }}>
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 text-left text-xs font-semibold border-r last:border-r-0" style={{ color: "var(--sidebar-text)", borderColor: "var(--sidebar-border)" }}>
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 text-xs border-r last:border-r-0" style={{ color: "var(--sidebar-text)", borderColor: "var(--sidebar-border)" }}>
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
