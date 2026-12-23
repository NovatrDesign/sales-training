/**
 * A page opened before a new version went live still points at the old version's server actions and
 * files, so the next click fails. These helpers recognise that case, so people are told to refresh
 * instead of seeing a crash.
 */
export const STALE_PAGE_EVENT = "novatr:stale-page";

const STALE_NAMES = new Set(["UnrecognizedActionError", "ChunkLoadError"]);
const STALE_MESSAGE = /failed[- ]to[- ]find[- ]server[- ]action|server action .* was not found on the server|loading (css )?chunk .* failed|failed to fetch dynamically imported module/i;

export function isStalePageError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  return (typeof name === "string" && STALE_NAMES.has(name)) || (typeof message === "string" && STALE_MESSAGE.test(message));
}

/** Shows the "portal was updated" notice when that's what went wrong. Returns whether it was. */
export function noticeStalePage(error: unknown): boolean {
  if (!isStalePageError(error)) return false;
  window.dispatchEvent(new Event(STALE_PAGE_EVENT));
  return true;
}
