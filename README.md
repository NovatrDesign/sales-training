# Novatr Learn: internal LMS (Phase 1)

The internal training platform for Novatr sales hires: trainees, trainers and the L&D team.
This repository holds **Phase 1**: the app shell, the design system, sign-in, and the full
trainee loop (dashboard, Training Studio, every item type, assessments and queries). The
trainer and admin portals are built page by page from the Figma file; the remaining gaps are
listed under Known gaps.

Built from `Developer_Design_Handoff.md` and `PRD_v2_Final_Screens.md`. The Figma file is the
visual source of truth.

## Stack

| Concern | Choice |
| --- | --- |
| App | Next.js 15 (App Router, React 19, Server Actions), TypeScript |
| Styling | Tailwind CSS v4 with CSS-variable tokens (`src/app/globals.css`) |
| Database | Postgres (Neon or Vercel Postgres in production) via Drizzle ORM |
| Auth | Auth.js v5: Google Workspace sign-in plus email and password |
| Email | Resend (printed to the console when no key is set) |
| Files | Vercel Blob (local `./.uploads` folder in development) |
| Tests | Vitest |

## Getting started

Requirements: Node 20+, Postgres 15+.

```bash
cp .env.example .env          # then fill in AUTH_SECRET (openssl rand -base64 32)
npm install
npm run db:migrate            # creates tables and the append-only audit trigger
npm run db:seed               # sample data, refuses to run in production
npm run dev
```

Open http://localhost:3000.

### Sample accounts

All passwords are `Sample-pass1`. These accounts and all `[Sample]` content exist only in
development; the seed script refuses to run when `NODE_ENV=production`.

| Email | What you see |
| --- | --- |
| `test.trainee@novatr.com` | Batch A of the Foundation Program, on Day 03, with progress, reviewed work and queries |
| `test.newjoiner@novatr.com` | Enrolled in a batch that hasn't started (the countdown screen) |
| `test.unassigned@novatr.com` | Signed in but not enrolled in anything |
| `test.ontrack@…`, `test.behind@…`, `test.inactive@…`, `test.retraining@…`, `test.joinedtoday@…`, `test.deptb@…` | Extra trainees so the staff dashboards show every "needs attention" state |
| `test.trainer@novatr.com` | Trainer dashboard (blue theme): batch progress, needs attention, review queue, new joinees |
| `test.admin@novatr.com` | Admin dashboard (orange theme): departments, programs, recent activity, CSV report |

`npm run db:reset` drops everything, migrates and reseeds. The sample batch always starts two
working days before today, so Day 03 is always "today".

### Scripts

| Script | Does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (IST working-day maths, password policy) |
| `npm run db:generate` | New migration from `src/db/schema.ts` |
| `npm run db:migrate` / `db:seed` / `db:reset` | Database. Seed and reset refuse any non-local database |
| `npm run user:add -- --email … --first … --role admin` | Create the first admin on a new database. After that, admins invite people from Users and roles |

## Environment

See `.env.example`. Required in production: `DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`,
`AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `BLOB_READ_WRITE_TOKEN`,
`CRON_SECRET`.

- **Google sign-in** needs an OAuth client in Google Cloud (type "Web application") with the
  redirect URI `<AUTH_URL>/api/auth/callback/google`. Only `ALLOWED_EMAIL_DOMAIN` accounts are
  accepted (checked against the verified email and the Workspace `hd` claim). Anyone on that
  Workspace who signs in with Google and has no account yet gets a trainee account and lands on
  the trainee dashboard (see Decisions).
- **JW Player** lectures need `NEXT_PUBLIC_JWPLAYER_LIBRARY`. YouTube lectures work without it.
- **Support contact**: `NEXT_PUBLIC_SUPPORT_EMAIL` appears on the login and no-access screens;
  links are hidden when it's blank.
- **Scheduled jobs**: `vercel.json` has Vercel Cron call `/api/cron` once a day at 04:00 UTC
  (9:30 AM IST; on the Hobby plan Vercel may start it any time in that hour). Vercel sends
  `CRON_SECRET` with the call; without it the endpoint refuses to run. Admins can also press
  Run now in Settings › Integrations. Every send is recorded, so running more often (hourly, on
  the Pro plan) is safe and makes the 2-hour due-date reminders and quiet-hours releases timelier.

## Deploying to Vercel

1. **Database**: in the Vercel project, Storage → add **Neon** from the Marketplace. It sets
   `DATABASE_URL` (use the pooled connection string).
2. **Files**: Storage → create a **Blob** store with **Private** access, tick **Add a read-write token env var**, leave the prefix empty and connect it. It sets `BLOB_READ_WRITE_TOKEN`.
3. **Environment variables** (Settings → Environment Variables): `AUTH_SECRET`,
   `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAIL_DOMAIN`, `RESEND_API_KEY`, `EMAIL_FROM`,
   `NEXT_PUBLIC_SUPPORT_EMAIL`, `CRON_SECRET` (any long random string), and `AUTH_URL` (your
   production URL, Production scope only).
4. **Build command**: `npm run db:migrate && npm run build`, so migrations apply on each deploy.
5. **First admin**: from a laptop with the production `DATABASE_URL` in `.env`, run
   `npm run user:add -- --email you@novatr.com --first You --role admin`.
6. **Google OAuth**: add `https://<your-domain>/api/auth/callback/google` as a redirect URI.

**Speed**: the Vercel functions must run in the same region as the Neon database. `vercel.json`
pins them to `sin1` (Singapore) to match the Neon database in `ap-southeast-1`; change both together. Every page makes several database
round trips, so a cross-region gap of 100 ms or more makes each page feel slow. Pages fetch their
data in parallel where they can. To see each query's time locally, start the app with `PERF_LOG=1`.

Never run `db:seed` or `db:reset` against production. They refuse remote hosts unless
`ALLOW_REMOTE_DB_SCRIPTS=1` is set, which is only for a separate, throwaway demo database.

## Where things live

```
src/
  app/                 routes: /login/*, /learn/*, /train, /admin, /api/*
  auth.ts, auth.config.ts, middleware.ts   Auth.js setup and the portal guard
  components/ui/       design system: button, badge, form, card, modal, toast, tabs…
  components/shell/    app shell: top bar, sidebar, program switcher
  components/learn/    trainee screens: dashboard blocks, studio, item views, quiz runner
  db/                  Drizzle schema, migrations runner, seed
  lib/                 pure helpers: IST time, scoring, password rules, uploads
  server/              server-only: session, learning engine, notifications, audit, actions
drizzle/               SQL migrations
```

The learning engine (`src/server/learning.ts`) works out every day's and item's status (locked,
available, in progress, due today, overdue, completed…), why an item is locked, due dates, what's
up next and the scores, from the batch start date and the trainee's records.

## Decisions taken for Phase 1

| # | Question | Decision |
| --- | --- | --- |
| A | Stack | Next.js 15, Postgres with Drizzle, Auth.js |
| B | Hosting services | Neon or Vercel Postgres, Vercel Blob, Resend |
| C | Scope | Phase 1: shell, design system, authentication, trainee loop |
| D | Password policy | Same as the Google Workspace rule: at least 8 characters, plus one number and one symbol as in the design. Configured in `src/lib/password-rules.ts` |
| E | Several programs at once | Program switcher in the top bar |
| F | Query routing | The batch's primary trainer, else an available co-trainer, else the admin queue |
| F2 | Answered without a reply | "Mark answered" closes an open query that was answered elsewhere (in a session, say). The trainee is told and can ask a follow-up, which reopens it. Audited |
| G | Attendance | Not weighted into the score; shown beside it |
| H | Who reviewed work | The trainer's name is shown |
| I | Sample content | Clearly fake `[Sample]` placeholders, dev only, never shipped |
| J | Assets | From the Novatr Figma library; the Google "G" is a placeholder |

Other rules implemented from the PRD:

- **Time**: all dates in IST. Days unlock at 9:00 AM IST on working days (Mon–Fri).
- **Scores**: quizzes 20%, assessments 40%, assignments 30%, activities 10%. Empty buckets are
  left out and the weights rescaled. Quizzes, assessments and assignments all
  use the program's pass mark (the retake mark of a retraining plan can differ).
- **Progress**: required videos plus every quiz, assessment, assignment, PDF, slide deck, reading
  and activity (everything, when no video is required). Optional videos and live Q&A don't count.
  Versions published before 25 December 2026 only count required videos and graded work, so nobody
  already on one saw their progress change (`COUNT_ALL_FROM`). A quiz or assessment counts once it's passed (or its retraining plan is
  finished, or once attempted when the program has no pass mark); an assignment once it's
  reviewed. The rules live in `src/lib/completion.ts`. The right answers to a quiz stay hidden
  until the trainee passes or runs out of attempts.
- **Sign-in**: 5 failed password attempts lock sign-in for 15 minutes. Reset links last 30 minutes
  and are single use.
- **Audit log**: append-only, enforced by a database trigger. Admins filter it by kind of change
  and period, open any entry (its link can be shared with other admins) and export the list as CSV
  or one entry as JSON. The design's Overrides tab isn't there because scores can't be overridden.
- **Program approval**: trainers submit a version for approval and it's locked while it waits.
  An admin publishes it or sends it back with notes, and the trainers on the program are told.
  When publishing, an admin picks which running and upcoming batches also get the new version; a
  batch left behind can be updated later from its page or the program's. Trainees' progress, scores,
  submissions, queries and ratings move to the matching items (`src/server/batch-version.ts`). An
  item taken out keeps its records but no longer counts, and a batch can't be updated while someone
  in it is taking a quiz. Submitting (or publishing) happens from
  the full program preview, reached with "Preview and submit" on the curriculum. On a new
  program the Details / Structure & content / Submit steps link to their pages, and Structure &
  content is only ticked once you've moved on to the preview with nothing blocking. The "+" after the unit
  tabs adds the next unit.
- **Confirmations** use the app's own centred dialog (`useConfirm`), never the browser's.
- **Admins build too**: admins have New program and Import on Programs and use the same builder
  as trainers, but Publish puts a version live straight away (audited as `program.publish`). An
  admin who creates a program owns it without being listed as one of its trainers. Admins also
  have Batches: they see every batch, create batches and pick the trainers who run them (the first
  ticked leads), and add people to any batch. Nudges and attendance stay with the batch's trainers.
- **Invites**: invite links last 7 days and only the newest one works.
- **Program parts**: a program is split into Days, Modules, Chapters, Sessions, Lessons, Weeks or a
  name the trainer types (e.g. Sprint). Every screen uses that name ("Module 03"). How parts open
  is set per program: one per working day (the batch's unlock time), when the previous part is
  finished (due dates still follow working days), or all open from the start. Both can be changed
  on the program's Details page and apply to running batches.
- **Sections**: each part (Day, Module, …) can optionally be split into named sections, such as
  "Basics" and "Practice". Items can sit in a section or directly in the part; loose items come
  first. Trainers add, rename, reorder and remove sections on the curriculum page; removing one
  keeps its items in the part. Trainees see the same grouping. An unnamed part shows as
  "Untitled module" (following the part name), and its rename box opens empty.
- **Curriculum editing**: items and sections are moved by dragging their grip handle (or focusing
  it and pressing ↑/↓). Drop an item on a row to put it above or below, or on a day or section
  header to put it first there. Sections are drawn as branches off their day. Edit and delete
  show when a row is hovered (always shown on touch screens).
- **New programs** aren't asked for a pass mark or length: they start at 70% with one empty day.
  The pass mark can be changed later on the program's Details page, or set to "No pass mark":
  then scores show without pass or fail, and no below-pass-mark alerts or retraining prompts
  are raised. Key coverage and outcome are optional on every item.
- **Item pages** all follow the lecture layout: the content first (video, document viewer, quiz,
  assignment…), then its tag, title and "Raise a query", then for videos and documents a status
  card ("Completed" or how to complete it, and "Rate this lecture"), then key coverage and outcome,
  with "Up next" on the right. PDFs and PDF slides are drawn by the app (pdf.js) in the same dark
  rounded frame as the video, with page, zoom, sections, full screen and download controls over
  it: slides show whole in 16:9, portrait pages fill the width and scroll. Videos, PDFs and slides all
  use a 16:9 frame whose height is capped to the screen, so the title, status card, Key coverage
  and Outcome stay in view without scrolling the page. PowerPoint files use
  the Office viewer in a 16:9 frame. PDFs and slides can be rated like
  videos.
- **Item icons** follow the material: video for lectures, a slides icon for slide decks (or a
  .ppt/.pptx file), a document icon for PDFs, a book for readings.
- **PowerPoint and other Office files** open inside the LMS in Microsoft's Office viewer. The
  page gives Microsoft a link to the file that works for 15 minutes (signed with AUTH_SECRET), so
  the file is sent to Microsoft to display. This only works on the deployed site: on localhost
  the page says so and offers Download. PDFs show in the built-in viewer at full width, with a
  Full screen button.
- **How an assessment opens** is set per assessment: by itself, when a trainer or admin opens it
  for the batch, or when each trainee is approved (the trainee taps "Ask to start", their
  trainers are notified, and approve or say "not yet" in "Assessments to open" on the batch
  page; "Open for everyone" approves the whole batch). The other locks (day not open yet,
  earlier items, "after the day's videos") still come first.
- **End-of-training feedback**: when a trainee finishes every unit, or a day after the last unit
  opened on a scheduled program, their dashboard shows a short form. Each program has its own
  form, edited from the program's "Feedback form" button by its trainers (with "edit programs")
  and admins: up to 12 questions, each a 1–5 star rating or a written answer, optional or
  required, in any order. The default form asks for overall, trainer and content ratings and
  "what should we improve?". The trainer question feeds the trainer's score on their profile as
  long as it's kept. One answer per trainee per batch; each answer keeps the questions it was
  given, so later edits don't change past results. Results are anonymous and show question by
  question in the trainer's batch report and the admin department report. Copying a program
  copies its form. Trainers can be notified (off by email by default).
- **Floor readiness** is no longer offered as an item type: it behaved exactly like an
  in-person activity. Items already made with it keep working and keep their tag; spreadsheet
  rows typed "Floor readiness" import as in-person activities.
- **Trainer ratings by module**: the trainer profile breaks the lecture and session ratings from
  their batches down by program and unit, with their score from end-of-training feedback.
- **Migrations 0015 to 0017** (optional pass mark; assessment access and feedback tables;
  editable feedback forms, which moves feedback already sent into the new format) run on deploy
  with the rest.
- **Deleting a program** works whatever its status (admins: any program; trainers with "create
  programs": the ones they're on). If batches have run it, the confirm box says how many batches and
  trainees are affected and asks for the program's name; the batches and every trainee record in them
  (progress, scores, submissions, attendance, queries, remarks, retraining plans, ratings) go too,
  and monthly reports about it stop. Files trainees uploaded stay in storage. Archive instead to hide
  a program but keep its records. Its trainees get an in-app notification that it was removed.
- **Profiles** look the same for trainees, trainers and admins: photo, name, designation,
  department and joining date (and manager for trainees). Email and department are
  locked; people set their own designation and joining
  date. Team and work location aren't shown on profiles (teams are still kept per department; saved locations stay in the database). Phone, short bio, availability and "topics you answer" are no longer shown; what was saved
  stays in the database, and availability still steers query routing with its defaults.
  Migration 0018 adds the joining date.
- **Company departments**: migration 0019 adds Novatr's 48 departments from the org chart (CEO's
  Office through Finance) as top-level departments with no teams or head, skipping any name that
  already exists. Admins then put people in them from Users and roles, and add teams and heads on
  each department's page.
- **Cards or list**: the Programs pages (trainer and admin), Departments and the Training Studio
  have a cards/list switch next to their filters. The choice is remembered per page in a cookie.
- **Sidebar icons** are Phosphor icons; the current page's icon is filled.
- **Undo after deleting**: deleting a program, item, day, section, department, team, a program's
  trainer, a department's program, a retraining plan, a monthly report or a trainee's own note hides it at once and
  offers Undo for 8 seconds; the delete is only sent when that time is up. Moving to another page
  doesn't cancel it, and closing the tab sends it with a beacon (`/api/undo-commit`), which a
  browser can, rarely, fail to deliver; the thing then simply isn't deleted. Removing a question or
  rubric line in an unsaved form also offers Undo. The confirm boxes stay as they were.
- **Notes on videos**: trainees write notes beside a video, each kept with its time, and see them all
  under My notes. They're private: no staff page, report or data export reads `video_notes`. Notes
  follow the video when a batch moves to a newer version, and never count towards progress. A video's
  page takes `?t=272` to start there. Migration 0020 adds the table.
- **Announcements**: admins post to every trainee or any batch, trainers to their own batches (the
  "Post announcements" permission). They show at the top of the Dashboard from their first day to
  their last (IST), can be closed there, and stay on the trainee's Announcements page. Trainees are
  notified once, on the first day: straight away if that's today, otherwise by the daily run.
  Emails only go out when the poster ticks the box. Migration 0021 adds the tables.
- **Resource library**: files and links people come back to, off until an admin turns it on in
  Settings. Trainees see it in the menu only once there's something in it for them. Things are for
  everyone, chosen batches, or trainers only, and open inside the portal. "Allow download" is off by
  default: the file is then only served to the portal's own viewer, never to a plain link. For
  Word, PowerPoint and Excel, the download buttons in Microsoft's viewer are covered
  (`office-viewer.tsx`). Links
  can be Google Drive or YouTube. Trainers add and change their own ("Add to the resource
  library" permission), admins any. Turning it off keeps what's in it. Migrations 0022 and 0023 add the tables.
- **Links to deleted things**: opening a program, department or item that has been deleted takes
  admins to its entry in the audit log, which blinks, with a note saying why they're there; others
  see what was deleted, by whom and when. Deleting an item from a draft is now logged too. Links to
  things deleted along with a program (its batches, queries, trainee items) still show "not found".
- **Query pop-ups**: a new query, a follow-up, a reply or a hand-over pops up as a card under the
  top bar for trainees, trainers and admins, and stays in the bell. The page checks every 15
  seconds while it's open and visible, so a card can take that long to appear.
- **Joining with Google**: the first Google sign-in from a verified `@novatr.com` account with no
  account makes them a trainee (name and photo from Google, status active, audited as
  `user.self_signup`) and takes them to the trainee dashboard, where they wait to be enrolled.
  "Whole company" batches pick them up straight away. Trainees no longer need a department or batch
  before they can sign in, with Google or a password. Deactivated people still can't sign in and
  are told their account is deactivated. Admins change roles and departments in Users and roles.
- **Google Drive links**: every item type has an optional Google Drive link (a file, folder, Doc,
  Sheet or Slides deck, stored as `config.driveUrl`; only `https://drive.google.com` and
  `https://docs.google.com` links are accepted). A PDF, slides or reading item can use it instead of
  an uploaded file: trainees see Google's preview in the item's frame, with "Open in Google Drive".
  On any other item it shows as a card under the item. Google only shows the file to people it's
  shared with, so share it with "Anyone at Novatr with the link". Forms open in a new tab.
- **Counts as watched at** (videos): how much of the video a trainee has to watch before it's
  marked complete (default 90%). Only normal playback counts; skipping ahead doesn't.
- **Feedback comments**: every end-of-training feedback form ends with an optional "Any other
  comments?" box, whatever the program's questions. It isn't editable, doesn't count towards the
  12-question limit, and its answers show in the results like any written question.
- **Adding trainees in a pop-up**: the search matches show inside the pop-up, below the search
  box, instead of floating over it (they were cut off by the pop-up's scrolling body).
- **Settings** (admin): when unanswered queries also
  show in the admin queue, whether password sign-in is on (it can't be turned off until Google
  sign-in is set up), and how long sessions last (from each person's next sign-in). Every change
  is audited. Data and access downloads every table as CSV in a ZIP, without passwords or
  sign-in links.

- **Progress status**: "completed" is worked out from the work itself (every item that counts is
  done, and the person isn't on a retraining plan); nothing stores it. Expected progress and
  "behind" count only working days that are over, so nobody is behind on their first day. A batch is
  completed once its last day has passed and everyone in it is at 100%; its length is that of the
  program version it started with (`src/server/batch-length.ts`), not the newest one.
- **Anonymity**: averages, tags and comments show once 3 different people have answered
  (`MIN_RESPONDENTS` in `src/lib/ratings.ts`); before that only the number of answers shows. This
  covers the Ratings page, batch and department reports, exports, the trainer profile and the item
  editor.
- **Missing keys in production**: without `RESEND_API_KEY` nothing is emailed, and password reset
  says so instead of pretending. Admins see a warning on their dashboard while email or the daily
  job (`CRON_SECRET`) is off.

## Known gaps and TODOs

- **Virus scanning** of uploads is not wired up (`src/app/api/uploads/route.ts`).
- **Uploads are private**: files are stored in a private Blob store under the uploader's folder and only served through `/api/files`, which checks the viewer (uploader, admins, the trainee's batch trainers, and people in the query conversation).
- **"Keep me signed in" unticked** gives a 12-hour session, not one that ends when the browser
  closes (Auth.js JWT sessions can't do browser-session cookies cleanly).
- **Admin dashboard period**: "This month" shows who is training today. An earlier month shows
  everyone whose batch ran in it and that month's audit activity. Completion is taken from the
  saved history at the month's end when every one of them has it, otherwise as of today (the
  card says which). Live programs and open queries are always as of today.
- **Settings** only offers what the app can act on. Not built from the design: removing leavers
  automatically when they leave Google Workspace (deactivate them in Users and roles), a choice of
  role for first-time Google sign-ins (they always join as trainees), a Google Drive API sync (items take Drive links),
  a JW Player API sync, checking video links against YouTube, and the department-head and
  leaderboard privacy switches (neither feature exists). Ratings are always anonymous, so
  there's no switch for them. Service keys are set in the
  hosting environment; Integrations shows which are set.
- **Reports**: exports are PDF (the page printed from the browser), Excel or CSV. "Send every
  month" emails Excel or CSV only, since PDFs are printed in the browser, and only to addresses at
  the organisation's own email domain (the domain of its admins). There's
  no completion target setting, so department completion is compared with where trainees should
  be by now. Reports work out every trainee's score when the page loads, which is fine for
  hundreds of trainees but will want caching beyond a few thousand.
- **Program audience**: only trainees in a program's departments can be added to its batches
  (trainees with no department count as the batch's department). Changing a program's audience or
  a trainee's department later doesn't remove anyone already enrolled. A department can be
  deleted only when it's empty: nobody in it (deactivated people included) and no batches ever
  run in it. Its teams go with it, programs stop targeting it, and its monthly report emails
  stop. When adding a department, "Copy programs from" makes a draft copy of each live program
  aimed at the chosen department (not all-employees programs), named "Program · New department",
  for the new department only, with the same content, owner and trainers. The copies go live
  through the usual publish step; the original department's programs aren't changed.
- **Role permissions**: only the Trainer role can be edited (Users and roles › Trainer). Admins
  can switch on or off: creating batches, adding trainees, adding trainees from other
  departments, nudges, attendance, creating and editing programs, reviewing, retraining plans,
  reassigning queries and exporting reports. Changes apply straight away, are audited, and are
  checked on the server as well as hidden in the pages. "See who left a rating" is locked off,
  since ratings are always anonymous. Admin and Trainee permissions are fixed. Adding trainees
  from other departments is **off by default** (per the PRD); before, trainers could add anyone
  the program's audience allowed, so switch it on to keep that. Reassigning a query isn't hidden
  when it's switched off, but the server refuses it with a message saying why.
- **Scheduled reminders** run once a day by default (see Environment), so "due in 2 hours"
  reminders only go out if the job runs more often, and "due within a day" reminders reach an item
  at the first run inside its last 24 hours. Emails held for quiet hours go out at the next run, or
  sooner when the app sends any other notification. Trainers hear right away when a trainee scores below the
  pass mark; a second assessment below it within 7 days suggests a retraining plan in that alert
  (no plan is created automatically).
- **Ratings page**: trainers and admins have "Ratings" under Programs in the sidebar
  (`/train/ratings`; admins open it inside their own shell). It lists each program the person can
  see (trainers: the programs they're on; admins: every program) with its batches, the number of
  end-of-training forms sent, the average overall, trainer and content ratings, and the average
  item rating. Opening a program shows its feedback results question by question (written answers
  included) and every rated video, document and live session grouped by module (the program's
  unit name, e.g. "Module 03 · Discovery calls", with the module's average), lowest rated first
  inside each module, with tags and comments; ratings from every version of an item add up. It can be narrowed to one batch.
  Nothing on it says who rated.
- **Trainer dashboard** is to-do first: three tiles (submissions to review, open queries, trainees
  who need help), each opening its list, then batch progress, then the trainees who need attention
  (up to 5, with a link to all trainees). The number cards, the "Waiting for review" list and New
  joinees were removed (each batch's page still lists everyone in it).
- **Admin dashboard** is to-do first too: three tiles (programs waiting for approval, queries in the
  admin queue, learners at risk), one line of company totals (active learners, live programs, average
  completion against expected), then the Departments table. The four number cards, the Programs table
  and Recent activity were removed (they're on Programs and the Audit log). The to-do tile is shared
  with the trainer dashboard (`src/components/staff/todo-tile.tsx`).
- **Trainee dashboard header**: the Attendance and Progress chips next to the greeting are gone;
  both are still on the dashboard (Overall score card and Program progress).
- **Ratings**: trainees rate a lecture once it's complete and a live session once they've
  checked in (stars, quick tags, comment). Rating is optional and only opens from the "Rate this
  lecture/session" button; nothing pops up when an item is finished, so the only feedback
  trainees are asked for is the end-of-training form once the whole program is over. They show on the trainer profile, the batch report
  and the trainee's own profile, in batch and department report exports (Excel/CSV, a Ratings
  sheet), and in the item editor (average, tags and comments across every version of the item;
  items are linked across versions by `activities.origin_id`). Results stay hidden until 3
  people have answered, though comparing one batch with "All batches", or a comment's wording, can
  still hint at who wrote it.
- **Progress history** is saved once a day by the scheduled job (`progress_snapshots`), starting
  from when it first runs. The trainer dashboard shows "+N% this week" and the admin dashboard
  "+N% since <last month>" once there's history to compare with; a batch that started inside the
  window counts from 0%. Until then they show "on pace / N points under expected". Reports still
  show a past month's trainees with their scores as of today.
- **Training Studio** follows the Figma "Training Studio" screen: a card per program (click one to
  switch), the program's weeks and units on the left, and the chosen unit on the right with
  Previous/Next, its date (for programs that open one per working day), activity count, rough
  length (video length, session length and quiz time limits) and optional description, then its
  activities lettered A, B, C. Weeks show only when units have week numbers (set by importing a
  spreadsheet with a Week column); otherwise the units are listed on their own. Trainers add a
  unit's description with the pencil next to its title on the curriculum page. "Optional content"
  appears when a program mixes required and optional items, and lists the optional ones.
- **No loading screens between pages**: Next.js 15.5 sometimes left the old page on screen when
  moving between two pages of the same kind (one day to another, one item to another) if a shared
  loading screen (`loading.tsx`) wrapped them, so the app has none. Pages swap once they're ready.
- **Whole company batches**: ticking "Whole company" (or "Everyone in <departments>" for a
  department program) when creating a batch adds every active trainee who can take the program.
  The batch then keeps taking new trainees while it runs: people invited, imported, reactivated or
  moved into a matching department join automatically and get the usual "added to a batch"
  notice. A trainer limited to their own department gets only that department. The batch page
  says so and has "Stop adding automatically". People added with `npm run user:add` aren't
  picked up until an admin changes or reactivates them.
- **Late joiners**: a trainee added to a batch that has already started gets the days already
  unlocked straight away, but due dates and "expected progress" count from their own first
  working day (the day they were added, or the next working day if added after unlock time).
- **Retraining retakes** unlock once the plan's other steps are done. Revisiting an item counts
  when the trainee opens or finishes it after the plan was assigned.
