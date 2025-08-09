import type { FileUpdate, SuggestedCommand } from "@/app/types";

export function parseResponse(fullResponse: string): {
    type: string;
    code: string;
    explanation: string;
    commands: SuggestedCommand[];
    files: FileUpdate[];
} {
    const typeMatch = fullResponse.match(/## TYPE\s*([\s\S]*?)(?=\n##|$)/);
    const codeMatch = fullResponse.match(/## CODE\s*```[\s\S]*?\n([\s\S]*?)```/);
    const filesMatch = fullResponse.match(/## FILES\s*```(?:json)?\s*([\s\S]*?)\s*```/i);
    const explanationMatch = fullResponse.match(/## EXPLANATION\s*([\s\S]*?)(?=\n##|$)/);
    const commandsMatch = fullResponse.match(/## COMMANDS\s*```(?:json)?\s*([\s\S]*?)\s*```/i);

    const type = typeMatch ? typeMatch[1].trim() : "explanation";
    const code = codeMatch ? codeMatch[1].trim() : "";

    let filesUpdates: FileUpdate[] = [];
    if (filesMatch) {
        try {
            const parsedFiles = JSON.parse(filesMatch[1]);
            const arr = Array.isArray(parsedFiles)
                ? parsedFiles
                : Array.isArray(parsedFiles?.files)
                    ? parsedFiles.files
                    : [];
            filesUpdates = arr
                .filter((f: { path?: unknown; content?: unknown }) => f && typeof f.path === 'string' && typeof f.content === 'string')
                .map((f: { path: string; content: string }) => ({ path: f.path, content: f.content }));
        } catch {
            // ignore
        }
    }

    const explanation = explanationMatch ? explanationMatch[1].trim() : "";
    let commands: SuggestedCommand[] = [];
    if (commandsMatch) {
        try {
            const parsed = JSON.parse(commandsMatch[1]);
            if (Array.isArray(parsed)) {
                commands = parsed
                    .filter((c) => c && typeof c.command === 'string')
                    .map((c) => ({
                        label: typeof c.label === 'string' ? c.label : c.command,
                        command: c.command,
                    }));
            }
        } catch {
            // ignore
        }
    }

    return { type, code, explanation, commands, files: filesUpdates };
}


