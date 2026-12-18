import { NavigationError } from '@angular/router';

const GUARD_KEY = 'chunk-reload-at';
const STALE_CHUNK =
  /dynamically imported module|Importing a module script failed|Loading chunk .* failed/i;

/** True when an error means a lazily loaded file from an older deploy no longer exists. */
export function isStaleChunkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return STALE_CHUNK.test(message);
}

/**
 * After a new deploy, a tab that was already open can still point at the old files, and opening a
 * page then fails and leaves a blank screen. Reload once onto the page the user wanted, which
 * fetches the new files. The timestamp guard stops a reload loop if the files really are missing.
 */
export function reloadOnStaleChunk(event: NavigationError): void {
  if (!isStaleChunkError(event.error)) return;
  const last = Number(sessionStorage.getItem(GUARD_KEY) ?? 0);
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem(GUARD_KEY, String(Date.now()));
  location.assign(event.url);
}
