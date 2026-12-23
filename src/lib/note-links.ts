/** A notification link that opens one thing (a query, an item, a trainee), not a list or a dashboard. */
const SPECIFIC = /\/([0-9a-f]{8}-[0-9a-f-]{27}|retraining|day\/\d+)$/i;

/**
 * True when being on `pathname` means the person has seen what the notification points at, so it
 * can be marked read. Links to lists and dashboards never count: opening those says nothing about
 * one notification.
 */
export function seenOnPage(href: string | null, pathname: string): boolean {
  const path = href?.split(/[?#]/)[0];
  return !!path && path === pathname && SPECIFIC.test(path);
}
