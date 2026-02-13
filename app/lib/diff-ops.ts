import {
  diffAcceptRejectHunk,
  parseDiffFromFile,
  type FileDiffMetadata,
} from "@pierre/diffs";

export type HunkAction = "accept" | "reject";

function hasChangeInHunk(hunk: FileDiffMetadata["hunks"][number]): boolean {
  return hunk.hunkContent.some((block) => {
    if (block.type !== "change") return false;
    return block.additions.length > 0 || block.deletions.length > 0;
  });
}

function linesToContent(lines: string[] | undefined, fallback: string): string {
  if (!lines) return fallback;
  return lines.join("\n");
}

export function buildFileDiffFromContents(params: {
  fileName: string;
  baseContent: string;
  pendingContent: string;
}): FileDiffMetadata {
  const { fileName, baseContent, pendingContent } = params;
  return parseDiffFromFile(
    { name: fileName, contents: baseContent },
    { name: fileName, contents: pendingContent }
  );
}

export function getDiffCountsFromMetadata(diff: FileDiffMetadata): {
  added: number;
  removed: number;
} {
  let added = 0;
  let removed = 0;

  for (const hunk of diff.hunks) {
    for (const block of hunk.hunkContent) {
      if (block.type !== "change") continue;
      added += block.additions.length;
      removed += block.deletions.length;
    }
  }

  return { added, removed };
}

export function getDiffCountsFromContents(params: {
  fileName: string;
  oldContent: string;
  newContent: string;
}): { added: number; removed: number } {
  const diff = buildFileDiffFromContents({
    fileName: params.fileName,
    baseContent: params.oldContent,
    pendingContent: params.newContent,
  });
  return getDiffCountsFromMetadata(diff);
}

export function applyHunkAction(params: {
  fileName: string;
  baseContent: string;
  pendingContent: string;
  hunkIndex: number;
  action: HunkAction;
}): {
  nextBaseContent: string;
  nextPendingContent: string;
  nextDiff: FileDiffMetadata;
  hasChanges: boolean;
  remainingHunks: number;
} {
  const currentDiff = buildFileDiffFromContents({
    fileName: params.fileName,
    baseContent: params.baseContent,
    pendingContent: params.pendingContent,
  });

  if (params.hunkIndex < 0 || params.hunkIndex >= currentDiff.hunks.length) {
    throw new Error(`Invalid hunk index: ${params.hunkIndex}`);
  }

  const resolved = diffAcceptRejectHunk(
    currentDiff,
    params.hunkIndex,
    params.action
  );

  const nextBaseContent = linesToContent(resolved.oldLines, params.baseContent);
  const nextPendingContent = linesToContent(
    resolved.newLines,
    params.pendingContent
  );

  const nextDiff = buildFileDiffFromContents({
    fileName: params.fileName,
    baseContent: nextBaseContent,
    pendingContent: nextPendingContent,
  });
  const remainingHunks = nextDiff.hunks.filter(hasChangeInHunk).length;

  return {
    nextBaseContent,
    nextPendingContent,
    nextDiff,
    hasChanges: nextBaseContent !== nextPendingContent,
    remainingHunks,
  };
}
