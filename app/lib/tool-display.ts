type ToolInputObject = Record<string, unknown>;

function parseToolInput(input: unknown): unknown {
  if (typeof input !== "string") return input;
  try {
    return JSON.parse(input);
  } catch {
    return input;
  }
}

function asObject(input: unknown): ToolInputObject | null {
  if (!input || typeof input !== "object") return null;
  return input as ToolInputObject;
}

function fileNameFromPath(path: unknown): string {
  if (typeof path !== "string" || path.trim() === "") return "file";
  const trimmed = path.trim();
  return trimmed.split("/").filter(Boolean).pop() || trimmed;
}

export function getToolDisplayName(toolName: string, input: unknown): string {
  const parsedInput = parseToolInput(input);
  const inputObject = asObject(parsedInput);

  switch (toolName) {
    case "listFiles": {
      const directoryPath = inputObject?.directoryPath;
      const directoryDisplay =
        typeof directoryPath === "string" &&
        directoryPath.trim() !== "" &&
        directoryPath !== "."
          ? directoryPath
          : "current directory";
      return `Exploring ${directoryDisplay}`;
    }
    case "readFile":
      return `Reading ${fileNameFromPath(inputObject?.filePath)}`;
    case "writeFile":
      return `Editing ${fileNameFromPath(inputObject?.filePath)}`;
    case "deleteFile":
      return `Deleting ${fileNameFromPath(inputObject?.filePath)}`;
    case "runCommand": {
      const command = inputObject?.command;
      if (typeof command === "string" && command.trim() !== "") {
        const shortCommand =
          command.length > 40 ? `${command.substring(0, 40)}...` : command;
        return `Running ${shortCommand}`;
      }
      return "Running command";
    }
    default:
      return `Executing ${toolName}`;
  }
}
