/**
 * Organisation-wide settings (admin Settings, Figma 1244:10147). Every one changes how the app
 * behaves; options that the app can't act on (auto-removing leavers, ratings privacy…) aren't here.
 * The validation schema lives in src/server/org-settings.ts so forms don't ship zod.
 */
export const ESCALATE_OPTIONS = [24, 48, 72, 0] as const; // hours; 0 = never
export const SESSION_OPTIONS = [1, 7, 14, 30] as const; // days; Auth.js cookies last 30 days at most

export type OrgSettings = {
  /** unanswered queries also show in the admin queue after this many hours (0 = never) */
  escalateAfterHours: (typeof ESCALATE_OPTIONS)[number];
  /** work email and password sign-in; Google sign-in is always on when configured */
  passwordSignIn: boolean;
  /** "keep me signed in" sessions end after this many days */
  sessionDays: (typeof SESSION_OPTIONS)[number];
  /** the resource library shows in the menus; turning it off keeps what's in it */
  resourceLibrary: boolean;
};

export const ORG_DEFAULTS: OrgSettings = { escalateAfterHours: 48, passwordSignIn: true, sessionDays: 30, resourceLibrary: false };

export const escalateLabel = (h: number) => (h ? `${h} hours` : "Never");
export const sessionLabel = (d: number) => (d === 1 ? "1 day" : `${d} days`);
