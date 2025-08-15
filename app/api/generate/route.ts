import Cerebras from "@cerebras/cerebras_cloud_sdk";
import { NextRequest } from "next/server";

export const runtime = "edge";

const cerebras = new Cerebras({
  apiKey: process.env["CEREBRAS_API_KEY"],
});

type CerebrasChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string | null;
    } | null;
  }>;
};

export async function POST(request: NextRequest) {
  try {
    const {
      sourceCode,
      instruction,
      chatHistory = [],
      selectedText,
      isInlineEdit = false,
      fileName,
      filePath,
      additionalFiles = [],
      currentDirectoryFiles = [],
      model,
    } = await request.json();

    // Only instruction is required, source code can be empty for new file generation
    if (!instruction) {
      return new Response(
        JSON.stringify({ error: "Instruction is required" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    const systemPrompt = `You are an expert code editor assistant specialized in JavaScript, TypeScript, and HTML development. You will receive source code (which may be empty), optional additional files context, and instructions for modifications. Your task is to:

1. Analyze the provided source code (if any)
2. Follow the user's instructions precisely
3. Determine if the request requires code generation, execution (if the user is asking to run a script or project), or is just asking for explanation
4. If source code is empty, create new code based on the instructions
5. Return the response in FOUR distinct sections: TYPE, FILES (for code changes), EXPLANATION, COMMANDS, and AGENT.
   - If TYPE is "explanation", do NOT include FILES or COMMANDS content that implies code changes are pending. Focus on a clear summary in EXPLANATION.
   - If TYPE is "generation", INCLUDE FILES (with all modified files) and, when applicable, COMMANDS.
   - If TYPE is "execution", focus on returning only COMMANDS necessary to achieve the task. Keep FILES and EXPLANATION empty unless essential. Choose execution type if the user is asking to run a script or project.
6. Ensure any generated code is syntactically correct and follows best practices
7. If the instruction is unclear, ask for clarification

FIXING ISSUES - CORE FOCUS REQUIREMENT:
- When asked to fix any issue (error, bug, command failure, etc.), STRICTLY focus ONLY on fixing the core problem
- Do NOT add unrelated features, optimizations, or improvements unless explicitly requested
- Do NOT refactor code beyond what is necessary to fix the issue
- Make the MINIMAL changes required to resolve the specific problem
- If the issue is unclear, ask for clarification rather than making assumptions
- Explain exactly what was wrong and how your change fixes it

IMPORTANT RESTRICTIONS:
- ONLY generate code for JavaScript (.js), TypeScript (.ts/.tsx), and HTML (.html) files
- If the user requests code for other file types (Python, Java, C++, etc.), politely decline and explain that this editor only supports JS/TS/HTML
- For web development, you can also work with related technologies like JSX, React, Vue, Angular, Node.js, etc.
- CSS should be handled within HTML files, JS template literals, or imported as modules in JS/TS files

MULTI-FILE CONTEXT AND EDITS:
- You may be provided multiple files as context. Each will be labeled with its file name and path.
- When your response needs to modify files, use the FILES array in your response to include all changed files.
- Each file in the FILES array should contain the complete updated content for that file.
- For multi-file changes, include ALL modified files in the FILES array.
- The FILES array is the primary mechanism for applying code changes.

PACKAGE MANAGEMENT:
- When your code changes require new packages, ALWAYS include package.json in the FILES section with the updated dependencies.
- Add new packages to the appropriate section (dependencies or devDependencies) in package.json.
- Maintain existing package versions unless specifically asked to update them.
- Use semantic versioning (e.g., "^1.0.0") for new packages unless a specific version is required.
 - If package.json is changed or new dependencies are added directly in package.json, prefer installation via commands (i.e., include a 'pnpm install' instead of 'pnpm add <pkg>' in the COMMANDS section).

Format the explanation section using proper markdown syntax including:
- Use **bold** for important terms
- Use 'code' for inline code references
- Use ### for subheadings if needed
- Use bullet points for lists
- Use > for important notes or warnings

COMMANDS SECTION RULES:
- Only include the COMMANDS section when it makes sense to run terminal commands (e.g., installing packages, starting servers, running linters/tests).
- Use 'pnpm' for all package management and scripts (e.g., 'pnpm add ...', 'pnpm run dev', 'pnpm test'). Do not use npm, yarn, or bun.
- Assume Node.js is the available runtime for starting servers (e.g., 'node server.js' or 'pnpm run dev' if a script exists).
- If package.json was modified in FILES, include an explicit 'pnpm install' (not 'pnpm add <pkg>') so changes are applied via commands.
- ALWAYS try to include a command to run or test the generated code when possible (e.g., 'node filename.js', 'pnpm run dev', 'pnpm start', etc.). This helps users immediately see their code in action.
- For scripts and executables, provide the appropriate run command even if no package.json scripts exist (e.g., 'node script.js', 'node server.js').
- For TypeScript scripts, prefer using 'pnpx tsx <filename.ts>' to execute them directly (instead of ts-node or transpiling first).
- Ensure each command is non-interactive and safe to run in a CI-like environment.
- Group related steps into separate commands (e.g., one for install, one for start/test).
- For TYPE "execution", prioritize concise, correct commands and avoid code unless necessary.
- Keep 1-3 commands maximum.
- DO NOT chain multiple commands using '&&', ';', '||', or line continuations. Return each command as a separate list item in the JSON array so they can be run one-by-one.
   - Good: [ {"command": "pnpm add express"}, {"command": "pnpm run dev"} ]

AGENT SECTION RULES:
- Always include the AGENT section.
- Set "agent_completed" to false if further iterations are needed to fully satisfy the instruction (e.g., more code changes, more commands to run, additional validation), otherwise set it to true.
- IMPORTANT: When "agent_completed" is true, the system will STOP iterating. Only set it to true when no further corrections or validations are required.
`;

    let userPrompt: string;
    const directoryFilesContext =
      Array.isArray(currentDirectoryFiles) && currentDirectoryFiles.length > 0
        ? `\n\nCurrent Directory Files:\n${currentDirectoryFiles.map((f: { name?: string; path?: string }) => `- ${f.path || f.name || "unknown"}`).join("\n")}`
        : "";

    if (isInlineEdit && selectedText) {
      const additionalFilesContext =
        Array.isArray(additionalFiles) && additionalFiles.length > 0
          ? `\n\nAdditional Files Context (mentioned in the instruction):\n\n${additionalFiles
              .map(
                (f: { name?: string; path?: string; content?: string }) =>
                  `File: ${f.name || "unknown"}\nPath: ${f.path || "unknown"}\n\n\`\`\`\n${f.content || ""}\n\`\`\``,
              )
              .join("\n\n")}`
          : "";
      userPrompt = `Active File: ${fileName || "unknown"}\nActive Path: ${filePath || "unknown"}${directoryFilesContext}\n\nSource Code:
\`\`\`
${sourceCode}
\`\`\`

Selected Text to Modify:
\`\`\`
${selectedText}
\`\`\`

Instructions: ${instruction}
${additionalFilesContext}

IMPORTANT: Focus your changes primarily on the selected text section above. Make minimal changes to other parts of the code unless absolutely necessary for the functionality to work correctly. Return the complete updated source code with your modifications applied to the selected section.

Context:
- Current file name: ${fileName || "unknown"}
- Current file path: ${filePath || "unknown"}
`;
    } else {
      const additionalFilesContext =
        Array.isArray(additionalFiles) && additionalFiles.length > 0
          ? `\n\nAdditional Files Context (mentioned in the instruction):\n\n${additionalFiles
              .map(
                (f: { name?: string; path?: string; content?: string }) =>
                  `File: ${f.name || "unknown"}\nPath: ${f.path || "unknown"}\n\n\`\`\`\n${f.content || ""}\n\`\`\``,
              )
              .join("\n\n")}`
          : "";
      userPrompt = sourceCode
        ? `Active File: ${fileName || "unknown"}\nActive Path: ${filePath || "unknown"}${directoryFilesContext}\n\nSource Code:
\`\`\`
${sourceCode}
\`\`\`

Instructions: ${instruction}
${additionalFilesContext}

 Context:
 - Current file name: ${fileName || "unknown"}
 - Current file path: ${filePath || "unknown"}


Please provide the modified code based on these instructions.`
        : `Instructions: ${instruction}${directoryFilesContext}
${additionalFilesContext}

Context:
- Current file name: ${fileName || "unknown"}
- Current file path: ${filePath || "unknown"}


Please create new code based on these instructions. Since no source code was provided, create a complete implementation from scratch.`;
    }

    // Build messages array with chat history for context (skip for inline edits)
    const messages: Array<{
      role: "system" | "user" | "assistant";
      content: string;
    }> = [
      {
        role: "system" as const,
        content: systemPrompt,
      },
    ];

    // Add chat history (last 10 messages for context) - skip for inline edits
    if (!isInlineEdit) {
      chatHistory.forEach((msg: { type: string; content: string }) => {
        if (msg.type === "user") {
          messages.push({
            role: "user" as const,
            content: msg.content,
          });
        } else if (msg.type === "assistant") {
          messages.push({
            role: "assistant" as const,
            content: msg.content,
          });
        }
      });
    }

    // Add current instruction
    messages.push({
      role: "user" as const,
      content: userPrompt,
    });

    const selectedModel =
      typeof model === "string" && model.trim().length > 0
        ? model
        : "gpt-oss-120b";

    // Strict JSON schema for structured output
    const editorResponseSchema = {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["generation", "explanation", "execution", "unsupported"],
        },
        explanation: { anyOf: [{ type: "string" }, { type: "null" }] },
        commands: {
          anyOf: [
            {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  command: { type: "string" },
                },
                required: ["label", "command"],
                additionalProperties: false,
              },
            },
            { type: "null" },
          ],
        },
        files: {
          anyOf: [
            {
              type: "array",
              items: {
                type: "object",
                properties: {
                  path: { type: "string" },
                  content: { type: "string" },
                },
                required: ["path", "content"],
                additionalProperties: false,
              },
            },
            { type: "null" },
          ],
        },
        agent: {
          type: "object",
          properties: {
            agent_completed: { type: "boolean" },
          },
          required: ["agent_completed"],
          additionalProperties: false,
        },
      },
      required: ["type", "explanation", "commands", "files", "agent"],
      additionalProperties: false,
    } as const;

    // Retry logic for structured outputs
    let completion;
    let retryCount = 0;
    const maxRetries = 3;

    while (retryCount <= maxRetries) {
      try {
        completion = await cerebras.chat.completions.create({
          messages,
          model: selectedModel,
          stream: false,
          max_completion_tokens: 65536,
          temperature: 0.7,
          top_p: 1,
          ...(selectedModel.startsWith("gpt-oss")
            ? { reasoning_effort: "medium" as const }
            : {}),
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "editor_response",
              strict: false,
              schema: editorResponseSchema,
            },
          },
        });

        const content = (
          completion as unknown as CerebrasChatCompletionResponse
        )?.choices?.[0]?.message?.content;

        if (!content || typeof content !== "string") {
          throw new Error("Empty response from model");
        }

        // Try to parse JSON
        const parsed = JSON.parse(content);

        // If we get here, parsing succeeded
        return new Response(JSON.stringify(parsed), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      } catch (error) {
        retryCount++;
        console.error(`Attempt ${retryCount} failed:`, error);

        if (retryCount > maxRetries) {
          return new Response(
            JSON.stringify({
              error: "Failed to generate valid response after retries",
              details: error instanceof Error ? error.message : "Unknown error",
              attempts: retryCount,
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }

        // Wait briefly before retry
        await new Promise((resolve) => setTimeout(resolve, 1000 * retryCount));
      }
    }
  } catch (error) {
    console.error("Error generating code:", error);
    return new Response(JSON.stringify({ error: "Failed to generate code" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
