import type { Metadata } from "next";
import { NotebookPen } from "lucide-react";
import { NotesList } from "@/components/learn/notes-list";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { requireUser } from "@/server/session";
import { notesByVideo } from "@/server/video-notes";

export const metadata: Metadata = { title: "My notes" };

/** The trainee's own notes on every video in the program they have open. */
export default async function NotesPage() {
  const user = await requireUser("trainee");
  const { active } = await getTraineeEnrolments(user.id);
  const state = active ? await loadProgramState(active.enrolmentId, user.id) : null;
  const groups = state ? await notesByVideo(state) : [];
  return (
    <>
      <PageHeader title="My notes" subtitle="Your notes from every video. Only you can see them. Press a time to open the video there." />
      {groups.length ? (
        <NotesList groups={groups} />
      ) : (
        <Card>
          <EmptyState
            icon={NotebookPen}
            sketch="peek"
            title="No notes yet"
            body="Open a video and write in the My notes box beside it. Your notes show up here."
            action={<LinkButton href="/learn/studio" variant="secondary">Open Training Studio</LinkButton>}
          />
        </Card>
      )}
    </>
  );
}
