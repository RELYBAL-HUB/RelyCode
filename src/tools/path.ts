import path from 'node:path';

/** Resolve a user/model supplied path and refuse to escape the workspace. */
export function resolveWithinCwd(cwd: string, filePath: string): string {
  const root = path.resolve(cwd);
  const resolved = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(root, filePath);
  const relative = path.relative(root, resolved);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Path is outside the workspace: ${filePath}`);
  }
  return resolved;
}

/** POSIX-style display path, stable across Windows and Unix. */
export function displayPath(cwd: string, absolutePath: string): string {
  const relative = path.relative(path.resolve(cwd), path.resolve(absolutePath));
  return (relative || path.basename(absolutePath)).split(path.sep).join('/');
}
