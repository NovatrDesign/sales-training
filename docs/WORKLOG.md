# Work log

A step-by-step record of every working session on this repository, so work can be handed
back to the other account at the end of the month without losing context.

- **Period**: 21 Dec 2026 to 21 Jan 2027 (one month on this account, then back to the other).
- **Branch**: `claude/nifty-ptolemy-dbatzl`. `main` is not pushed to directly.
- **Push schedule**: a check-in at 12:00 IST (mid-day) and 19:00 IST every day. Each one
  commits any finished work with a log entry here and pushes the branch. If nothing changed,
  nothing is pushed (no empty commits), and the check-in is noted in the next real entry.
- **Each entry** says what was done, which files changed, the commands run and their results,
  and anything left open.

---

## 2026-12-21: session start, sync with the latest build

**Starting point**

- Repository: `NovatrDesign/sales-training` (Novatr Learn, internal LMS, Phase 1).
- `main` and this branch both at `1dae309` "Admin dashboard: top 5 departments, link to the
  rest" (11 Dec 2026), 50 commits in all. The other remote branch,
  `claude/youthful-wright-vwtk2a`, points at the same commit, so there was nothing else to merge.

**Steps**

1. `git fetch origin`: confirmed the branch is level with `origin/main`. Working tree clean.
2. Read `README.md` in full: stack (Next.js 15, React 19, Postgres with Drizzle, Auth.js v5,
   Tailwind v4, Vitest), deploy notes (Vercel, Neon in `ap-southeast-1`, functions pinned to
   `sin1`), the Phase 1 decisions and the known gaps.
3. `npm ci` with Node 22.23.5: dependencies installed from the lockfile.
4. `npm run typecheck`: passed, no errors.
5. `npm test`: 11 test files, 45 tests, all passed.
6. `npm run build` (with placeholder `AUTH_SECRET` and `DATABASE_URL`, no database needed):
   production build succeeded; all routes compiled.

**Result**: the latest build is healthy. No code changed.

**Open**: no task given yet beyond syncing; waiting on the next request.

---

## 2026-12-21: 12:03 IST check-in

Nothing to push: the working tree was clean and the branch matched GitHub.

---

## 2026-12-21: five requests (Drive links, watched setting, feedback comments, pop-up list, Google sign-in)

**1. Google Drive link on every item type**

- New optional field "Google Drive link" in the item editor for all types
  (`src/components/staff/item-editor.tsx`). Stored as `config.driveUrl` (jsonb, so no migration).
- Validation in `saveItem` (`src/server/actions/programs.ts`): only `https://drive.google.com` and
  `https://docs.google.com` links. Helpers and tests in `src/lib/drive.ts` and `src/lib/drive.test.ts`
  (link check, file/folder/Doc/Sheet/Slides/Form detection, share link to preview URL).
- Trainee item page (`src/app/learn/item/[id]/page.tsx`) and the staff program preview
  (`src/components/staff/program-preview.tsx`): a PDF, slides or reading item without an uploaded
  file shows the Drive preview in its frame. Every other item shows a "Google Drive" card with
  "Open in Google Drive". New component `src/components/learn/items/drive-viewer.tsx`.
- A reading with a Drive link and no file no longer counts as "missing content" when publishing
  (`src/server/programs.ts`, `src/server/admin-programs.ts`).

**2. "Counts as watched at"**: no change in behaviour. It's how much of a video (50–100%, default 90%)
a trainee must watch before it's marked complete; skipping ahead doesn't count. Added that
explanation as a hint under the field in the editor.

**3. Comments at the end of the feedback form**

- `src/lib/feedback-form.ts`: `COMMENTS_QUESTION` ("Any other comments?", optional, written) and
  `traineeFormOf()`, which adds it to the end of every program's form. The id `comments` is
  reserved, so it can't be added as a question.
- Used for the trainee dashboard form (`src/app/learn/page.tsx`) and when saving answers
  (`src/server/actions/feedback.ts`). Answers are stored with the form, so results show them like
  any other written question.
- The form editor shows the fixed box at the end of the list
  (`src/components/staff/feedback-form-editor.tsx`). New test in `src/lib/feedback-form.test.ts`.

**4. Overlapping names in "Add trainees" (screenshot 2)**

- Cause: the search matches floated over the pop-up's scrolling body, so they were cut off and
  covered each other. `PeoplePicker` (`src/components/staff/batch-forms.tsx`) has a new `inline`
  option that shows the matches below the search box. The "Add trainees" pop-up uses it; the
  create-batch page keeps the floating list.

**5. Google sign-in with a Novatr email goes straight to the trainee dashboard**

- `src/auth.ts`: the first Google sign-in from a verified `@novatr.com` Workspace account with no
  account creates a trainee (name from Google or the email address, `src/lib/google-name.ts` with
  tests; photo from Google; status active). It's audited as `user.self_signup` (shown in the audit
  log, `src/server/audit-log.ts`) and added to any "Whole company" batch.
- Trainees no longer need a department or batch to sign in (Google or password). Deactivated
  people are still turned away, now with their own message on `/login/no-access`.

**Checks**

- `npm run typecheck`: passed. `npm test`: 13 files, 51 tests passed. `npm run build`: passed.
- Ran the app on a local Postgres with the sample data and checked in Chromium: the "Add trainees"
  pop-up (matches listed cleanly inside it), the item editor (new field, saving a PDF item with
  only a Drive link), the feedback form editor (comments box at the end), and the trainee item
  pages (Drive preview frame for a reading, Drive card under a video). Google previews themselves
  can't load in this sandbox (Google is blocked here), so they need a look on the deployed site.
- Not tested end to end: a real Google sign-in (needs the Google OAuth app). The code path is
  small and typechecked; please try it once on the deployed site with a new @novatr.com account.

**Open**: README updated (Decisions, Environment, Known gaps).

---

## 2026-12-21: merged to main

- At the user's request, merged [NovatrDesign/sales-training#1](https://github.com/NovatrDesign/sales-training/pull/1)
  into `main` (merge commit `33bb5d7`). Vercel deployed it to production.
- No database migration was needed (Drive links live in the item's `config`).
- Still to check on the live site: a first Google sign-in with a new @novatr.com account, and a
  shared Drive file showing inside an item.
- Stopped watching the pull request now that it's merged.

---

## 2026-12-21: no rating pop-up after every item

**Request**: "the feedback form should come at the end of whole session, not at every session".

**What was happening**: the end-of-training feedback form already shows only once, on the trainee
dashboard after the whole program is over (`feedbackDue` in `src/server/feedback.ts`). What showed
after every video, document and live session was the per-item rating window ("Rate this lecture"),
which opened by itself the moment an item was finished.

**Change**: `src/components/learn/items/rating.tsx` no longer opens the rating window when an item
is completed. The optional "Rate this lecture/session" button still appears, so ratings for trainer
profiles and reports keep coming from trainees who choose to rate. README (Ratings) updated.

**Checks**: typecheck and tests pass. In Chromium on local sample data: marking a document
complete opens no window, and the "Rate this lecture" button shows.

**Branch**: merged `origin/main` (with PR #1) into the branch first, so the branch is level with main.

---

## 2026-12-21: PR #2 merged to main

- At the user's request, merged [NovatrDesign/sales-training#2](https://github.com/NovatrDesign/sales-training/pull/2)
  (merge commit `d041661`). Vercel deployed it to production. The rating window no longer opens
  by itself after each item; feedback is asked once, at the end of the program.

---

## 2026-12-21: trainee header chips removed, Ratings page added

**1. Trainee dashboard (screenshot 1)**: removed the "Attendance" and "Progress" chips beside the
greeting in `src/app/learn/page.tsx`. The same numbers are still on the dashboard (Overall score
card shows attendance; Program progress shows progress).

**2. "Ratings" in the sidebar, below Programs** (trainers and admins)

- New page `src/app/train/ratings/page.tsx`, data in `src/server/program-ratings.ts`.
- List: each program with batches, feedback forms sent, average overall / trainer / content
  ratings, and the average item rating with the count.
- Program view (`?program=`): the end-of-training feedback results (reuses `FeedbackCard`,
  including "Any other comments?") and every rated video, document and live session, lowest rated
  first, with tag counts and the comments (collapsed). Ratings from every version of an item are
  combined. Batch pills narrow it to one batch (`&batch=`).
- Trainers see the programs they're on; admins see every program. Anonymous throughout.
- Sidebar: `src/app/train/layout.tsx` (trainer) and `src/components/shell/admin-shell.tsx` (admin),
  star icon added in `src/components/shell/icons.ts`. `src/auth.config.ts` lets admins open
  `/train/ratings` (as with programs and batches).

**Checks**: typecheck, tests (51) and build pass. In Chromium on local sample data (with some test
ratings and feedback added to the local database only): the trainee dashboard has no chips, and the
Ratings list, program view, batch pills and comments work for a trainer and an admin. No console
errors.

---

## 2026-12-21: PR #3 merged to main

- At the user's request, merged [NovatrDesign/sales-training#3](https://github.com/NovatrDesign/sales-training/pull/3)
  (merge commit `d78407f`). Vercel deployed it to production: the Ratings page is live for
  trainers and admins, and the trainee dashboard no longer shows the Attendance and Progress chips.

---

## 2026-12-21: module shown in the review section

**Request**: "in review section also mention the module in program".

- Review queue (`/train/reviews`): each submission shows its program and module under the title,
  e.g. "Foundation Program · Module 03 · Discovery calls" (the program's own unit name is used:
  Day, Module, Week…). Data from `reviewQueue` in `src/server/reviews.ts` (new `program` and
  `module` fields).
- Review screen (`/train/reviews/[id]`): the program and module lead the line under the title, for
  assignments and short answers (`itemPlace` in `src/server/reviews.ts`).
- Review queue export (CSV): new Program and Module columns.
- Trainer dashboard, "Waiting for review" card: the module (e.g. "Module 03") after the title
  (`src/server/staff.ts`, `src/app/train/page.tsx`).
- Shared label helper `moduleLabel` in `src/lib/units.ts`, with a test.

**Checks**: typecheck, tests and build pass. Checked in Chromium as a trainer on local sample data:
the queue, a review screen, the dashboard card and the CSV export all show the program and unit.

---

## 2026-12-21: PR #4 merged to main

- At the user's request, merged [NovatrDesign/sales-training#4](https://github.com/NovatrDesign/sales-training/pull/4)
  (merge commit `d2be698`). Vercel deployed it to production: the review section shows each
  submission's program and module.

---

## 2026-12-21: Ratings page shows each item's module

**Report**: "I can't see the changes". The live site had today's changes (the user confirmed
Ratings shows in the sidebar). What was missing was the module on the **Ratings page**: the user
couldn't tell which module each rated item belongs to. (The earlier "module in the review section"
change went to the trainer review queue, which is a different screen.)

**Change**:
- `src/server/program-ratings.ts`: each rated item carries its module label (program's unit name,
  number and title, e.g. "Module 03 · Discovery calls"); items sort by module, then lowest rated.
- `src/app/train/ratings/page.tsx`: item ratings are grouped under a heading per module, each with
  the module's average and rating count.
- README (Ratings page) updated.

**Checks**: typecheck, tests and build pass; checked the grouped view in Chromium on local data.

---

## 2026-12-21: PR #5 merged to main

- At the user's request, merged [NovatrDesign/sales-training#5](https://github.com/NovatrDesign/sales-training/pull/5)
  (merge commit `c420a4d`). Vercel deployed it to production: the Ratings page groups item ratings
  by module.

---

## 2026-12-22: 12:03 IST check-in

Nothing to push: the branch matched GitHub at `89b58e3`.

---

## 2026-12-22: simpler trainer dashboard (to-do first)

**Request**: the trainer dashboard was too complicated. The user picked the "To-do first" layout.

**Change** (`src/app/train/page.tsx`):
- Three to-do tiles at the top, each opening its list: submissions to review (with how many are
  over 48 h), open queries (with the oldest), and trainees who need help (with the breakdown:
  behind, inactive, retraining). The tile is highlighted when its count isn't zero.
- Batch progress card, full width.
- Needs attention as a short list (up to 5) instead of a table; the batch name only shows when more
  than one batch is running. "See all trainees" links to the full list.
- Removed: the four number cards (incl. Avg progress), the "Review submissions" header button (the
  tile replaces it), the "Waiting for review" list and the New joinees card.
- Tour text for the tiles updated (`src/components/staff/staff-tour.tsx`). README updated.

**Checks**: typecheck, tests and build pass; checked the new dashboard in Chromium on local sample data.

---

## 2026-12-22: PR #6 merged to main

- At the user's request, merged [NovatrDesign/sales-training#6](https://github.com/NovatrDesign/sales-training/pull/6)
  (merge commit `0bf2812`). Vercel deployed it to production: trainers see the simpler to-do-first
  dashboard.

---

## 2026-12-22: simpler admin dashboard (to-do first)

**Request**: suggest a simpler admin dashboard, like the trainer one. The user picked "To-do first".

**Change**:
- `src/app/admin/page.tsx`: three to-do tiles (programs waiting for approval → Programs, "Waiting for
  approval" tab; queries in the admin queue → Queries; learners at risk → Departments), a one-line
  summary (active learners · live programs · average completion vs expected), then the Departments
  table. Removed the four number cards, the Programs table and Recent activity.
- `src/server/admin-programs.ts`: new `waitingApprovalNames()` (shown on the approval tile).
- `src/components/staff/todo-tile.tsx` (new): the tile, now shared by both dashboards.
- Tour text updated; the "Recent activity" tour step removed. README updated.

**Checks**: typecheck, tests and build pass; checked the dashboard in Chromium as an admin on local
sample data.

---

## 2026-12-22: PR #7 merged to main

- At the user's request, merged [NovatrDesign/sales-training#7](https://github.com/NovatrDesign/sales-training/pull/7)
  (merge commit `93a42ea`). Vercel deployed it to production: admins see the simpler to-do-first
  dashboard.
