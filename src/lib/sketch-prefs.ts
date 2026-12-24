/**
 * Trainers and admins can turn Sketch off, or hide the dashboard strip for a day. Both are kept in
 * a cookie on their browser, like the cards / list choice, with their id in the name so two people
 * sharing a computer don't share the choice.
 */
export const offCookie = (userId: string) => `sketch-off-${userId.slice(0, 8)}`;
export const hiddenCookie = (userId: string) => `sketch-hidden-${userId.slice(0, 8)}`;
