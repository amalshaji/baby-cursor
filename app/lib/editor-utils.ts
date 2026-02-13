import type { File } from "@/app/types";
import { getDiffCountsFromContents } from "./diff-ops";

export function extractMentionedFiles(instruction: string, allFiles: File[]): File[] {
    if (!instruction) return [];
    const candidates = new Set<string>();
    const filePattern = /[A-Za-z0-9_./-]+\.(?:tsx|ts|jsx|js|css|scss|sass|html|json|md|mjs|cjs|svg|yaml|yml|toml|env)/g;
    let match: RegExpExecArray | null;
    while ((match = filePattern.exec(instruction)) !== null) {
        candidates.add(match[0]);
    }
    const found: File[] = [];
    const seenIds = new Set<string>();
    for (const cand of candidates) {
        const byPath = allFiles.find((f) => f.path.endsWith(cand));
        const byName = allFiles.find((f) => f.name === cand);
        const file = byPath || byName;
        if (file && !seenIds.has(file.id)) {
            seenIds.add(file.id);
            found.push(file);
        }
    }
    return found;
}

export function calculateDiffCounts(
    oldContent: string,
    newContent: string,
    fileName = "file.ts"
): { added: number; removed: number } {
    try {
        return getDiffCountsFromContents({
            fileName,
            oldContent,
            newContent,
        });
    } catch {
        // Fallback for any parsing edge case.
        const oldLines = oldContent.split('\n');
        const newLines = newContent.split('\n');
        const oldSet = new Set(oldLines);
        const newSet = new Set(newLines);

        let added = 0;
        let removed = 0;

        for (const line of newLines) {
            if (!oldSet.has(line)) added++;
        }

        for (const line of oldLines) {
            if (!newSet.has(line)) removed++;
        }

        return { added, removed };
    }
}

export function getLanguageFromFileName(fileName: string): string {
    const ext = fileName.split(".").pop()?.toLowerCase();
    switch (ext) {
        case "js":
            return "javascript";
        case "ts":
            return "typescript";
        case "tsx":
            return "typescript"; // Monaco will treat TSX based on JSX compiler option
        case "jsx":
            return "javascript"; // Monaco will treat JSX based on JSX compiler option
        case "py":
            return "python";
        case "css":
            return "css";
        case "html":
            return "html";
        case "json":
            return "json";
        case "md":
            return "markdown";
        default:
            return "plaintext";
    }
}

