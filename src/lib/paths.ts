// crewmap — path helpers.
//
// All path manipulation flows through here. Components NEVER do `__dirname`
// math or raw string splits on file paths.

/** Return the file name portion of a path (cross-platform separators). */
export function basename(p: string): string {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/');
  const last = norm.lastIndexOf('/');
  return last === -1 ? norm : norm.substring(last + 1);
}

/** Return the directory portion of a path. */
export function dirname(p: string): string {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/');
  const last = norm.lastIndexOf('/');
  return last === -1 ? '' : norm.substring(0, last);
}

/** Strip a prefix from a path and return the remaining suffix. */
export function relativeTo(root: string, p: string): string {
  const rNorm = root.replace(/\\/g, '/').replace(/\/$/, '');
  const pNorm = p.replace(/\\/g, '/');
  if (pNorm.startsWith(rNorm + '/')) {
    return pNorm.substring(rNorm.length + 1);
  }
  if (pNorm === rNorm) return '';
  return pNorm;
}

/** Return the file extension (without the dot), lowercase. */
export function extname(p: string): string {
  const bn = basename(p);
  const dot = bn.lastIndexOf('.');
  if (dot <= 0) return '';
  return bn.substring(dot + 1).toLowerCase();
}
