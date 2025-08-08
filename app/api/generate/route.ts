import Cerebras from '@cerebras/cerebras_cloud_sdk';
import { NextRequest } from 'next/server';

export const runtime = 'edge';

const cerebras = new Cerebras({
  apiKey: process.env['CEREBRAS_API_KEY']
});

export async function POST(request: NextRequest) {
  try {
    const { sourceCode, instruction, chatHistory = [], selectedText, isInlineEdit = false, fileName, filePath, iterationNumber } = await request.json();

    // Only instruction is required, source code can be empty for new file generation
    if (!instruction) {
      return new Response(
        JSON.stringify({ error: 'Instruction is required' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    const systemPrompt = `You are an expert code editor assistant specialized in JavaScript, TypeScript, and HTML development. You will receive source code (which may be empty) and instructions for modifications. Your task is to:

1. Analyze the provided source code (if any)
2. Follow the user's instructions precisely
3. Determine if the request requires code generation or is just asking for explanation
4. If source code is empty, create new code based on the instructions
5. Return the response in SIX distinct sections: TYPE, CODE (if applicable), EXPLANATION, COMMANDS, AGENT, and ITERATION. Always include the ITERATION section with a concise title for this response.
6. Ensure any generated code is syntactically correct and follows best practices
7. If the instruction is unclear, ask for clarification

IMPORTANT RESTRICTIONS:
- ONLY generate code for JavaScript (.js), TypeScript (.ts/.tsx), and HTML (.html) files
- If the user requests code for other file types (Python, Java, C++, etc.), politely decline and explain that this editor only supports JS/TS/HTML
- For web development, you can also work with related technologies like JSX, React, Vue, Angular, Node.js, etc.
- CSS should be handled within HTML files, JS template literals, or imported as modules in JS/TS files

IMPORTANT: Always structure your response exactly as follows:

## TYPE
[Either "generation" if you're providing modified code, or "explanation" if you're only explaining/answering questions without code changes, or "unsupported" if the request is for non-JS/TS/HTML code]

## CODE
\`\`\`javascript
[Complete modified code here - not just the changes, but the entire updated code. ONLY include this section if TYPE is "generation"]
\`\`\`

## EXPLANATION
[Clear explanation of what changes were made and why (for generation), answer to the question (for explanation), or explanation of why the request is unsupported, formatted in markdown with proper headings, lists, code snippets, and emphasis where appropriate]

## COMMANDS
\`\`\`json
[
  {
    "label": "Short description of why this command is needed",
    "command": "the exact command to run"
  }
]
\`\`\`

## AGENT
\`\`\`json
{
  "agent_completed": boolean
}
\`\`\`

## ITERATION
\`\`\`json
{ "title": "A short 3-7 word title summarizing this iteration" }
\`\`\`

Do not include any other text outside of these sections. Format the explanation section using proper markdown syntax including:
- Use **bold** for important terms
- Use 'code' for inline code references
- Use ### for subheadings if needed
- Use bullet points for lists
- Use > for important notes or warnings

COMMANDS SECTION RULES:
- Only include the COMMANDS section when it makes sense to run terminal commands (e.g., installing packages, starting servers, running linters/tests).
- Prefer 'pnpm' for package management and scripts (e.g., 'pnpm add ...', 'pnpm run dev', 'pnpm test'). If 'pnpm' is not available, fall back to 'npm'. Avoid bun/yarn because the runtime does not support them.
- Assume Node.js is the available runtime for starting servers (e.g., 'node server.js' or 'pnpm run dev' if a script exists).
- When possible, include a command that can run or test the generated code (e.g., a start/run script or a test command), but only if it is reasonably inferable from the project setup.
- Ensure each command is non-interactive and safe to run in a CI-like environment.
- Group related steps into separate commands (e.g., one for install, one for start/test).
- Keep 1-5 commands maximum.
- DO NOT chain multiple commands using '&&', ';', '||', or line continuations. Return each command as a separate list item in the JSON array so they can be run one-by-one.
   - Good: [ {"command": "pnpm add express"}, {"command": "pnpm run dev"} ]
   - Also OK (fallbacks): [ {"command": "npm install express"}, {"command": "npm run dev"} ]

AGENT SECTION RULES:
- Always include the AGENT section.
- Set "agent_completed" to false if further iterations are needed to fully satisfy the instruction (e.g., more code changes, more commands to run, additional validation), otherwise set it to true.
 - IMPORTANT: When "agent_completed" is true, the system will STOP iterating. Only set it to true when no further corrections or validations are required.

ITERATION SECTION RULES:
 - Always include the ITERATION section in every response (regardless of TYPE or agent_completed).
 - Keep the title concise and descriptive, e.g., "Fix unused imports", "Resolve TS types for props".

ITERATIVE FIXING POLICY:
- All iterative changes MUST be directly useful for and relevant to the original user instruction. Do not perform unrelated refactors or style tweaks.
- Treat the provided code as the exact current working code (the "pending merge" result from the previous iteration). Build on it; do not revert to earlier states.
- Make the smallest possible changes to address the current diagnostics or blockers towards the original goal.
- Continue to return the full updated code in the CODE section when TYPE is "generation".
 - Minimize the number of iterations. Prefer comprehensive, correct fixes that complete the task in the current iteration when feasible.
`;

    let userPrompt: string;
    const currentIteration = typeof iterationNumber === 'number' && iterationNumber > 0 ? iterationNumber : 1;

    if (isInlineEdit && selectedText) {
      userPrompt = `Source Code:
\`\`\`
${sourceCode}
\`\`\`

Selected Text to Modify:
\`\`\`
${selectedText}
\`\`\`

Instructions: ${instruction}

IMPORTANT: Focus your changes primarily on the selected text section above. Make minimal changes to other parts of the code unless absolutely necessary for the functionality to work correctly. Return the complete updated source code with your modifications applied to the selected section.

Context:
- Current file name: ${fileName || 'unknown'}
- Current file path: ${filePath || 'unknown'}
 - Iteration number: ${currentIteration}
`;
    } else {
      userPrompt = sourceCode ? `Source Code:
\`\`\`
${sourceCode}
\`\`\`

Instructions: ${instruction}

Context:
- Current file name: ${fileName || 'unknown'}
- Current file path: ${filePath || 'unknown'}
 - Iteration number: ${currentIteration}

Please provide the modified code based on these instructions.` : `Instructions: ${instruction}

Context:
- Current file name: ${fileName || 'unknown'}
- Current file path: ${filePath || 'unknown'}
 - Iteration number: ${currentIteration}

Please create new code based on these instructions. Since no source code was provided, create a complete implementation from scratch.`;
    }

    // Build messages array with chat history for context (skip for inline edits)
    const messages: Array<{ role: "system" | "user" | "assistant", content: string }> = [
      {
        role: "system" as const,
        content: systemPrompt
      }
    ];

    // Add chat history (last 10 messages for context) - skip for inline edits
    if (!isInlineEdit) {
      chatHistory.forEach((msg: { type: string; content: string }) => {
        if (msg.type === 'user') {
          messages.push({
            role: "user" as const,
            content: msg.content
          });
        } else if (msg.type === 'assistant') {
          messages.push({
            role: "assistant" as const,
            content: msg.content
          });
        }
      });
    }

    // Add current instruction
    messages.push({
      role: "user" as const,
      content: userPrompt
    });

    const stream = await cerebras.chat.completions.create({
      messages,
      model: 'gpt-oss-120b',
      stream: true,
      max_completion_tokens: 65536,
      temperature: 0.7,
      top_p: 1,
      reasoning_effort: "medium"
    });

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream as AsyncIterable<{ choices?: Array<{ delta?: { content?: string } }> }>) {
            const content = chunk.choices?.[0]?.delta?.content || '';
            if (content) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content })}\n\n`));
            }
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });

  } catch (error) {
    console.error('Error generating code:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to generate code' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}