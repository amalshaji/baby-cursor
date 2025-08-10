export const IGNORED_DIRECTORY_PREFIX = '.';

// Ephemeral or build output directories we should never persist to DB
const WELL_KNOWN_IGNORED_DIRS = new Set([
  'node_modules',
  'build',
  'dist',
  '.next',
  '.turbo',
  '.git',
  'out',
  '.cache',
  'coverage',
  '.vercel',
  '.svelte-kit',
  '.angular',
  '.parcel-cache',
  'tmp',
  'temp',
]);

const IGNORED_FILE_NAMES = new Set(['.DS_Store']);

/**
 * Returns true if this path should be ignored for DB and sync operations.
 * Rules:
 * - Any directory segment that starts with a dot is ignored (e.g., .git, .next, .vscode)
 * - Any well-known ignored directory (e.g., node_modules, dist, build)
 * - Specific ignored files, like .DS_Store
 * - Dotfiles like .env are allowed (not ignored) unless caller chooses to filter them
 */
export function isIgnoredPath(fullPath: string): boolean {
  // Normalize and split
  const normalized = fullPath.replace(/^\/+/g, '');
  const segments = normalized.split('/').filter(Boolean);

  if (segments.length === 0) return false;

  // If any segment matches well-known ignored dirs, ignore (even if it's the last segment)
  for (const segment of segments) {
    if (WELL_KNOWN_IGNORED_DIRS.has(segment)) return true;
  }

  // Dot-directories: ignore only when they are folder segments (exclude the final leaf to allow dotfiles like .env)
  for (let i = 0; i < Math.max(0, segments.length - 1); i += 1) {
    const segment = segments[i];
    if (segment.startsWith(IGNORED_DIRECTORY_PREFIX)) return true;
  }

  const last = segments[segments.length - 1];
  if (IGNORED_FILE_NAMES.has(last)) return true;

  return false;
}

export function filterOutIgnoredPaths<T extends { path: string }>(items: T[]): T[] {
  return items.filter((item) => !isIgnoredPath(item.path));
}


