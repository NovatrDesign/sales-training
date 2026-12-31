/**
 * The guide each role is offered at first sign-in: a narrated video and the same ground in writing.
 * Labels in “quotes” are the ones on screen, so change them here when a screen changes.
 */
export type GuideRole = "trainee" | "trainer" | "admin";
export type GuideSection = { id: string; title: string; steps: string[]; note?: string };
export type Guide = { home: string; title: string; intro: string; length: string; sections: GuideSection[] };

export const GUIDES: Record<GuideRole, Guide> = {
  trainee: {
    home: "/learn",
    title: "Getting started",
    intro: "Finish your lessons, get help and see how you're doing.",
    length: "3½ minutes",
    sections: [
      {
        id: "dashboard",
        title: "Start from your dashboard",
        steps: [
          "Once your trainer adds you to a batch, your program shows on the Dashboard.",
          "The large card at the top is your next step. Press the button on it to go straight there.",
          "Your streak, overall score, progress and calendar are on the same page. Finish something each working day to keep your streak going.",
          "In more than one program? Switch between them with the program name at the top of the page.",
        ],
      },
      {
        id: "lessons",
        title: "Watch and read your lessons",
        steps: [
          "Open “Training Studio” to see the whole program. Each activity shows whether it's done, up next or locked.",
          "Open a video and watch it. It completes once you've watched enough of it, and skipping ahead doesn't count.",
          "Write notes in “My notes” beside the video. Press a note's time to go back to that moment. Only you can see them.",
          "If you see “Mark as complete”, use it for something you've already watched or read.",
        ],
        note: "Locked activities open on their date, or when you finish the required ones before them.",
      },
      {
        id: "quizzes",
        title: "Take a quiz",
        steps: [
          "Check the number of questions, the time limit, the pass mark and your attempts, then press “Start assessment”.",
          "Pick an answer and press “Save and next”. Watch the timer at the top right.",
          "Submit when you're done. If the timer reaches zero, the quiz is submitted for you.",
          "Multiple choice results show straight away. Your trainer marks written answers.",
          "If you have an attempt left, press “Retake” to try again. Most quizzes and assessments allow one retake.",
        ],
      },
      {
        id: "assignments",
        title: "Submit an assignment",
        steps: [
          "Read the brief, and check the pass mark and reviewer under “How it is reviewed”.",
          "Upload a file, or paste a Google Doc or Sheet link that your trainer can open.",
          "Add a note if you like, then press “Submit for review”. “Save draft” keeps it for later.",
          "You'll get a notification when it's marked. The score and comment show on the same page.",
        ],
      },
      {
        id: "queries",
        title: "Ask your trainer a question",
        steps: [
          "Press “Raise a query” on any lesson, or on the “Queries” page.",
          "Write a short title, say where you got stuck, and press “Send question”.",
          "Read the reply, or add more detail, under “Queries”.",
        ],
        note: "News from the training team shows at the top of your Dashboard. “Announcements” in the menu keeps all of it.",
      },
      {
        id: "library",
        title: "Use the resource library",
        steps: [
          "Open “Resource library” for files to come back to, such as call scripts and brochures. It's in the menu once there's something in it for you.",
          "Press the bookmark on the ones you use most. They're under “Saved”.",
        ],
      },
      {
        id: "performance",
        title: "See how you're doing",
        steps: [
          "Open “Performance” for your scores, progress and your trainer's remarks.",
          "“Badges” shows the ones you've earned, and how to earn the rest.",
          "Press “Download PDF” to keep a copy.",
        ],
      },
    ],
  },
  trainer: {
    home: "/train",
    title: "Getting started",
    intro: "Make a program, create a batch, review work and answer questions.",
    length: "4 minutes",
    sections: [
      {
        id: "dashboard",
        title: "Start from your dashboard",
        steps: [
          "The strip at the top picks the one thing to do first.",
          "The three tiles show work to review, open queries and trainees who need help. Press one to open its list.",
          "“Batch progress” compares what's done with where the batch should be today.",
          "“Needs attention” lists trainees who are behind, inactive or retraining.",
        ],
      },
      {
        id: "new-program",
        title: "Make a new program",
        steps: [
          "Open “Programs” from the menu and press “New program”.",
          "Choose how to start: “From scratch”, “Copy a program” or “Upload a spreadsheet”.",
          "Give it a name and a short description. Trainees see the description on their dashboard.",
          "Choose how it's split, such as days or modules, and when each part opens: on a schedule, at their own pace or all at once.",
          "Pick who it's for, then press “Next: structure & content”. “Save draft” keeps it for later.",
        ],
      },
      {
        id: "content",
        title: "Add content and submit it",
        steps: [
          "Press “Add day” for each new day, and “Add item” to put activities in it.",
          "Choose an activity type, such as a video, a quiz or an assignment, and fill in its details.",
          "Set the rules on the right, such as whether it's required and how much of a video counts as watched.",
          "Drag activities to change their order.",
          "Press “Preview” to see it as a trainee will, then “Submit for approval”. An admin approves it and it goes live.",
        ],
        note: "A batch that's already running gets the changes once an admin updates it to the new version. Trainees keep their finished work.",
      },
      {
        id: "batches",
        title: "Create a batch",
        steps: [
          "Open “Batches” from the menu and press “Create batch”. Your program has to be live first.",
          "Name the batch and choose the program.",
          "Set the start date, when the content opens and the department.",
          "Add trainees by name or email, or press “Import CSV” for a list.",
          "Check the summary, then press “Create batch”. Trainees find it on their dashboard.",
          "To add more people later, open the batch and press “Add trainees”.",
        ],
        note: "Can't find someone? An admin can let you add people from other departments.",
      },
      {
        id: "reviews",
        title: "Review work",
        steps: [
          "Open the “to review” tile on your dashboard. The oldest work comes first.",
          "Open a submission to see the file or link, the trainee's note and the brief.",
          "Score each line, write a comment, then press “Submit score”.",
          "If it needs another go, tick “Ask for a resubmission” before you submit.",
        ],
      },
      {
        id: "queries",
        title: "Answer questions",
        steps: [
          "Open “Queries” and choose a question. It shows the lesson it's about.",
          "Write your answer and press “Send reply”. You can attach a file or a link.",
          "If someone else should answer, press “Reassign”.",
        ],
      },
      {
        id: "announcements",
        title: "Post an announcement",
        steps: [
          "Open “Announcements” and press “New announcement”.",
          "Write a title and a short message, and choose your batches.",
          "Pick the first and last day to show it, then press “Post”. Trainees see it at the top of their Dashboard.",
          "The list shows how many people have seen it. You can change or remove it at any time.",
        ],
      },
      {
        id: "library",
        title: "Add to the resource library",
        steps: [
          "Open “Resource library” and press “Add to library”.",
          "Upload a file, or paste a link. Give it a name, then choose a category and who can open it.",
          "Trainees can only view it in the portal, unless you turn on “Allow download”.",
        ],
        note: "Not in your menu? An admin can turn it on in Settings.",
      },
      {
        id: "trainees",
        title: "Follow your trainees",
        steps: [
          "Open “Trainees” and choose a person to see their scores, assignments and questions.",
          "Press “Assign retraining” if they need more practice.",
          "Open a batch and look under “Activities done” to see what each person has finished.",
          "Open “Reports” for a whole batch, including the hardest items. Press “Export” to share it.",
          "Open “Ratings” for anonymous feedback on your programs.",
        ],
      },
    ],
  },
  admin: {
    home: "/admin",
    title: "Getting started",
    intro: "Add people, approve programs, set up batches and follow results.",
    length: "2½ minutes",
    sections: [
      {
        id: "dashboard",
        title: "Start from your dashboard",
        steps: [
          "The strip at the top picks the first thing to look at.",
          "The tiles show programs to approve, queries for admins and learners at risk. Press one to open its list.",
          "The table shows learners, programs and completion for each department. Open a department for its report.",
        ],
      },
      {
        id: "people",
        title: "Add people and set their roles",
        steps: [
          "Open “Users and roles” and press “Invite people”.",
          "Enter their work emails, choose a role and a department, and add them to a batch if you like.",
          "For a long list, use “Bulk import” with a CSV file.",
          "Open a person to change their role or department, or to deactivate them.",
        ],
        note: "Anyone with a Novatr Google account can also sign in without an invite. They join as a trainee.",
      },
      {
        id: "programs",
        title: "Approve programs",
        steps: [
          "Open “Programs”, then “Waiting for approval”.",
          "Check the program, then approve it to make it live.",
          "To build one yourself, press “New program” or “Import from a sheet”. Your own programs don't need approval.",
          "To let several trainers work on a program, tick them under “Trainers” in its details.",
        ],
      },
      {
        id: "batches",
        title: "Set up a batch",
        steps: [
          "Open “Batches” and press “Create batch”.",
          "Choose the program and start date, then pick the trainers and trainees.",
          "Check the summary on the right, then press “Create batch”.",
          "To take someone out later, open the batch and press “Remove” at the end of their row. What they did in that batch is deleted.",
        ],
      },
      {
        id: "reports",
        title: "Follow results",
        steps: [
          "Open “Reports” to see every trainee's progress, score and status.",
          "Filter by department, program or month, then press “Export”.",
          "Open “Ratings” for anonymous feedback on each program.",
        ],
      },
      {
        id: "queries",
        title: "Answer or hand over questions",
        steps: [
          "Open “Queries” for questions that no trainer can take, or that a trainer handed over.",
          "Reply yourself, or assign a trainer.",
        ],
      },
      {
        id: "announcements",
        title: "Post an announcement",
        steps: ["Open “Announcements” and press “New announcement”.", "Choose any batch, or everyone. Trainees see it at the top of their Dashboard."],
      },
      {
        id: "settings",
        title: "Settings and records",
        steps: [
          "In “Settings”, control how people sign in and how long a query waits before it reaches you.",
          "Turn the “Resource library” on or off for everyone there too.",
          "Open the “Audit log” to see important changes and who made them.",
        ],
      },
    ],
  },
};

/**
 * The files sit under each portal's own path (public/learn/guide and so on), so the sign-in check
 * in src/middleware.ts covers them too: only that role can open its video.
 */
export function guideFiles(role: GuideRole) {
  const base = `${GUIDES[role].home}/guide`;
  return { page: base, video: `${base}/${role}.mp4`, poster: `${base}/${role}.jpg` };
}
